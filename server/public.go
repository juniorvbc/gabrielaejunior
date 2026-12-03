package main

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	qrcode "github.com/skip2/go-qrcode"
)

type pessoaJSON struct {
	ID   int64  `json:"id"`
	Nome string `json:"nome"`
	Vai  *bool  `json:"vai"`
}

type conviteJSON struct {
	Nome         string       `json:"nome"`
	Pessoas      []pessoaJSON `json:"pessoas"`
	Restricao    string       `json:"restricao"`
	Recado       string       `json:"recado"`
	RespondidoEm *time.Time   `json:"respondido_em"`
}

// busca: nome completo de alguém do convite, ou o WhatsApp. Devolve só o token.
// Nome exato (sem acento/maiúscula) para não virar lista de convidados por prefixo.
func (a *app) busca(w http.ResponseWriter, r *http.Request) {
	if !a.busy.allow("busca:"+clientIP(r), 10, time.Minute) {
		fail(w, http.StatusTooManyRequests, "Muitas tentativas. Espere um minuto e tente de novo.")
		return
	}
	var in struct{ Q string }
	if readJSON(r, &in) != nil || len(strings.TrimSpace(in.Q)) < 3 {
		fail(w, http.StatusBadRequest, "Digite pelo menos 3 letras.")
		return
	}

	var token string
	var err error
	if d := digits(in.Q); len(d) >= 10 {
		// compara os 8 últimos dígitos: ignora DDI, DDD com zero e o 9 extra
		err = a.db.QueryRow(r.Context(),
			`select token from convite where right(telefone, 8) = right($1, 8) order by id limit 1`, d).Scan(&token)
	} else {
		err = a.db.QueryRow(r.Context(),
			`select c.token from pessoa p join convite c on c.id = p.convite_id where p.nome_busca = $1 order by c.id limit 1`,
			normalize(in.Q)).Scan(&token)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "não encontrado")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"token": token})
}

func (a *app) loadConvite(ctx context.Context, token string) (int64, conviteJSON, error) {
	var id int64
	var c conviteJSON
	err := a.db.QueryRow(ctx,
		`select id, nome, restricao, recado, respondido_em from convite where token = $1`, token).
		Scan(&id, &c.Nome, &c.Restricao, &c.Recado, &c.RespondidoEm)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, c, errNotFound
	}
	if err != nil {
		return 0, c, err
	}
	rows, err := a.db.Query(ctx, `select id, nome, vai from pessoa where convite_id = $1 order by ordem, id`, id)
	if err != nil {
		return 0, c, err
	}
	c.Pessoas, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (pessoaJSON, error) {
		var p pessoaJSON
		return p, row.Scan(&p.ID, &p.Nome, &p.Vai)
	})
	return id, c, err
}

// withConvite resolve o token do caminho; 404 se não existir.
func (a *app) withConvite(w http.ResponseWriter, r *http.Request) (int64, conviteJSON, bool) {
	id, c, err := a.loadConvite(r.Context(), r.PathValue("token"))
	if errors.Is(err, errNotFound) {
		fail(w, http.StatusNotFound, "Convite não encontrado.")
		return 0, c, false
	}
	if err != nil {
		serverError(w, err)
		return 0, c, false
	}
	return id, c, true
}

func (a *app) convite(w http.ResponseWriter, r *http.Request) {
	if _, c, ok := a.withConvite(w, r); ok {
		writeJSON(w, http.StatusOK, c)
	}
}

func (a *app) responder(w http.ResponseWriter, r *http.Request) {
	id, c, ok := a.withConvite(w, r)
	if !ok {
		return
	}
	var in struct {
		Pessoas []struct {
			ID  int64 `json:"id"`
			Vai *bool `json:"vai"`
		} `json:"pessoas"`
		Restricao string `json:"restricao"`
		Recado    string `json:"recado"`
	}
	if readJSON(r, &in) != nil {
		fail(w, http.StatusBadRequest, "Resposta inválida.")
		return
	}
	answers := map[int64]bool{}
	for _, p := range in.Pessoas {
		if p.Vai != nil {
			answers[p.ID] = *p.Vai
		}
	}
	for _, p := range c.Pessoas {
		if _, ok := answers[p.ID]; !ok {
			fail(w, http.StatusBadRequest, "Responda para cada pessoa do convite antes de enviar.")
			return
		}
	}

	err := pgx.BeginFunc(r.Context(), a.db, func(tx pgx.Tx) error {
		for pid, vai := range answers {
			if _, err := tx.Exec(r.Context(), `update pessoa set vai = $1 where id = $2 and convite_id = $3`, vai, pid, id); err != nil {
				return err
			}
		}
		_, err := tx.Exec(r.Context(), `update convite set restricao = $1, recado = $2, respondido_em = now() where id = $3`,
			clip(in.Restricao, 300), clip(in.Recado, 2000), id)
		return err
	})
	if err != nil {
		serverError(w, err)
		return
	}
	a.convite(w, r)
}

type presenteJSON struct {
	ID            int64  `json:"id"`
	Titulo        string `json:"titulo"`
	ValorCentavos int    `json:"valor_centavos"`
	Imagem        string `json:"imagem"`
	Pix           string `json:"pix"`
}

// presentes: a trava fica aqui no servidor — só convite com resposta recebe a lista.
func (a *app) presentes(w http.ResponseWriter, r *http.Request) {
	_, c, ok := a.withConvite(w, r)
	if !ok {
		return
	}
	if c.RespondidoEm == nil {
		fail(w, http.StatusForbidden, "Responda o convite para ver a lista.")
		return
	}
	rows, err := a.db.Query(r.Context(),
		`select id, titulo, valor_centavos, imagem from presente where ativo order by ordem, id`)
	if err != nil {
		serverError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (presenteJSON, error) {
		var p presenteJSON
		err := row.Scan(&p.ID, &p.Titulo, &p.ValorCentavos, &p.Imagem)
		p.Pix = a.cfg.pix.payload(p.ValorCentavos)
		return p, err
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"presentes": list, "pix_livre": a.cfg.pix.payload(0)})
}

// pixQR: PNG do QR Code. ?presente=<id> ou sem parâmetro para valor livre.
func (a *app) pixQR(w http.ResponseWriter, r *http.Request) {
	_, c, ok := a.withConvite(w, r)
	if !ok {
		return
	}
	if c.RespondidoEm == nil || a.cfg.pix.key == "" {
		http.NotFound(w, r)
		return
	}
	cents := 0
	if id := r.URL.Query().Get("presente"); id != "" {
		if err := a.db.QueryRow(r.Context(), `select valor_centavos from presente where id = $1 and ativo`, id).Scan(&cents); err != nil {
			http.NotFound(w, r)
			return
		}
	}
	png, err := qrcode.Encode(a.cfg.pix.payload(cents), qrcode.Medium, 360)
	if err != nil {
		serverError(w, err)
		return
	}
	w.Header().Set("Content-Type", "image/png")
	w.Header().Set("Cache-Control", "private, max-age=3600")
	w.Write(png)
}

// presenteEnviado: "Já fiz o Pix" — autodeclarado, vira item a conferir no admin.
func (a *app) presenteEnviado(w http.ResponseWriter, r *http.Request) {
	id, c, ok := a.withConvite(w, r)
	if !ok {
		return
	}
	if c.RespondidoEm == nil {
		fail(w, http.StatusForbidden, "Responda o convite antes.")
		return
	}
	var in struct {
		PresenteID *int64 `json:"presente_id"`
		Recado     string `json:"recado"`
	}
	if readJSON(r, &in) != nil {
		fail(w, http.StatusBadRequest, "Pedido inválido.")
		return
	}
	titulo, valor := "Pix com valor livre", (*int)(nil)
	if in.PresenteID != nil {
		var v int
		err := a.db.QueryRow(r.Context(), `select titulo, valor_centavos from presente where id = $1`, *in.PresenteID).Scan(&titulo, &v)
		if err != nil {
			fail(w, http.StatusBadRequest, "Presente inválido.")
			return
		}
		valor = &v
	}
	_, err := a.db.Exec(r.Context(),
		`insert into presente_recebido (convite_id, presente_id, titulo, valor_centavos, recado) values ($1, $2, $3, $4, $5)`,
		id, in.PresenteID, titulo, valor, clip(in.Recado, 2000))
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]bool{"ok": true})
}

// ── texto ─────────────────────────────────────────────────────────────

var unaccent = strings.NewReplacer(
	"á", "a", "à", "a", "â", "a", "ã", "a", "ä", "a",
	"é", "e", "è", "e", "ê", "e", "ë", "e",
	"í", "i", "ì", "i", "î", "i", "ï", "i",
	"ó", "o", "ò", "o", "ô", "o", "õ", "o", "ö", "o",
	"ú", "u", "ù", "u", "û", "u", "ü", "u",
	"ç", "c", "ñ", "n",
)

// normalize: "  Ana  Lúcia " → "ana lucia"
func normalize(s string) string {
	return unaccent.Replace(strings.Join(strings.Fields(strings.ToLower(s)), " "))
}

func digits(s string) string {
	var b strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

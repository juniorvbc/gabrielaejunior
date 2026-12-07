package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"
	"unicode"

	"github.com/jackc/pgx/v5"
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
	Presentes    []dadoJSON   `json:"presentes"` // já pagos por este convite
}

type dadoJSON struct {
	Titulo        string `json:"titulo"`
	ValorCentavos int    `json:"valor_centavos"`
}

// busca: nome completo de alguém do convite, nome do convite ("Família Souza") ou o WhatsApp. Devolve só o token.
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
	if d, nome := digits(in.Q), normalize(in.Q); len(d) >= 10 {
		// compara os 8 últimos dígitos: ignora DDI, DDD com zero e o 9 extra
		err = a.db.QueryRow(r.Context(),
			`select token from convite where right(telefone, 8) = right($1, 8) order by id limit 1`, d).Scan(&token)
	} else if nome == "" {
		err = pgx.ErrNoRows
	} else {
		err = a.db.QueryRow(r.Context(),
			`select c.token from pessoa p join convite c on c.id = p.convite_id where p.nome_busca = $1 order by c.id limit 1`,
			nome).Scan(&token)
		if errors.Is(err, pgx.ErrNoRows) {
			token, err = a.conviteByNome(r.Context(), nome)
		}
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

// conviteByNome: só vale se o nome leva a um único convite; com dois "Família Souza", não dá para saber qual abrir.
// Olha as pessoas de novo porque nome_busca pode ter sido gravado por uma versão antiga de normalize.
// ponytail: lê todos os convites e compara aqui; uma coluna nome_busca se passarem de alguns milhares
func (a *app) conviteByNome(ctx context.Context, nome string) (string, error) {
	rows, err := a.db.Query(ctx, `select nome, token from convite union select p.nome, c.token from pessoa p join convite c on c.id = p.convite_id`)
	if err != nil {
		return "", err
	}
	defer rows.Close()
	found := ""
	for rows.Next() {
		var n, token string
		if err := rows.Scan(&n, &token); err != nil {
			return "", err
		}
		if normalize(n) != nome || token == found {
			continue
		}
		if found != "" {
			return "", pgx.ErrNoRows
		}
		found = token
	}
	if err := rows.Err(); err != nil {
		return "", err
	}
	if found == "" {
		return "", pgx.ErrNoRows
	}
	return found, nil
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
	if err != nil {
		return 0, c, err
	}
	rows, err = a.db.Query(ctx, `select titulo, coalesce(valor_centavos, 0) from presente_recebido
		where convite_id = $1 and status = 'pago' order by pago_em`, id)
	if err != nil {
		return 0, c, err
	}
	c.Presentes, err = pgx.CollectRows(rows, pgx.RowToStructByPos[dadoJSON])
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
	Descricao     string `json:"descricao"`
	ValorCentavos int    `json:"valor_centavos"`
	Imagem        string `json:"imagem"`
}

// giftConvite: em /api/convite/{token}/presentes… o presente fica ligado ao convite;
// em /api/presentes… (lista aberta, sem convite) fica sem.
func (a *app) giftConvite(w http.ResponseWriter, r *http.Request) (*int64, bool) {
	if r.PathValue("token") == "" {
		return nil, true
	}
	id, _, ok := a.withConvite(w, r)
	return &id, ok
}

// presentes: a lista é aberta; qualquer pessoa pode presentear, com ou sem convite.
func (a *app) presentes(w http.ResponseWriter, r *http.Request) {
	if _, ok := a.giftConvite(w, r); !ok {
		return
	}
	rows, err := a.db.Query(r.Context(),
		`select id, titulo, descricao, valor_centavos, imagem from presente where ativo order by ordem, id`)
	if err != nil {
		serverError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (presenteJSON, error) {
		var p presenteJSON
		return p, row.Scan(&p.ID, &p.Titulo, &p.Descricao, &p.ValorCentavos, &p.Imagem)
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"presentes": list})
}

// presentear: cobra o presente pelo Asaas sem sair do site. O valor vem do banco (ou do convidado, se livre).
// Pix devolve o QR Code (o pagamento só conta quando o webhook confirmar); cartão já volta aprovado ou recusado.
func (a *app) presentear(w http.ResponseWriter, r *http.Request) {
	id, ok := a.giftConvite(w, r)
	if !ok {
		return
	}
	if a.cfg.asaas.key == "" {
		fail(w, http.StatusServiceUnavailable, "Os pagamentos ainda não estão ligados. Tente de novo mais tarde.")
		return
	}
	if !a.busy.allow("presente:"+clientIP(r), 10, time.Minute) {
		fail(w, http.StatusTooManyRequests, "Muitas tentativas. Espere um minuto e tente de novo.")
		return
	}
	var in struct {
		PresenteID    *int64  `json:"presente_id"`
		ValorCentavos int     `json:"valor_centavos"` // só para valor livre
		Recado        string  `json:"recado"`
		Pagador       pagador `json:"pagador"`
		Cartao        *cartao `json:"cartao"` // nil = Pix
	}
	if readJSON(r, &in) != nil {
		fail(w, http.StatusBadRequest, "Pedido inválido.")
		return
	}
	p := &in.Pagador
	p.Nome, p.CPF, p.Email = clip(p.Nome, 120), digits(p.CPF), clip(p.Email, 120)
	p.Telefone, p.CEP, p.Numero = digits(p.Telefone), digits(p.CEP), clip(p.Numero, 10)
	if p.Nome == "" || (len(p.CPF) != 11 && len(p.CPF) != 14) {
		fail(w, http.StatusBadRequest, "Preencha o nome completo e um CPF válido.")
		return
	}
	if k := in.Cartao; k != nil {
		k.Numero, k.CVV, k.Nome = digits(k.Numero), digits(k.CVV), clip(k.Nome, 120)
		if p.Email == "" || len(p.Telefone) < 10 || len(p.CEP) != 8 || p.Numero == "" ||
			k.Nome == "" || len(k.Numero) < 13 || len(k.CVV) < 3 || k.Mes == "" || k.Ano == "" {
			fail(w, http.StatusBadRequest, "Preencha todos os dados do cartão e do titular.")
			return
		}
	}

	titulo, valor := "Presente com valor livre", in.ValorCentavos
	if in.PresenteID != nil {
		err := a.db.QueryRow(r.Context(), `select titulo, valor_centavos from presente where id = $1 and ativo`, *in.PresenteID).Scan(&titulo, &valor)
		if err != nil {
			fail(w, http.StatusBadRequest, "Presente inválido.")
			return
		}
	} else if valor < 500 || valor > 5000000 {
		fail(w, http.StatusBadRequest, "Escolha um valor entre R$ 5 e R$ 50.000.")
		return
	}
	if k := in.Cartao; k != nil {
		if k.Vezes == 0 {
			k.Vezes = 1
		}
		if k.Vezes < 1 || k.Vezes > maxParcelas || valor/k.Vezes < 500 { // cada parcela: no mínimo R$ 5 (regra do Asaas)
			fail(w, http.StatusBadRequest, "Parcelamento inválido para este valor.")
			return
		}
	}

	var rid int64
	err := a.db.QueryRow(r.Context(),
		`insert into presente_recebido (convite_id, presente_id, titulo, valor_centavos, recado, de) values ($1, $2, $3, $4, $5, $6) returning id`,
		id, in.PresenteID, titulo, valor, clip(in.Recado, 2000), p.Nome).Scan(&rid)
	if err != nil {
		serverError(w, err)
		return
	}
	payFail := func(err error) {
		a.db.Exec(r.Context(), `delete from presente_recebido where id = $1`, rid)
		var ea errAsaas
		if errors.As(err, &ea) {
			fail(w, http.StatusBadRequest, ea.msg)
			return
		}
		log.Println("erro:", err)
		fail(w, http.StatusBadGateway, "Não foi possível falar com o banco agora. Tente de novo em instantes.")
	}

	cus, err := a.customer(*p)
	if err != nil {
		payFail(err)
		return
	}
	cob, err := a.charge(rid, cus, titulo, valor, *p, in.Cartao, clientIP(r))
	if err != nil {
		payFail(err)
		return
	}
	if _, err := a.db.Exec(r.Context(), `update presente_recebido set asaas_id = $1 where id = $2`, cob.ID, rid); err != nil {
		serverError(w, err)
		return
	}
	if in.Cartao != nil {
		if cob.Status != "CONFIRMED" && cob.Status != "RECEIVED" {
			fail(w, http.StatusBadRequest, "O cartão não foi aprovado. Confira os dados ou tente outro cartão.")
			return
		}
		if err := a.markPaid(r, cob.ID); err != nil {
			serverError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"id": rid, "pago": true})
		return
	}
	qr, err := a.pixQRCode(cob.ID)
	if err != nil {
		log.Println("erro:", err)
		fail(w, http.StatusBadGateway, "Não foi possível gerar o Pix agora. Tente de novo em instantes.")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"id": rid, "pago": false, "pix": qr, "expira_em_segundos": int(pixValidade.Seconds())})
}

// maxParcelas: no cartão, até 3x sem juros para o convidado (a taxa do Asaas fica com os noivos).
const maxParcelas = 3

// pixValidade: tempo para pagar o QR Code. Depois disso a cobrança é apagada no Asaas e o código para de funcionar.
const pixValidade = 30 * time.Minute

// presenteStatus: a tela do Pix pergunta a cada poucos segundos se o webhook já confirmou.
// Passada a validade, cancela a cobrança no Asaas (que recusa apagar o que já foi pago) e responde "expirado".
func (a *app) presenteStatus(w http.ResponseWriter, r *http.Request) {
	// ponytail: sem convite, qualquer um que chute o id vê só "pago/expirado" daquele presente; um segredo por cobrança se isso importar
	id, ok := a.giftConvite(w, r)
	if !ok {
		return
	}
	var rid int64
	var status, asaasID string
	var criado time.Time
	err := a.db.QueryRow(r.Context(), `select id, status, coalesce(asaas_id, ''), criado_em from presente_recebido where id = $1 and convite_id is not distinct from $2`,
		r.PathValue("id"), id).Scan(&rid, &status, &asaasID, &criado)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "Pagamento não encontrado.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	if status == "aguardando" && asaasID != "" && time.Since(criado) > pixValidade {
		if err := a.asaas("DELETE", "/payments/"+asaasID, nil, &struct{}{}); err != nil {
			log.Println("erro ao expirar pix:", err) // provavelmente acabou de ser pago: o webhook resolve
		} else if _, err := a.db.Exec(r.Context(), `update presente_recebido set status = 'expirado' where id = $1 and status = 'aguardando'`, rid); err != nil {
			serverError(w, err)
			return
		} else {
			status = "expirado"
		}
	}
	writeJSON(w, http.StatusOK, map[string]bool{"pago": status == "pago", "expirado": status == "expirado"})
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

// normalize: "  Ana  LÚCIA Sant'Ana-Reis " → "ana lucia santana reis"
func normalize(s string) string {
	s = strings.Map(func(r rune) rune {
		switch {
		case unicode.IsLetter(r), unicode.IsDigit(r):
			return r
		case unicode.Is(unicode.Mn, r), strings.ContainsRune("'’‘`´.", r): // Mn: acento separado da letra (texto colado do Mac)
			return -1
		}
		return ' '
	}, unaccent.Replace(strings.ToLower(s)))
	return strings.Join(strings.Fields(s), " ")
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

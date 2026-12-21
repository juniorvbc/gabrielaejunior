package main

import (
	"context"
	"encoding/csv"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type adminPessoa struct {
	ID   int64  `json:"id"`
	Nome string `json:"nome"`
	Vai  *bool  `json:"vai"`
}

type adminConvite struct {
	ID           int64         `json:"id"`
	Nome         string        `json:"nome"`
	Lado         string        `json:"lado"`
	Telefone     string        `json:"telefone"`
	Token        string        `json:"token"`
	Restricao    string        `json:"restricao"`
	Recado       string        `json:"recado"`
	RespondidoEm *time.Time    `json:"respondido_em"`
	ConvidadoEm  *time.Time    `json:"convidado_em"`
	Pessoas      []adminPessoa `json:"pessoas"`
}

func (a *app) listConvites(ctx context.Context) ([]*adminConvite, error) {
	rows, err := a.db.Query(ctx,
		`select id, nome, lado, telefone, token, restricao, recado, respondido_em, convidado_em from convite order by nome`)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (*adminConvite, error) {
		c := &adminConvite{Pessoas: []adminPessoa{}}
		return c, row.Scan(&c.ID, &c.Nome, &c.Lado, &c.Telefone, &c.Token, &c.Restricao, &c.Recado, &c.RespondidoEm, &c.ConvidadoEm)
	})
	if err != nil {
		return nil, err
	}
	byID := map[int64]*adminConvite{}
	for _, c := range list {
		byID[c.ID] = c
	}
	prows, err := a.db.Query(ctx, `select id, convite_id, nome, vai from pessoa order by ordem, id`)
	if err != nil {
		return nil, err
	}
	defer prows.Close()
	for prows.Next() {
		var p adminPessoa
		var cid int64
		if err := prows.Scan(&p.ID, &cid, &p.Nome, &p.Vai); err != nil {
			return nil, err
		}
		if c := byID[cid]; c != nil {
			c.Pessoas = append(c.Pessoas, p)
		}
	}
	return list, prows.Err()
}

func (a *app) adminConvites(w http.ResponseWriter, r *http.Request) {
	list, err := a.listConvites(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

type conviteInput struct {
	Nome     string               `json:"nome"`
	Lado     string               `json:"lado"`
	Telefone string               `json:"telefone"`
	Pessoas  []conviteInputPessoa `json:"pessoas"`
	// Respostas: o painel editou a resposta de cada pessoa (vai). Sem ela (CSV), as respostas ficam como estão.
	Respostas bool `json:"respostas"`
}

type conviteInputPessoa struct {
	ID   int64  `json:"id"` // 0 = pessoa nova
	Nome string `json:"nome"`
	Vai  *bool  `json:"vai"` // null = sem resposta
}

func (in *conviteInput) clean() error {
	in.Nome, in.Lado, in.Telefone = clip(in.Nome, 120), clip(in.Lado, 40), digits(in.Telefone)
	keep := in.Pessoas[:0]
	for _, p := range in.Pessoas {
		if p.Nome = clip(p.Nome, 120); p.Nome != "" {
			keep = append(keep, p)
		}
	}
	in.Pessoas = keep
	if len(in.Pessoas) == 0 {
		return errors.New("Coloque pelo menos uma pessoa no convite.")
	}
	if in.Nome == "" {
		in.Nome = in.Pessoas[0].Nome
	}
	return nil
}

// saveConvite cria (id = 0) ou atualiza. Pessoas que saíram da lista são apagadas;
// as que ficaram mantêm a resposta.
func saveConvite(ctx context.Context, tx pgx.Tx, id int64, in conviteInput) error {
	if id == 0 {
		err := tx.QueryRow(ctx, `insert into convite (nome, lado, telefone, token) values ($1, $2, $3, $4) returning id`,
			in.Nome, in.Lado, in.Telefone, randomToken()[:16]).Scan(&id)
		if err != nil {
			return err
		}
	} else {
		tag, err := tx.Exec(ctx, `update convite set nome = $1, lado = $2, telefone = $3 where id = $4`, in.Nome, in.Lado, in.Telefone, id)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return errNotFound
		}
	}
	keep := []int64{}
	for _, p := range in.Pessoas {
		if p.ID != 0 {
			keep = append(keep, p.ID)
		}
	}
	if _, err := tx.Exec(ctx, `delete from pessoa where convite_id = $1 and not (id = any($2))`, id, keep); err != nil {
		return err
	}
	for i, p := range in.Pessoas {
		var err error
		if p.ID == 0 {
			_, err = tx.Exec(ctx, `insert into pessoa (convite_id, nome, nome_busca, ordem, vai) values ($1, $2, $3, $4, $5)`,
				id, p.Nome, normalize(p.Nome), i, p.Vai)
		} else {
			_, err = tx.Exec(ctx, `update pessoa set nome = $1, nome_busca = $2, ordem = $3, vai = case when $6 then $7 else vai end
				where id = $4 and convite_id = $5`, p.Nome, normalize(p.Nome), i, p.ID, id, in.Respostas, p.Vai)
		}
		if err != nil {
			return err
		}
	}
	if in.Respostas {
		// respondido = alguém tem resposta; mantém a data da resposta original
		_, err := tx.Exec(ctx, `update convite set respondido_em = case
			when exists (select 1 from pessoa where convite_id = $1 and vai is not null) then coalesce(respondido_em, now())
			end where id = $1`, id)
		return err
	}
	return nil
}

func (a *app) adminSalvarConvite(w http.ResponseWriter, r *http.Request) {
	var in conviteInput
	if readJSON(r, &in) != nil {
		fail(w, http.StatusBadRequest, "Dados inválidos.")
		return
	}
	if err := in.clean(); err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	var id int64
	if s := r.PathValue("id"); s != "" {
		id, _ = strconv.ParseInt(s, 10, 64)
	}
	err := pgx.BeginFunc(r.Context(), a.db, func(tx pgx.Tx) error { return saveConvite(r.Context(), tx, id, in) })
	if errors.Is(err, errNotFound) {
		fail(w, http.StatusNotFound, "Convite não encontrado.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.adminConvites(w, r)
}

// adminConvidado marca que o convite foi enviado pelo WhatsApp (pode ser enviado de novo).
func (a *app) adminConvidado(w http.ResponseWriter, r *http.Request) {
	if _, err := a.db.Exec(r.Context(), `update convite set convidado_em = now() where id = $1`, r.PathValue("id")); err != nil {
		serverError(w, err)
		return
	}
	a.adminConvites(w, r)
}

func (a *app) adminApagarConvite(w http.ResponseWriter, r *http.Request) {
	if _, err := a.db.Exec(r.Context(), `delete from convite where id = $1`, r.PathValue("id")); err != nil {
		serverError(w, err)
		return
	}
	a.adminConvites(w, r)
}

// CSV: convite;lado;whatsapp;pessoas (pessoas separadas por "|"). Aceita vírgula ou ponto e vírgula.
var csvHeader = []string{"convite", "lado", "whatsapp", "pessoas", "status", "restricao", "recado", "link"}

func (a *app) adminExportarCSV(w http.ResponseWriter, r *http.Request) {
	list, err := a.listConvites(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="convites.csv"`)
	w.Write([]byte("\uFEFF")) // BOM: o Excel abre com acentos certos
	cw := csv.NewWriter(w)
	cw.Comma = ';'
	cw.Write(csvHeader)
	for _, c := range list {
		names, status := []string{}, []string{}
		for _, p := range c.Pessoas {
			names = append(names, p.Nome)
			switch {
			case p.Vai == nil:
				status = append(status, "pendente")
			case *p.Vai:
				status = append(status, "vai")
			default:
				status = append(status, "não vai")
			}
		}
		cw.Write([]string{c.Nome, c.Lado, c.Telefone, strings.Join(names, " | "), strings.Join(status, " | "),
			c.Restricao, c.Recado, a.cfg.baseURL + "/confirmar/?c=" + c.Token})
	}
	cw.Flush()
}

func (a *app) adminImportarCSV(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 2<<20))
	if err != nil {
		fail(w, http.StatusBadRequest, "Arquivo grande demais.")
		return
	}
	text := strings.TrimPrefix(string(body), "\uFEFF")
	cr := csv.NewReader(strings.NewReader(text))
	if first, _, _ := strings.Cut(text, "\n"); strings.Count(first, ";") > strings.Count(first, ",") {
		cr.Comma = ';'
	}
	cr.FieldsPerRecord = -1
	records, err := cr.ReadAll()
	if err != nil || len(records) < 2 {
		fail(w, http.StatusBadRequest, "Não consegui ler o CSV. Use as colunas: convite; lado; whatsapp; pessoas (separadas por |).")
		return
	}
	var inputs []conviteInput
	for i, rec := range records[1:] { // primeira linha = cabeçalho
		for len(rec) < 4 {
			rec = append(rec, "")
		}
		in := conviteInput{Nome: rec[0], Lado: rec[1], Telefone: rec[2]}
		for _, n := range strings.Split(rec[3], "|") {
			in.Pessoas = append(in.Pessoas, conviteInputPessoa{Nome: n})
		}
		if in.clean() != nil {
			if strings.TrimSpace(strings.Join(rec, "")) == "" {
				continue // linha vazia
			}
			fail(w, http.StatusBadRequest, "Linha "+strconv.Itoa(i+2)+": coloque pelo menos uma pessoa.")
			return
		}
		inputs = append(inputs, in)
	}
	err = pgx.BeginFunc(r.Context(), a.db, func(tx pgx.Tx) error {
		for _, in := range inputs {
			if err := saveConvite(r.Context(), tx, 0, in); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		serverError(w, err)
		return
	}
	a.adminConvites(w, r)
}

type recebidoJSON struct {
	ID            int64      `json:"id"`
	CriadoEm      time.Time  `json:"criado_em"`
	PagoEm        *time.Time `json:"pago_em"`
	De            string     `json:"de"`
	Titulo        string     `json:"titulo"`
	ValorCentavos *int       `json:"valor_centavos"`
	Recado        string     `json:"recado"`
}

// adminPresentes: só os pagos (confirmados pelo webhook do Asaas), mais recentes primeiro.
func (a *app) adminPresentes(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(r.Context(), `
		select pr.id, pr.criado_em, pr.pago_em, coalesce(nullif(pr.de, ''), c.nome, '—'), pr.titulo, pr.valor_centavos, pr.recado
		from presente_recebido pr left join convite c on c.id = pr.convite_id
		where pr.status = 'pago'
		order by pr.pago_em desc`)
	if err != nil {
		serverError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (recebidoJSON, error) {
		var g recebidoJSON
		return g, row.Scan(&g.ID, &g.CriadoEm, &g.PagoEm, &g.De, &g.Titulo, &g.ValorCentavos, &g.Recado)
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

package main

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// TEST_DATABASE_URL=postgres://postgres:gj@localhost:55432/gj go test ./server
func TestSaveConviteRespostas(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("defina TEST_DATABASE_URL para rodar")
	}
	ctx := context.Background()
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = "gj_teste_admin"
	db, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	for _, sql := range []string{`drop schema if exists gj_teste_admin cascade`, `create schema gj_teste_admin`, schema} {
		if _, err := db.Exec(ctx, sql); err != nil {
			t.Fatal(err)
		}
	}
	defer db.Exec(ctx, `drop schema gj_teste_admin cascade`)

	save := func(id int64, in conviteInput) {
		t.Helper()
		if err := pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error { return saveConvite(ctx, tx, id, in) }); err != nil {
			t.Fatal(err)
		}
	}
	state := func() (ana, bia *bool, respondido bool) {
		t.Helper()
		err := db.QueryRow(ctx, `select (select vai from pessoa where nome = 'Ana'), (select vai from pessoa where nome = 'Bia'),
			(select respondido_em is not null from convite)`).Scan(&ana, &bia, &respondido)
		if err != nil {
			t.Fatal(err)
		}
		return
	}
	yes, no := true, false

	save(0, conviteInput{Nome: "Teste", Pessoas: []conviteInputPessoa{{Nome: "Ana"}, {Nome: "Bia"}}})
	var id, ana, bia int64
	db.QueryRow(ctx, `select c.id, (select id from pessoa where nome = 'Ana'), (select id from pessoa where nome = 'Bia') from convite c`).Scan(&id, &ana, &bia)

	// painel marca Ana vai, Bia não vai: vira respondido
	save(id, conviteInput{Nome: "Teste", Respostas: true, Pessoas: []conviteInputPessoa{{ID: ana, Nome: "Ana", Vai: &yes}, {ID: bia, Nome: "Bia", Vai: &no}}})
	if a, b, r := state(); a == nil || !*a || b == nil || *b || !r {
		t.Fatalf("depois de editar: ana=%v bia=%v respondido=%v", a, b, r)
	}
	// sem "respostas" (CSV, edição antiga): mantém as respostas
	save(id, conviteInput{Nome: "Teste", Pessoas: []conviteInputPessoa{{ID: ana, Nome: "Ana"}, {ID: bia, Nome: "Bia"}}})
	if a, b, r := state(); a == nil || !*a || b == nil || *b || !r {
		t.Fatalf("sem respostas: ana=%v bia=%v respondido=%v", a, b, r)
	}
	// todos voltam a "sem resposta": volta a pendente
	save(id, conviteInput{Nome: "Teste", Respostas: true, Pessoas: []conviteInputPessoa{{ID: ana, Nome: "Ana"}, {ID: bia, Nome: "Bia"}}})
	if a, b, r := state(); a != nil || b != nil || r {
		t.Fatalf("limpando: ana=%v bia=%v respondido=%v", a, b, r)
	}
}

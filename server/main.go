// Servidor do site do casamento: entrega site/ e a API de confirmação, presentes e admin.
//
// Variáveis de ambiente: veja server/README.md.
package main

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed schema.sql
var schema string

//go:embed presentes.sql
var presentesSQL string

type config struct {
	baseURL       string
	adminPassword string // ADMIN_PASSWORD; vazio = login do admin desligado
	asaas         asaasConfig
	secure        bool // cookie Secure (https)
}

type app struct {
	db   *pgxpool.Pool
	cfg  config
	busy limiter
}

func main() {
	ctx := context.Background()
	db, err := pgxpool.New(ctx, mustEnv("DATABASE_URL"))
	if err != nil {
		log.Fatal(err)
	}
	if _, err := db.Exec(ctx, schema); err != nil {
		log.Fatal("schema: ", err)
	}
	if _, err := db.Exec(ctx, presentesSQL); err != nil {
		log.Fatal("presentes: ", err)
	}

	baseURL := strings.TrimRight(env("BASE_URL", "http://localhost:8080"), "/")
	a := &app{db: db, busy: limiter{hits: map[string][]time.Time{}}, cfg: config{
		baseURL:       baseURL,
		adminPassword: os.Getenv("ADMIN_PASSWORD"),
		secure:        strings.HasPrefix(baseURL, "https://"),
		asaas: asaasConfig{
			url:          env("ASAAS_URL", "https://api.asaas.com/v3"),
			key:          os.Getenv("ASAAS_API_KEY"),
			webhookToken: os.Getenv("ASAAS_WEBHOOK_TOKEN"),
		},
	}}

	mux := http.NewServeMux()
	a.routes(mux)
	siteDir := env("SITE_DIR", "site")
	files := http.FileServer(http.Dir(siteDir))
	// /madrinhas/lua, /padrinhos/vitor…: mesma página do grupo; o nome é lido do endereço por js/padrinhos.js
	for _, group := range []string{"madrinhas", "padrinhos"} {
		page := siteDir + "/" + group + "/index.html"
		serve := func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "no-cache")
			http.ServeFile(w, r, page)
		}
		mux.HandleFunc("GET /"+group+"/{nome}", serve)
		mux.HandleFunc("GET /"+group+"/{nome}/", serve)
	}
	// /presentes/: a mesma página da confirmação, aberta direto na lista (js/confirmar.js decide pelo endereço)
	mux.HandleFunc("GET /presentes/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		http.ServeFile(w, r, siteDir+"/confirmar/index.html")
	})
	mux.Handle("/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// no-cache = o navegador guarda, mas confere a data a cada visita (304 se não mudou):
		// depois de um deploy ninguém fica com CSS/JS velho.
		w.Header().Set("Cache-Control", "no-cache")
		files.ServeHTTP(w, r)
	}))

	addr := ":" + env("PORT", "8080")
	log.Println("ouvindo em", addr)
	log.Fatal(http.ListenAndServe(addr, mux))
}

func (a *app) routes(mux *http.ServeMux) {
	// Convidados (o token do convite é a credencial)
	mux.HandleFunc("POST /api/convite/busca", a.busca)
	mux.HandleFunc("GET /api/convite/{token}", a.convite)
	mux.HandleFunc("POST /api/convite/{token}/resposta", a.responder)
	mux.HandleFunc("GET /api/convite/{token}/presentes", a.presentes)
	mux.HandleFunc("POST /api/convite/{token}/presentes", a.presentear)
	mux.HandleFunc("GET /api/convite/{token}/presentes/{id}", a.presenteStatus)
	mux.HandleFunc("POST /api/asaas/webhook", a.asaasWebhook)
	// Lista de presentes aberta (/presentes/): mesmas rotas, sem convite
	mux.HandleFunc("GET /api/presentes", a.presentes)
	mux.HandleFunc("POST /api/presentes", a.presentear)
	mux.HandleFunc("GET /api/presentes/{id}", a.presenteStatus)

	// Admin (senha única → sessão por cookie)
	mux.HandleFunc("POST /api/admin/login", a.login)
	mux.HandleFunc("POST /api/admin/sair", a.admin(a.sair))
	mux.HandleFunc("GET /api/admin/eu", a.admin(a.eu))
	mux.HandleFunc("GET /api/admin/convites", a.admin(a.adminConvites))
	mux.HandleFunc("POST /api/admin/convites", a.admin(a.adminSalvarConvite))
	mux.HandleFunc("PUT /api/admin/convites/{id}", a.admin(a.adminSalvarConvite))
	mux.HandleFunc("DELETE /api/admin/convites/{id}", a.admin(a.adminApagarConvite))
	mux.HandleFunc("POST /api/admin/convites/{id}/convidado", a.admin(a.adminConvidado))
	mux.HandleFunc("GET /api/admin/convites.csv", a.admin(a.adminExportarCSV))
	mux.HandleFunc("POST /api/admin/convites.csv", a.admin(a.adminImportarCSV))
	mux.HandleFunc("GET /api/admin/presentes", a.admin(a.adminPresentes))
}

// ── utilidades ─────────────────────────────────────────────────────────

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func mustEnv(k string) string {
	v := os.Getenv(k)
	if v == "" {
		log.Fatalf("falta a variável %s", k)
	}
	return v
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"erro": msg})
}

func readJSON(r *http.Request, v any) error {
	r.Body = http.MaxBytesReader(nil, r.Body, 1<<20)
	return json.NewDecoder(r.Body).Decode(v)
}

func serverError(w http.ResponseWriter, err error) {
	log.Println("erro:", err)
	fail(w, http.StatusInternalServerError, "Erro inesperado. Tente de novo em instantes.")
}

var errNotFound = errors.New("não encontrado")

// clientIP: o proxy da Railway acrescenta o IP real no fim do X-Forwarded-For.
func clientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		return strings.TrimSpace(parts[len(parts)-1])
	}
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	return host
}

// limiter: no máximo `max` tentativas por IP numa janela, contra varredura de nomes.
// ponytail: em memória, zera a cada deploy; basta para um site com uma instância.
type limiter struct {
	mu   sync.Mutex
	hits map[string][]time.Time
}

func (l *limiter) allow(key string, max int, window time.Duration) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	keep := l.hits[key][:0]
	for _, t := range l.hits[key] {
		if now.Sub(t) < window {
			keep = append(keep, t)
		}
	}
	if len(keep) >= max {
		l.hits[key] = keep
		return false
	}
	l.hits[key] = append(keep, now)
	return true
}

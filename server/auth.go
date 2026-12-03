package main

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"net/http"
	"time"
)

const (
	sessionTTL = 30 * 24 * time.Hour
	cookieName = "gj_sessao"
)

func randomToken() string {
	b := make([]byte, 32)
	rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

// No banco fica só o hash: quem lê o banco não consegue entrar.
func hash(t string) string {
	h := sha256.Sum256([]byte(t))
	return hex.EncodeToString(h[:])
}

// login: senha única (ADMIN_PASSWORD) → cookie de sessão por 30 dias.
// Limite de 5 tentativas a cada 15 min por IP contra adivinhação.
func (a *app) login(w http.ResponseWriter, r *http.Request) {
	if !a.busy.allow("login:"+clientIP(r), 5, 15*time.Minute) {
		fail(w, http.StatusTooManyRequests, "Muitas tentativas. Espere alguns minutos.")
		return
	}
	var in struct {
		Senha string `json:"senha"`
	}
	if readJSON(r, &in) != nil {
		fail(w, http.StatusBadRequest, "Pedido inválido.")
		return
	}
	// comparação em tempo constante sobre os hashes (mesmo tamanho, não vaza o comprimento)
	want, got := sha256.Sum256([]byte(a.cfg.adminPassword)), sha256.Sum256([]byte(in.Senha))
	if a.cfg.adminPassword == "" || subtle.ConstantTimeCompare(want[:], got[:]) != 1 {
		fail(w, http.StatusUnauthorized, "Senha incorreta.")
		return
	}
	s := randomToken()
	if _, err := a.db.Exec(r.Context(), `insert into sessao (hash, expira_em) values ($1, $2)`,
		hash(s), time.Now().Add(sessionTTL)); err != nil {
		serverError(w, err)
		return
	}
	a.db.Exec(r.Context(), `delete from sessao where expira_em < now()`)
	http.SetCookie(w, &http.Cookie{
		Name: cookieName, Value: s, Path: "/", MaxAge: int(sessionTTL.Seconds()),
		HttpOnly: true, Secure: a.cfg.secure, SameSite: http.SameSiteLaxMode,
	})
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

type adminHandler func(w http.ResponseWriter, r *http.Request)

// admin exige sessão válida. Em escritas, exige também o cabeçalho X-GJ:
// formulários de outros sites não conseguem enviá-lo (proteção contra CSRF).
func (a *app) admin(h adminHandler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Header.Get("X-GJ") != "1" {
			fail(w, http.StatusForbidden, "Pedido recusado.")
			return
		}
		c, err := r.Cookie(cookieName)
		var ok bool
		if err == nil {
			err = a.db.QueryRow(r.Context(), `select true from sessao where hash = $1 and expira_em > now()`, hash(c.Value)).Scan(&ok)
		}
		if err != nil || !ok {
			fail(w, http.StatusUnauthorized, "Entre de novo.")
			return
		}
		h(w, r)
	}
}

func (a *app) eu(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (a *app) sair(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(cookieName); err == nil {
		a.db.Exec(r.Context(), `delete from sessao where hash = $1`, hash(c.Value))
	}
	http.SetCookie(w, &http.Cookie{Name: cookieName, Path: "/", MaxAge: -1, HttpOnly: true, Secure: a.cfg.secure, SameSite: http.SameSiteLaxMode})
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

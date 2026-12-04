package main

// Pagamento dos presentes pela API do Asaas, sem sair do site (Pix e cartão).
//
// Pix:    cria o cliente + a cobrança, devolve o QR Code; a tela consulta o status até o webhook confirmar.
// Cartão: cria o cliente + a cobrança já com o cartão; o Asaas responde na hora (aprovado ou recusado).
// Os dados do cartão só passam por aqui a caminho do Asaas: nunca são gravados nem registrados no log.

import (
	"bytes"
	"crypto/subtle"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

type asaasConfig struct {
	url          string // ASAAS_URL: https://api.asaas.com/v3 (produção) ou https://api-sandbox.asaas.com/v3
	key          string // ASAAS_API_KEY; vazio = presentes desligados
	webhookToken string // ASAAS_WEBHOOK_TOKEN: o mesmo cadastrado no webhook do painel do Asaas
}

var asaasClient = &http.Client{Timeout: 30 * time.Second}

// errAsaas: recusa do Asaas com mensagem que pode ir para o convidado (CPF inválido, cartão recusado…).
type errAsaas struct{ msg string }

func (e errAsaas) Error() string { return e.msg }

func (a *app) asaas(method, path string, in, out any) error {
	var body io.Reader
	if in != nil {
		b, _ := json.Marshal(in)
		body = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, a.cfg.asaas.url+path, body)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("access_token", a.cfg.asaas.key)
	req.Header.Set("User-Agent", "gabrielaejunior/1.0")
	res, err := asaasClient.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if res.StatusCode == http.StatusBadRequest {
		var e struct {
			Errors []struct{ Description string }
		}
		if json.Unmarshal(raw, &e) == nil && len(e.Errors) > 0 {
			return errAsaas{e.Errors[0].Description}
		}
	}
	if res.StatusCode/100 != 2 {
		return fmt.Errorf("asaas %s %s: %d %s", method, path, res.StatusCode, raw)
	}
	return json.Unmarshal(raw, out)
}

type pagador struct {
	Nome     string `json:"nome"`
	CPF      string `json:"cpf"`
	Email    string `json:"email"`
	Telefone string `json:"telefone"`
	CEP      string `json:"cep"`
	Numero   string `json:"numero"`
}

type cartao struct {
	Nome   string `json:"nome"`
	Numero string `json:"numero"`
	Mes    string `json:"mes"`
	Ano    string `json:"ano"`
	CVV    string `json:"cvv"`
	Vezes  int    `json:"parcelas"` // 1 a 3, sem juros para quem paga
}

// customer: reaproveita o cliente pelo CPF para não duplicar no painel do Asaas.
func (a *app) customer(p pagador) (string, error) {
	var found struct{ Data []struct{ ID string } }
	if err := a.asaas("GET", "/customers?limit=1&cpfCnpj="+url.QueryEscape(p.CPF), nil, &found); err != nil {
		return "", err
	}
	if len(found.Data) > 0 {
		return found.Data[0].ID, nil
	}
	var c struct{ ID string }
	err := a.asaas("POST", "/customers", map[string]any{
		"name": p.Nome, "cpfCnpj": p.CPF, "email": p.Email, "mobilePhone": p.Telefone,
		"postalCode": p.CEP, "addressNumber": p.Numero, "notificationDisabled": true,
	}, &c)
	return c.ID, err
}

type cobranca struct {
	ID     string `json:"id"`
	Status string `json:"status"`
}

// charge cria a cobrança. Com cartão, o Asaas já tenta cobrar (status CONFIRMED = aprovado).
func (a *app) charge(ref int64, customer, titulo string, cents int, p pagador, card *cartao, ip string) (cobranca, error) {
	body := map[string]any{
		"customer":          customer,
		"billingType":       "PIX",
		"value":             float64(cents) / 100,
		"dueDate":           time.Now().In(time.FixedZone("BRT", -3*3600)).Format("2006-01-02"),
		"description":       "Presente de casamento · Gabriela e Junior · " + titulo,
		"externalReference": strconv.FormatInt(ref, 10),
	}
	if card != nil {
		if card.Vezes > 1 { // parcelado: o Asaas divide totalValue em installmentCount cobranças no mesmo cartão
			body["installmentCount"] = card.Vezes
			body["totalValue"] = body["value"]
			delete(body, "value")
		}
		body["billingType"] = "CREDIT_CARD"
		body["remoteIp"] = ip
		body["creditCard"] = map[string]string{
			"holderName": card.Nome, "number": card.Numero, "expiryMonth": card.Mes, "expiryYear": card.Ano, "ccv": card.CVV,
		}
		body["creditCardHolderInfo"] = map[string]string{
			"name": p.Nome, "email": p.Email, "cpfCnpj": p.CPF, "postalCode": p.CEP, "addressNumber": p.Numero, "mobilePhone": p.Telefone,
		}
	}
	var c cobranca
	err := a.asaas("POST", "/payments", body, &c)
	return c, err
}

type pixQR struct {
	Imagem string `json:"imagem"` // PNG em base64
	Codigo string `json:"codigo"` // copia e cola
}

func (a *app) pixQRCode(paymentID string) (pixQR, error) {
	var q struct{ EncodedImage, Payload string }
	err := a.asaas("GET", "/payments/"+paymentID+"/pixQrCode", nil, &q)
	return pixQR{q.EncodedImage, q.Payload}, err
}

// asaasWebhook: o Asaas manda o token escolhido no painel no cabeçalho asaas-access-token.
// Responde 200 para tudo que entendeu (mesmo eventos ignorados); erro de banco = 500 e o Asaas reenvia.
func (a *app) asaasWebhook(w http.ResponseWriter, r *http.Request) {
	tok := a.cfg.asaas.webhookToken
	if tok == "" || subtle.ConstantTimeCompare([]byte(r.Header.Get("asaas-access-token")), []byte(tok)) != 1 {
		http.Error(w, "token inválido", http.StatusUnauthorized)
		return
	}
	var ev struct {
		Event   string `json:"event"`
		Payment struct {
			ID string `json:"id"`
		} `json:"payment"`
	}
	if readJSON(r, &ev) != nil {
		http.Error(w, "json inválido", http.StatusBadRequest)
		return
	}
	// Pix: PAYMENT_RECEIVED. Cartão: PAYMENT_CONFIRMED (e RECEIVED ~30 dias depois). Os dois = pago.
	if (ev.Event == "PAYMENT_RECEIVED" || ev.Event == "PAYMENT_CONFIRMED") && ev.Payment.ID != "" {
		if err := a.markPaid(r, ev.Payment.ID); err != nil {
			serverError(w, err)
			return
		}
		log.Printf("asaas: %s %s", ev.Event, ev.Payment.ID)
	}
	writeJSON(w, http.StatusOK, map[string]bool{"received": true})
}

// markPaid é idempotente: eventos podem chegar repetidos.
func (a *app) markPaid(r *http.Request, paymentID string) error {
	_, err := a.db.Exec(r.Context(),
		`update presente_recebido set status = 'pago', pago_em = now() where asaas_id = $1 and status <> 'pago'`, paymentID)
	return err
}

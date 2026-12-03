package main

import (
	"strings"
	"testing"
)

func TestCRC16(t *testing.T) {
	if got := crc16("123456789"); got != 0x29B1 { // verificação padrão do CRC-16/CCITT-FALSE
		t.Fatalf("crc16 = %04X, quer 29B1", got)
	}
	// Exemplo do manual do BR Code (Banco Central), que termina em 63041D3D
	ex := "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304"
	if got := crc16(ex); got != 0x1D3D {
		t.Fatalf("crc16(exemplo BCB) = %04X, quer 1D3D", got)
	}
}

func TestPixPayload(t *testing.T) {
	p := pixConfig{key: "123e4567-e12b-12d1-a456-426655440000", name: "Fulano de Tal", city: "Brasília"}
	want := "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO DE TAL6008BRASILIA62070503***6304"
	if got := p.payload(0); !strings.HasPrefix(got, want) || len(got) != len(want)+4 {
		t.Fatalf("payload:\n got %s\nwant %s????", got, want)
	}
	if got := p.payload(35050); !strings.Contains(got, "5303986"+"5406350.50"+"5802BR") {
		t.Fatalf("valor ausente: %s", got)
	}
	if (pixConfig{}).payload(100) != "" {
		t.Fatal("sem chave deve devolver vazio")
	}
}

func TestNormalize(t *testing.T) {
	if got := normalize("  Ana   LÚCIA  da Conceição "); got != "ana lucia da conceicao" {
		t.Fatalf("normalize = %q", got)
	}
}

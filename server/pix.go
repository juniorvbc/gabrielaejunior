package main

import (
	"fmt"
	"strings"
)

type pixConfig struct{ key, name, city string }

// payload monta o "Pix copia e cola" (BR Code estático, padrão EMV do Banco Central).
// cents = 0 deixa o valor em aberto (Pix com valor livre). Sem chave configurada, devolve "".
func (p pixConfig) payload(cents int) string {
	if p.key == "" {
		return ""
	}
	f := func(id, v string) string { return fmt.Sprintf("%s%02d%s", id, len(v), v) }
	name := clip(strings.ToUpper(unaccent.Replace(strings.ToLower(p.name))), 25)
	city := clip(strings.ToUpper(unaccent.Replace(strings.ToLower(p.city))), 15)

	s := f("00", "01") +
		f("26", f("00", "br.gov.bcb.pix")+f("01", p.key)) +
		f("52", "0000") +
		f("53", "986")
	if cents > 0 {
		s += f("54", fmt.Sprintf("%d.%02d", cents/100, cents%100))
	}
	s += f("58", "BR") + f("59", name) + f("60", city) + f("62", f("05", "***")) + "6304"
	return s + fmt.Sprintf("%04X", crc16(s))
}

// crc16: CRC-16/CCITT-FALSE (polinômio 0x1021, início 0xFFFF), exigido pelo BR Code.
func crc16(s string) uint16 {
	crc := uint16(0xFFFF)
	for i := 0; i < len(s); i++ {
		crc ^= uint16(s[i]) << 8
		for b := 0; b < 8; b++ {
			if crc&0x8000 != 0 {
				crc = crc<<1 ^ 0x1021
			} else {
				crc <<= 1
			}
		}
	}
	return crc
}

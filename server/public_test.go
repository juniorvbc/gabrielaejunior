package main

import "testing"

func TestNormalize(t *testing.T) {
	for in, want := range map[string]string{
		"Familia Sady Vilas Boas":     "familia sady vilas boas",
		"  FAMÍLIA  sady Vilas-Boas ": "familia sady vilas boas",
		"Família Conceição":        "familia conceicao",
		"Sant'Ana":                    "santana",
		"Sant’Ana":                    "santana",
		"---":                         "",
	} {
		if got := normalize(in); got != want {
			t.Errorf("normalize(%q) = %q, quero %q", in, got, want)
		}
	}
}

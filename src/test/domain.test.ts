import { describe, expect, it } from "vitest";

import {
  contactBlockReason,
  ensureCompliantMessage,
  instagramFromWebsite,
  normalizePhoneBR,
} from "@/lib/domain";

const now = new Date("2026-12-16T12:00:00Z");

describe("regras de contato", () => {
  it("bloqueia número que está na lista de bloqueio", () => {
    const reason = contactBlockReason({
      phone: "(22) 98160-5225",
      optOutPhones: new Set(["5522981605225"]),
      lastContactAt: null,
      minDaysBetweenContacts: 7,
      now,
    });
    expect(reason).toMatch(/lista de bloqueio/);
  });

  it("bloqueia novo contato antes do intervalo mínimo e libera depois", () => {
    const base = { phone: "22981605225", optOutPhones: new Set<string>(), minDaysBetweenContacts: 7, now };
    expect(contactBlockReason({ ...base, lastContactAt: "2026-12-12T12:00:00Z" })).toMatch(/Aguarde mais 3/);
    expect(contactBlockReason({ ...base, lastContactAt: "2026-12-01T12:00:00Z" })).toBeNull();
    expect(contactBlockReason({ ...base, lastContactAt: null })).toBeNull();
  });

  it("bloqueia empresa sem telefone válido", () => {
    expect(
      contactBlockReason({ phone: "123", optOutPhones: new Set(), lastContactAt: null, minDaysBetweenContacts: 7 }),
    ).toMatch(/telefone válido/);
  });

  it("toda mensagem identifica o remetente e oferece a saída", () => {
    const text = ensureCompliantMessage("Posso apresentar como funciona?", "PlacaSmartNF");
    expect(text).toContain("PlacaSmartNF");
    expect(text).toContain("SAIR");
    expect(ensureCompliantMessage(text, "PlacaSmartNF")).toBe(text);
  });
});

describe("dados das empresas", () => {
  it("normaliza telefones brasileiros", () => {
    expect(normalizePhoneBR("(22) 2522-1234")).toBe("552225221234");
    expect(normalizePhoneBR("+55 22 98160-5225")).toBe("5522981605225");
    expect(normalizePhoneBR(null)).toBeNull();
  });

  it("só reconhece Instagram quando o próprio site informado é o perfil", () => {
    expect(instagramFromWebsite("https://www.instagram.com/consultorgoogle_/")).toBe(
      "https://instagram.com/consultorgoogle_",
    );
    expect(instagramFromWebsite("https://exemplo.com.br")).toBeNull();
  });
});

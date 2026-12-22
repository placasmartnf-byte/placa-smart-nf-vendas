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

import { qualifyByRules, templateMessage } from "@/lib/domain";

const catalog = [
  { slug: "plaquinha-google", name: "Plaquinha Google", kind: "plaquinha", benefits: ["Mais avaliações no Google"] },
  { slug: "plaquinha-cardapio", name: "Plaquinha Cardápio", kind: "plaquinha", benefits: ["Cardápio no celular do cliente."] },
  { slug: "plaquinha-pix", name: "Plaquinha Pix", kind: "plaquinha", benefits: [] },
  { slug: "cartao-whatsapp", name: "Cartão WhatsApp", kind: "cartao", benefits: [] },
];

describe("análise e mensagem sem IA", () => {
  it("pontua pelo segmento e pelos dados públicos da empresa", () => {
    const full = qualifyByRules(
      { name: "Cantina", segment: "Restaurantes", city: "Nova Friburgo", phone: "(22) 98160-5225", website: "https://cantina.example", instagram: "https://instagram.com/cantina", rating: 4.5, reviews_count: 120 },
      catalog,
      [],
    );
    expect(full.score).toBe(100);
    expect(full.potential).toBe("alto");
    expect(full.recommended_products).toEqual(["plaquinha-cardapio", "plaquinha-google", "plaquinha-pix"]);

    const bare = qualifyByRules(
      { name: "Contábil", segment: "Escritórios", city: null, phone: null, website: null, instagram: null, rating: null, reviews_count: null },
      catalog,
      [],
    );
    expect(bare.score).toBe(22);
    expect(bare.potential).toBe("baixo");
    expect(bare.recommended_products[0]).toBe("cartao-whatsapp");
    expect(bare.next_action).toMatch(/telefone/);
  });

  it("coloca os produtos prioritários na frente", () => {
    const q = qualifyByRules(
      { name: "Cantina", segment: "Restaurantes", city: null, phone: null, website: null, instagram: null, rating: null, reviews_count: null },
      catalog,
      ["plaquinha-pix"],
    );
    expect(q.recommended_products[0]).toBe("plaquinha-pix");
  });

  it("a mensagem pronta identifica o remetente, cita o produto e oferece a saída", () => {
    const body = templateMessage({
      company: { name: "Cantina", city: "Nova Friburgo" },
      product: catalog[1] ?? null,
      senderPerson: "Cássio Domingos",
      senderName: "PlacaSmartNF",
    });
    const text = ensureCompliantMessage(body, "PlacaSmartNF");
    expect(text).toContain("Cássio Domingos, da PlacaSmartNF");
    expect(text).toContain("Plaquinha Cardápio");
    expect(text).toContain("SAIR");
  });
});

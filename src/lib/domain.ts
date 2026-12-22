export const STAGES = [
  { id: "localizada", label: "Empresa localizada" },
  { id: "analisado", label: "Lead analisado" },
  { id: "qualificado", label: "Lead qualificado" },
  { id: "mensagem_preparada", label: "Mensagem preparada" },
  { id: "aguardando_aprovacao", label: "Aguardando aprovação" },
  { id: "contato_realizado", label: "Contato realizado" },
  { id: "aguardando_resposta", label: "Aguardando resposta" },
  { id: "interessado", label: "Cliente interessado" },
  { id: "proposta_enviada", label: "Proposta enviada" },
  { id: "venda_concluida", label: "Venda concluída" },
  { id: "venda_perdida", label: "Venda perdida" },
] as const;

export type StageId = (typeof STAGES)[number]["id"];

export function stageLabel(id: string): string {
  return STAGES.find((s) => s.id === id)?.label ?? id;
}

/** Stages that come before any contact was made. */
export const PRE_CONTACT_STAGES: readonly string[] = [
  "localizada",
  "analisado",
  "qualificado",
  "mensagem_preparada",
  "aguardando_aprovacao",
];

export const SEGMENTS = [
  "Restaurantes",
  "Pizzarias",
  "Bares",
  "Cafeterias",
  "Padarias",
  "Hotéis",
  "Pousadas",
  "Salões de beleza",
  "Barbearias",
  "Clínicas",
  "Consultórios",
  "Academias",
  "Lojas",
  "Imobiliárias",
  "Escritórios",
  "Pet shops",
] as const;

export const POTENTIAL_LABEL: Record<string, string> = {
  alto: "Alto",
  medio: "Médio",
  baixo: "Baixo",
};

export const OPT_OUT_LINE =
  "Se preferir não receber novas mensagens, é só responder SAIR que não entramos mais em contato.";

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "America/Sao_Paulo",
  });
}

/** Digits only, with Brazil's country code. Null when the number cannot be a Brazilian phone. */
export function normalizePhoneBR(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = digits.replace(/^0+/, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return null;
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** Every outgoing message names the sender and offers a simple way to stop receiving contacts. */
export function ensureCompliantMessage(body: string, senderName: string): string {
  let text = body.trim();
  if (!text.toLowerCase().includes(senderName.toLowerCase())) {
    text = `Olá! Aqui é da ${senderName}.\n\n${text}`;
  }
  if (!/\bSAIR\b/.test(text)) {
    text = `${text}\n\n${OPT_OUT_LINE}`;
  }
  return text;
}

export interface ContactCheck {
  phone: string | null | undefined;
  optOutPhones: ReadonlySet<string>;
  lastContactAt: string | null | undefined;
  minDaysBetweenContacts: number;
  now?: Date;
}

/** Why a lead cannot be contacted now, or null when contact is allowed. */
export function contactBlockReason(check: ContactCheck): string | null {
  const phone = normalizePhoneBR(check.phone);
  if (!phone) return "Esta empresa não tem um telefone válido para WhatsApp.";
  if (check.optOutPhones.has(phone)) {
    return "Este número está na lista de bloqueio: a empresa pediu para não receber contatos.";
  }
  if (check.lastContactAt) {
    const now = check.now ?? new Date();
    const elapsedDays = (now.getTime() - new Date(check.lastContactAt).getTime()) / 86_400_000;
    if (elapsedDays < check.minDaysBetweenContacts) {
      const wait = Math.ceil(check.minDaysBetweenContacts - elapsedDays);
      return `Último contato há menos de ${check.minDaysBetweenContacts} dias. Aguarde mais ${wait} dia(s) para um novo contato.`;
    }
  }
  return null;
}

export function instagramFromWebsite(website: string | null | undefined): string | null {
  if (!website) return null;
  const match = /instagram\.com\/([A-Za-z0-9._]+)/i.exec(website);
  return match?.[1] ? `https://instagram.com/${match[1]}` : null;
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export function toCsv(rows: Array<Record<string, string | number | null | undefined>>): string {
  const first = rows[0];
  if (!first) return "";
  const headers = Object.keys(first);
  const esc = (v: string | number | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [headers.map(esc).join(";"), ...rows.map((r) => headers.map((h) => esc(r[h])).join(";"))].join(
    "\r\n",
  );
}

/* ---------- Análise e mensagem sem IA (regras fixas, sem custo) ---------- */

export interface CompanyFacts {
  name: string;
  segment: string;
  city: string | null;
  phone: string | null;
  website: string | null;
  instagram: string | null;
  rating: number | null;
  reviews_count: number | null;
}

export interface CatalogItem {
  slug: string;
  name: string;
  kind: string;
  benefits: string[];
}

export interface Qualification {
  score: number;
  potential: "alto" | "medio" | "baixo";
  recommended_products: string[];
  justification: string;
  sales_argument: string;
  next_action: string;
}

interface SegmentProfile {
  base: number;
  topics: string[];
  kind: "plaquinha" | "cartao";
  reason: string;
}

const COUNTER = "Segmento com atendimento presencial ao público, onde uma plaquinha no balcão ou na mesa costuma ser útil.";
const VISITS = "Segmento que recebe clientes no local, com boa chance de uso dos produtos.";
const OFFICE = "Segmento com menos atendimento de balcão; os cartões costumam fazer mais sentido.";
const DEFAULT_PROFILE: SegmentProfile = {
  base: 28,
  topics: ["google", "whatsapp", "instagram"],
  kind: "plaquinha",
  reason: "Segmento fora da lista padrão; a aderência é uma hipótese.",
};

const SEGMENT_PROFILES: Record<string, SegmentProfile> = {
  Restaurantes: { base: 40, topics: ["cardapio", "google", "pix"], kind: "plaquinha", reason: COUNTER },
  Pizzarias: { base: 40, topics: ["cardapio", "google", "pix"], kind: "plaquinha", reason: COUNTER },
  Bares: { base: 40, topics: ["cardapio", "pix", "google"], kind: "plaquinha", reason: COUNTER },
  Cafeterias: { base: 40, topics: ["cardapio", "wifi", "google"], kind: "plaquinha", reason: COUNTER },
  Padarias: { base: 40, topics: ["pix", "google", "cardapio"], kind: "plaquinha", reason: COUNTER },
  Hotéis: { base: 40, topics: ["google", "wifi", "instagram"], kind: "plaquinha", reason: COUNTER },
  Pousadas: { base: 40, topics: ["google", "wifi", "instagram"], kind: "plaquinha", reason: COUNTER },
  "Salões de beleza": { base: 40, topics: ["google", "instagram", "pix"], kind: "plaquinha", reason: COUNTER },
  Barbearias: { base: 40, topics: ["google", "instagram", "pix"], kind: "plaquinha", reason: COUNTER },
  Clínicas: { base: 32, topics: ["google", "whatsapp", "wifi"], kind: "plaquinha", reason: VISITS },
  Consultórios: { base: 32, topics: ["google", "whatsapp", "wifi"], kind: "plaquinha", reason: VISITS },
  Academias: { base: 32, topics: ["instagram", "google", "wifi"], kind: "plaquinha", reason: VISITS },
  Lojas: { base: 32, topics: ["google", "instagram", "pix"], kind: "plaquinha", reason: VISITS },
  "Pet shops": { base: 32, topics: ["google", "instagram", "pix"], kind: "plaquinha", reason: VISITS },
  Imobiliárias: { base: 22, topics: ["whatsapp", "google", "instagram"], kind: "cartao", reason: OFFICE },
  Escritórios: { base: 22, topics: ["whatsapp", "google"], kind: "cartao", reason: OFFICE },
};

/**
 * Pontuação de 0 a 100 por regras fixas: segmento (até 40), telefone válido para WhatsApp (25),
 * Instagram (10), site (5), ter avaliações (10) e ter 50 ou mais avaliações (10; menos que isso, 5).
 */
export function qualifyByRules(
  company: CompanyFacts,
  products: readonly CatalogItem[],
  priorityProducts: readonly string[],
): Qualification {
  const profile = SEGMENT_PROFILES[company.segment] ?? DEFAULT_PROFILE;
  const hasPhone = normalizePhoneBR(company.phone) !== null;
  const reviews = company.reviews_count ?? 0;

  let score = profile.base;
  if (hasPhone) score += 25;
  if (company.instagram) score += 10;
  if (company.website) score += 5;
  if (company.rating != null) score += 10;
  if (reviews >= 50) score += 10;
  else if (reviews > 0) score += 5;
  score = Math.min(100, score);

  const matched = profile.topics
    .map(
      (topic) =>
        products.find((p) => p.slug === `${profile.kind}-${topic}`) ??
        products.find((p) => p.slug.endsWith(`-${topic}`)),
    )
    .filter((p): p is CatalogItem => p !== undefined);
  const recommended = [
    ...matched.filter((p) => priorityProducts.includes(p.slug)),
    ...matched.filter((p) => !priorityProducts.includes(p.slug)),
  ];
  const first = recommended[0];

  const facts = [
    profile.reason,
    hasPhone
      ? "Tem telefone público que pode receber WhatsApp."
      : "Não há telefone válido para WhatsApp nos dados coletados.",
    company.instagram ? "Informa Instagram." : null,
    company.website ? "Informa site." : null,
    company.rating != null
      ? `Tem avaliações públicas registradas (nota ${company.rating}, ${reviews} avaliações).`
      : "Não há avaliações nos dados coletados.",
    "Pontuação calculada por regras fixas a partir desses dados públicos.",
  ];

  return {
    score,
    potential: score >= 70 ? "alto" : score >= 45 ? "medio" : "baixo",
    recommended_products: recommended.map((p) => p.slug),
    justification: facts.filter(Boolean).join(" "),
    sales_argument: first
      ? `Comece pela ${first.name}.${first.benefits[0] ? ` Benefício a destacar: ${first.benefits[0].replace(/\.$/, "")}.` : ""}`
      : "Apresente o produto do catálogo que mais combina com a rotina da empresa.",
    next_action: hasPhone
      ? "Gerar a mensagem de WhatsApp, revisar e aprovar antes do contato."
      : "Procurar um telefone de contato da empresa antes de abordar.",
  };
}

/** Primeira mensagem de WhatsApp a partir de um modelo fixo, sem IA. */
export function templateMessage(input: {
  company: Pick<CompanyFacts, "name" | "city">;
  product: Pick<CatalogItem, "name" | "benefits"> | null;
  senderPerson: string;
  senderName: string;
}): string {
  const { company, product } = input;
  const place = company.city ? ` em ${company.city}` : "";
  const benefit = product?.benefits[0]?.replace(/\.$/, "");
  const offer = product
    ? `acredito que a ${product.name} pode ser útil para vocês.${benefit ? ` ${benefit}.` : ""}`
    : "acredito que nossas plaquinhas e cartões inteligentes podem ser úteis para vocês.";
  return [
    `Olá! Aqui é ${input.senderPerson}, da ${input.senderName}.`,
    `Conheci a ${company.name}${place} e ${offer}`,
    "Funciona por aproximação (NFC) ou QR Code, sem aplicativo, e já vai personalizada e configurada.",
    "Posso te mostrar como funciona?",
  ].join("\n\n");
}

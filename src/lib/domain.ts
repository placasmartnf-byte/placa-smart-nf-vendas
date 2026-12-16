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

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { aiJson, aiText, type ChatTurn } from "./ai.server";
import {
  PRE_CONTACT_STAGES,
  ensureCompliantMessage,
  formatBRL,
  normalizePhoneBR,
  qualifyByRules,
  templateMessage,
  type Qualification,
} from "./domain";
import { IntegrationError, geocodeCity, searchPlaces } from "./osm.server";

type Db = SupabaseClient<Database>;

export interface ActionResult<T> {
  ok: boolean;
  error?: string;
  data?: T;
}

function fail<T>(error: string): ActionResult<T> {
  return { ok: false, error };
}

async function loadSettings(db: Db) {
  const { data, error } = await db.from("settings").select("*").single();
  if (error || !data) throw new Error("Não foi possível ler as configurações.");
  return data;
}

async function audit(db: Db, userId: string, action: string, entity: string, entityId: string | null, details: Record<string, string | number | boolean | null>) {
  const { error } = await db
    .from("audit_logs")
    .insert({ user_id: userId, action, entity, entity_id: entityId, details });
  if (error) console.error("audit log failed", error.message);
}

export interface SearchInput {
  city: string;
  state: string;
  country: string;
  radiusKm: number;
  segment: string;
  quantity: number;
}

export interface SearchSummary {
  found: number;
  added: number;
  updated: number;
  limited: boolean;
}

export async function runCompanySearch(db: Db, userId: string, input: SearchInput): Promise<ActionResult<SearchSummary>> {
  const settings = await loadSettings(db);
  if (settings.automations_paused) {
    return fail("As automações estão pausadas. Reative-as em Automações para buscar empresas.");
  }
  try {
    const place = [input.city, input.state, input.country].filter(Boolean).join(", ");
    const center = await geocodeCity(place);
    if (!center) return fail(`Não encontramos a cidade "${place}". Confira o nome e tente de novo.`);

    const { places, limited } = await searchPlaces({
      segment: input.segment,
      center,
      fallback: { city: input.city, state: input.state, country: input.country },
      radiusKm: input.radiusKm,
      quantity: input.quantity,
      beforeRequest: async () => {
        const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
        const { data: usage } = await db
          .from("api_usage")
          .select("count")
          .eq("day", today)
          .eq("service", "osm_search")
          .maybeSingle();
        if ((usage?.count ?? 0) >= settings.daily_search_limit) return false;
        const { error } = await db.rpc("bump_api_usage", { _service: "osm_search" });
        if (error) throw new Error("Não foi possível registrar o uso da busca.");
        return true;
      },
    });

    if (places.length === 0) {
      if (limited) {
        return fail(`O limite diário de ${settings.daily_search_limit} buscas foi atingido. Ele pode ser ajustado em Automações.`);
      }
      return { ok: true, data: { found: 0, added: 0, updated: 0, limited } };
    }

    const ids = places.map((p) => p.place_id);
    const { data: existing, error: existingError } = await db
      .from("companies")
      .select("id, place_id")
      .in("place_id", ids);
    if (existingError) throw new Error(existingError.message);
    const known = new Set((existing ?? []).map((c) => c.place_id));

    const now = new Date().toISOString();
    const fresh = places.filter((p) => !known.has(p.place_id));
    const stale = places.filter((p) => known.has(p.place_id));

    if (fresh.length > 0) {
      const { data: inserted, error } = await db
        .from("companies")
        .insert(fresh.map((p) => ({ ...p, source: "OpenStreetMap", segment: input.segment, created_by: userId, collected_at: now, updated_at: now })))
        .select("id");
      if (error) throw new Error(error.message);
      const { error: leadError } = await db
        .from("leads")
        .insert((inserted ?? []).map((c) => ({ company_id: c.id, owner_id: userId })));
      if (leadError) throw new Error(leadError.message);
    }
    for (const p of stale) {
      const { place_id, ...fields } = p;
      const { error } = await db.from("companies").update({ ...fields, updated_at: now }).eq("place_id", place_id);
      if (error) throw new Error(error.message);
    }

    await audit(db, userId, "busca_empresas", "companies", null, {
      cidade: place,
      segmento: input.segment,
      raio_km: input.radiusKm,
      encontradas: places.length,
      novas: fresh.length,
    });
    return { ok: true, data: { found: places.length, added: fresh.length, updated: stale.length, limited } };
  } catch (error) {
    if (error instanceof IntegrationError) return fail(error.message);
    console.error("company search failed", error);
    return fail("Não foi possível concluir a busca. Tente novamente.");
  }
}

async function loadLeadContext(db: Db, leadId: string) {
  const { data: lead, error } = await db
    .from("leads")
    .select("*, companies(*)")
    .eq("id", leadId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!lead || !lead.companies) return null;
  const { data: products, error: productsError } = await db
    .from("products")
    .select("slug, name, kind, price_cents, description, benefits")
    .eq("active", true)
    .order("sort_order");
  if (productsError) throw new Error(productsError.message);
  return { lead, company: lead.companies, products: products ?? [] };
}

type LeadContext = NonNullable<Awaited<ReturnType<typeof loadLeadContext>>>;

function catalogText(products: LeadContext["products"]): string {
  return products
    .map((p) => `- ${p.slug}: ${p.name} (${formatBRL(p.price_cents)}). ${p.description} Benefícios: ${p.benefits.join("; ")}.`)
    .join("\n");
}

function companyText(company: LeadContext["company"]): string {
  return [
    `Nome: ${company.name}`,
    `Segmento pesquisado: ${company.segment}`,
    `Endereço: ${company.address ?? "não informado"}`,
    `Telefone público: ${company.phone ? "informado" : "não informado"}`,
    `Site: ${company.website ?? "não informado"}`,
    `Instagram: ${company.instagram ?? "não informado"}`,
    `Avaliação no Google: ${company.rating ?? "sem nota"} (${company.reviews_count ?? 0} avaliações)`,
  ].join("\n");
}

const COMPANY_FACTS = `Você trabalha para a PlacaSmartNF, de Nova Friburgo (RJ), que vende plaquinhas e cartões inteligentes com NFC e QR Code. Personalização e configuração estão incluídas no valor. Pagamento por Pix, cartão ou parcelamento. Atende Nova Friburgo e região, com entrega combinada com o cliente. O QR Code funciona em qualquer celular com câmera e o NFC na maioria dos smartphones atuais; não precisa de aplicativo nem de bateria.
Regras: use apenas os produtos e preços do catálogo abaixo. Nunca invente descontos, prazos, garantias ou condições. Nunca afirme que a empresa tem um problema: você só conhece os dados públicos listados; fale em oportunidades e hipóteses ("pode ajudar a", "costuma facilitar"). Escreva em português do Brasil.`;

function parseQualification(raw: unknown, validSlugs: Set<string>): Qualification | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const score = r["score"];
  const potential = r["potential"];
  const products = r["recommended_products"];
  if (typeof score !== "number" || !Array.isArray(products)) return null;
  if (potential !== "alto" && potential !== "medio" && potential !== "baixo") return null;
  const text = (key: string) => (typeof r[key] === "string" ? (r[key] as string) : "");
  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    potential,
    recommended_products: products.filter((p): p is string => typeof p === "string" && validSlugs.has(p)),
    justification: text("justification"),
    sales_argument: text("sales_argument"),
    next_action: text("next_action"),
  };
}

export async function runQualification(db: Db, userId: string, leadId: string): Promise<ActionResult<{ score: number }>> {
  const settings = await loadSettings(db);
  if (settings.automations_paused) return fail("As automações estão pausadas. Reative-as em Automações para continuar.");
  const ctx = await loadLeadContext(db, leadId);
  if (!ctx) return fail("Lead não encontrado.");

  let raw: unknown;
  try {
    raw = !settings.use_ai
      ? qualifyByRules(ctx.company, ctx.products, settings.priority_products)
      : await aiJson(
      `${COMPANY_FACTS}\n\nCatálogo:\n${catalogText(ctx.products)}\n\nProdutos prioritários da empresa: ${settings.priority_products.join(", ") || "nenhum definido"}.\n\nAvalie a aderência da empresa aos produtos. A pontuação vai de 0 a 100 e reflete o quanto o tipo de negócio e os dados públicos indicam que os produtos fazem sentido (atendimento presencial ao público, presença no Google, redes sociais, telefone disponível para contato). Na justificativa, cite apenas os dados fornecidos e deixe claro o que é hipótese. Recomende de 1 a 4 produtos usando os identificadores do catálogo.`,
      companyText(ctx.company),
      "lead_qualification",
      {
        type: "object",
        additionalProperties: false,
        required: ["score", "potential", "recommended_products", "justification", "sales_argument", "next_action"],
        properties: {
          score: { type: "integer" },
          potential: { type: "string", enum: ["alto", "medio", "baixo"] },
          recommended_products: { type: "array", items: { type: "string" } },
          justification: { type: "string" },
          sales_argument: { type: "string" },
          next_action: { type: "string" },
        },
      },
    );
  } catch (error) {
    return fail(error instanceof Error ? error.message : "A análise falhou.");
  }

  const q = parseQualification(raw, new Set(ctx.products.map((p) => p.slug)));
  if (!q) return fail("A análise ficou incompleta. Tente novamente.");

  const value = ctx.products
    .filter((p) => q.recommended_products.includes(p.slug))
    .reduce((sum, p) => sum + p.price_cents, 0);
  const early = ctx.lead.stage === "localizada" || ctx.lead.stage === "analisado" || ctx.lead.stage === "qualificado";
  const { error } = await db
    .from("leads")
    .update({
      ...q,
      analyzed_at: new Date().toISOString(),
      ...(ctx.lead.potential_value_cents === 0 ? { potential_value_cents: value } : {}),
      ...(early ? { stage: q.score >= settings.min_score ? "qualificado" : "analisado" } : {}),
    })
    .eq("id", leadId);
  if (error) return fail("Não foi possível salvar a análise.");
  await audit(db, userId, settings.use_ai ? "qualificacao_ia" : "analise_lead", "leads", leadId, { pontuacao: q.score });
  return { ok: true, data: { score: q.score } };
}

export async function runMessageGeneration(
  db: Db,
  userId: string,
  leadId: string,
  productSlug: string | null,
): Promise<ActionResult<{ messageId: string }>> {
  const settings = await loadSettings(db);
  if (settings.automations_paused) return fail("As automações estão pausadas. Reative-as em Automações para continuar.");
  const ctx = await loadLeadContext(db, leadId);
  if (!ctx) return fail("Lead não encontrado.");

  const phone = normalizePhoneBR(ctx.company.phone);
  if (phone) {
    const { data: blocked } = await db.from("opt_out_list").select("id").eq("phone", phone).maybeSingle();
    if (blocked) return fail("Esta empresa está na lista de bloqueio e não pode receber mensagens.");
  }

  const slugs = productSlug ? [productSlug] : ctx.lead.recommended_products;
  const focus = ctx.products.filter((p) => slugs.includes(p.slug));
  let body: string;
  try {
    const ruleSlug = qualifyByRules(ctx.company, ctx.products, settings.priority_products).recommended_products[0];
    body = !settings.use_ai
      ? templateMessage({
          company: ctx.company,
          product: focus[0] ?? ctx.products.find((p) => p.slug === ruleSlug) ?? null,
          senderPerson: settings.sender_person,
          senderName: settings.sender_name,
        })
      : await aiText(
      `${COMPANY_FACTS}\n\nCatálogo:\n${catalogText(ctx.products)}\n\nEscreva a primeira mensagem de WhatsApp para esta empresa, em nome de ${settings.sender_person}, da ${settings.sender_name}. Requisitos: identifique o remetente logo no início; tom cordial e direto; no máximo 90 palavras; adapte ao segmento; apresente ${focus.length > 0 ? focus.map((p) => p.name).join(" e ") : "o produto mais adequado do catálogo"} e um benefício concreto; termine com uma pergunta simples que convide à resposta. Não cite preço, a menos que ajude. Não use emojis em excesso (no máximo um). Devolva apenas o texto da mensagem, sem aspas e sem a frase de descadastro (ela é adicionada depois).`,
      `${companyText(ctx.company)}\n\nArgumento sugerido na análise: ${ctx.lead.sales_argument ?? "nenhum"}`,
    );
  } catch (error) {
    return fail(error instanceof Error ? error.message : "A IA não respondeu.");
  }

  const { data: message, error } = await db
    .from("messages")
    .insert({
      lead_id: leadId,
      body: ensureCompliantMessage(body, settings.sender_name),
      product_slug: productSlug,
      created_by: userId,
    })
    .select("id")
    .single();
  if (error || !message) return fail("Não foi possível salvar a mensagem.");
  if (PRE_CONTACT_STAGES.includes(ctx.lead.stage)) {
    await db.from("leads").update({ stage: "aguardando_aprovacao" }).eq("id", leadId);
  }
  await audit(db, userId, "mensagem_gerada", "messages", message.id, { lead: leadId });
  return { ok: true, data: { messageId: message.id } };
}

export async function runConsultant(db: Db, leadId: string | null, turns: ChatTurn[]): Promise<ActionResult<{ reply: string }>> {
  const settings = await loadSettings(db);
  if (!settings.use_ai) {
    return fail("A inteligência artificial está desligada para não gastar créditos. Um administrador pode ligá-la em Automações.");
  }
  const { data: products, error } = await db
    .from("products")
    .select("slug, name, kind, price_cents, description, benefits")
    .eq("active", true)
    .order("sort_order");
  if (error) return fail("Não foi possível ler o catálogo.");
  let leadText = "";
  if (leadId) {
    const ctx = await loadLeadContext(db, leadId);
    if (ctx) {
      leadText = `\n\nEmpresa em atendimento:\n${companyText(ctx.company)}\nEtapa: ${ctx.lead.stage}. Pontuação: ${ctx.lead.score ?? "sem análise"}. Produtos recomendados: ${ctx.lead.recommended_products.join(", ") || "nenhum"}. Observações do vendedor: ${ctx.lead.notes || "nenhuma"}.`;
    }
  }
  try {
    const reply = await aiText(
      `${COMPANY_FACTS}\n\nCatálogo:\n${catalogText(products ?? [])}${leadText}\n\nVocê é o consultor comercial da equipe de vendas. Ajude o vendedor a escolher o produto mais adequado, criar abordagens, responder dúvidas e objeções do cliente, sugerir venda adicional e indicar o próximo passo para fechar. Se perguntarem algo que não está nas informações acima (prazo exato, desconto, estoque), diga que precisa ser confirmado com o responsável. Respostas curtas e práticas.`,
      turns,
    );
    return { ok: true, data: { reply } };
  } catch (e) {
    return fail(e instanceof Error ? e.message : "A IA não respondeu.");
  }
}

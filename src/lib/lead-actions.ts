import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

import { PRE_CONTACT_STAGES, normalizePhoneBR, stageLabel } from "./domain";

export type Company = Tables<"companies">;
export type Lead = Tables<"leads">;
export type LeadWithCompany = Lead & { companies: Company };
export type Message = Tables<"messages">;

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

async function audit(userId: string, action: string, entity: string, entityId: string, details: Record<string, string | number | null> = {}) {
  const { error } = await supabase
    .from("audit_logs")
    .insert({ user_id: userId, action, entity, entity_id: entityId, details });
  if (error) console.error("audit log failed", error.message);
}

export async function addHistory(leadId: string, userId: string, kind: "nota" | "contato" | "resposta" | "etapa" | "sistema", content: string) {
  check((await supabase.from("conversations").insert({ lead_id: leadId, kind, content, created_by: userId })).error);
}

/** Moves a lead to another stage; a concluded sale records its value. */
export async function changeStage(lead: Lead, stage: string, userId: string, saleCents?: number) {
  if (lead.stage === stage) return;
  check((await supabase.from("leads").update({ stage }).eq("id", lead.id)).error);
  await addHistory(lead.id, userId, "etapa", `Etapa alterada de "${stageLabel(lead.stage)}" para "${stageLabel(stage)}".`);
  if (stage === "venda_concluida" && saleCents != null) {
    check(
      (
        await supabase.from("sales").insert({
          lead_id: lead.id,
          total_cents: saleCents,
          description: lead.product_interest ?? lead.recommended_products.join(", "),
          created_by: userId,
        })
      ).error,
    );
  }
  await audit(userId, "mudanca_etapa", "leads", lead.id, { de: lead.stage, para: stage });
}

export async function saveMessageBody(message: Message, body: string) {
  // Editing sends the message back for approval.
  check(
    (
      await supabase
        .from("messages")
        .update({ body, status: "aguardando_aprovacao", approved_by: null, approved_at: null })
        .eq("id", message.id)
    ).error,
  );
}

export async function approveMessage(message: Message, userId: string) {
  check(
    (
      await supabase
        .from("messages")
        .update({ status: "aprovada", approved_by: userId, approved_at: new Date().toISOString() })
        .eq("id", message.id)
    ).error,
  );
  await audit(userId, "mensagem_aprovada", "messages", message.id, { lead: message.lead_id });
}

export async function discardMessage(message: Message) {
  check((await supabase.from("messages").update({ status: "descartada" }).eq("id", message.id)).error);
}

export async function registerContact(message: Message, lead: Lead, userId: string) {
  const now = new Date().toISOString();
  check((await supabase.from("messages").update({ status: "enviada", sent_at: now }).eq("id", message.id)).error);
  check(
    (
      await supabase
        .from("leads")
        .update({
          last_contact_at: now,
          ...(PRE_CONTACT_STAGES.includes(lead.stage) ? { stage: "contato_realizado" } : {}),
        })
        .eq("id", lead.id)
    ).error,
  );
  await addHistory(lead.id, userId, "contato", `Contato por WhatsApp:\n${message.body}`);
  await audit(userId, "contato_registrado", "leads", lead.id, { mensagem: message.id });
}

export async function addOptOut(input: { phone: string; companyName: string | null; requestType: "oposicao" | "exclusao"; reason: string; userId: string; lead?: Lead }) {
  const phone = normalizePhoneBR(input.phone);
  if (!phone) throw new Error("Informe um telefone válido com DDD.");
  const { error } = await supabase.from("opt_out_list").upsert(
    { phone, company_name: input.companyName, request_type: input.requestType, reason: input.reason, created_by: input.userId },
    { onConflict: "phone" },
  );
  check(error);
  if (input.lead) {
    check((await supabase.from("messages").update({ status: "descartada" }).eq("lead_id", input.lead.id).in("status", ["aguardando_aprovacao", "aprovada"])).error);
    await changeStage(input.lead, "venda_perdida", input.userId);
    await addHistory(input.lead.id, input.userId, "sistema", "Empresa pediu para não receber novos contatos. Número incluído na lista de bloqueio.");
  }
  await audit(input.userId, "bloqueio_adicionado", "opt_out_list", phone, { tipo: input.requestType });
}

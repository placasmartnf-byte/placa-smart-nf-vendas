import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { useState } from "react";

import { useStageChange } from "@/components/app/StageChange";
import { LoadingRows, PageHeader, QueryError, ScoreBadge } from "@/components/app/ui-bits";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { STAGES, formatBRL, formatDate } from "@/lib/domain";
import type { LeadWithCompany } from "@/lib/lead-actions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm")({
  head: () => ({ meta: [{ title: "CRM — PlacaSmartNF Sales IA" }] }),
  component: Crm,
});

const LIMIT = 600;
const OPEN_FOLLOWUP: readonly string[] = ["contato_realizado", "aguardando_resposta", "interessado", "proposta_enviada"];

function isStale(l: LeadWithCompany): boolean {
  if (!OPEN_FOLLOWUP.includes(l.stage)) return false;
  const last = new Date(l.last_contact_at ?? l.created_at).getTime();
  const next = l.next_activity_at ? new Date(l.next_activity_at).getTime() : 0;
  return Date.now() - last > 7 * 86_400_000 && next < Date.now();
}

function Crm() {
  const stage = useStageChange();
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const leads = useQuery({
    queryKey: ["leads", "board"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select("*, companies!inner(*)")
        .order("updated_at", { ascending: false })
        .order("id")
        .limit(LIMIT);
      if (error) throw new Error(error.message);
      return data as LeadWithCompany[];
    },
  });
  const owners = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("user_id, display_name, email");
      if (error) throw new Error(error.message);
      return new Map(data.map((p) => [p.user_id, p.display_name ?? p.email ?? "—"]));
    },
  });

  return (
    <>
      <PageHeader
        title="CRM"
        description="Arraste um cartão para outra coluna ou use o campo “Mover para” para mudar a etapa da venda."
      />
      {leads.isError ? (
        <QueryError error={leads.error} />
      ) : leads.isPending ? (
        <LoadingRows />
      ) : (
        <>
          {leads.data.length === LIMIT ? (
            <p className="mb-3 text-sm text-muted-foreground">
              Mostrando os {LIMIT} leads atualizados mais recentemente. Use a tela Leads para ver todos.
            </p>
          ) : null}
          <div className="flex gap-3 overflow-x-auto pb-4">
            {STAGES.map((column) => {
              const items = leads.data.filter((l) => l.stage === column.id);
              const total = items.reduce((sum, l) => sum + l.potential_value_cents, 0);
              return (
                <section
                  key={column.id}
                  aria-label={column.label}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOver(column.id);
                  }}
                  onDragLeave={() => setOver((o) => (o === column.id ? null : o))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const lead = leads.data.find((l) => l.id === dragging);
                    if (lead) stage.request(lead, column.id);
                    setDragging(null);
                    setOver(null);
                  }}
                  className={cn(
                    "flex w-72 shrink-0 flex-col rounded-xl border bg-muted/60 p-2",
                    over === column.id && "border-primary bg-secondary",
                  )}
                >
                  <header className="px-2 pb-2 pt-1">
                    <h2 className="font-sans text-sm font-semibold tracking-normal">
                      {column.label} <span className="font-normal text-muted-foreground">({items.length})</span>
                    </h2>
                    <p className="text-xs text-muted-foreground">{formatBRL(total)}</p>
                  </header>
                  <ul className="flex min-h-24 flex-col gap-2">
                    {items.map((l) => (
                      <li
                        key={l.id}
                        draggable
                        onDragStart={() => setDragging(l.id)}
                        onDragEnd={() => setDragging(null)}
                        className={cn(
                          "cursor-grab rounded-lg border bg-card p-3 text-sm shadow-xs active:cursor-grabbing",
                          dragging === l.id && "opacity-50",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link to="/leads/$leadId" params={{ leadId: l.id }} className="min-w-0 font-medium text-foreground hover:text-primary hover:underline">
                            {l.companies.name}
                          </Link>
                          <ScoreBadge score={l.score} />
                        </div>
                        <dl className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                          {l.contact_name ? <div>Contato: {l.contact_name}</div> : null}
                          <div>Telefone: {l.companies.phone ?? "—"}</div>
                          <div>Produto: {l.product_interest ?? (l.recommended_products.length > 0 ? `${l.recommended_products.length} recomendado(s)` : "—")}</div>
                          <div>Valor potencial: {l.potential_value_cents > 0 ? formatBRL(l.potential_value_cents) : "—"}</div>
                          <div>Último contato: {formatDate(l.last_contact_at)}</div>
                          {l.next_activity ? (
                            <div>
                              Próxima: {l.next_activity} {l.next_activity_at ? `(${formatDate(l.next_activity_at)})` : ""}
                            </div>
                          ) : null}
                          {l.owner_id ? <div>Responsável: {owners.data?.get(l.owner_id) ?? "—"}</div> : null}
                        </dl>
                        {isStale(l) ? (
                          <p className="mt-2 flex items-center gap-1 text-xs font-medium text-destructive">
                            <AlertTriangle className="size-3.5" /> Sem acompanhamento há mais de 7 dias
                          </p>
                        ) : null}
                        <Select value={l.stage} onValueChange={(v) => stage.request(l, v)}>
                          <SelectTrigger aria-label={`Mover ${l.companies.name} para`} className="mt-2 h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STAGES.map((s) => (
                              <SelectItem key={s.id} value={s.id}>
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
      {stage.dialog}
    </>
  );
}

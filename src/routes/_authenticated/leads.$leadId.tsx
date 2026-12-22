import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Ban, ExternalLink, MessageSquarePlus, Sparkles, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { MessageCard } from "@/components/app/MessageCard";
import { useStageChange } from "@/components/app/StageChange";
import { EmptyState, LoadingRows, PotentialBadge, QueryError, ScoreBadge } from "@/components/app/ui-bits";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useLists, useProducts, useUserId } from "@/hooks/use-team";
import { supabase } from "@/integrations/supabase/client";
import { STAGES, formatDate } from "@/lib/domain";
import { type LeadWithCompany, type Message, addHistory, addOptOut } from "@/lib/lead-actions";
import { generateMessage, qualifyLead } from "@/lib/prospecting.functions";

export const Route = createFileRoute("/_authenticated/leads/$leadId")({
  head: () => ({ meta: [{ title: "Ficha do lead — PlacaSmartNF Sales IA" }] }),
  component: LeadDetail,
});

const KIND_LABEL: Record<string, string> = {
  nota: "Observação",
  contato: "Contato",
  resposta: "Resposta do cliente",
  etapa: "Etapa",
  sistema: "Sistema",
};
const ANY = "__any";
const NONE = "__none";

function LeadDetail() {
  const { leadId } = Route.useParams();
  const userId = useUserId();
  const queryClient = useQueryClient();
  const products = useProducts();
  const lists = useLists();
  const stage = useStageChange();
  const qualify = useServerFn(qualifyLead);
  const generate = useServerFn(generateMessage);

  const lead = useQuery({
    queryKey: ["lead", leadId],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*, companies!inner(*)").eq("id", leadId).maybeSingle();
      if (error) throw new Error(error.message);
      return data as LeadWithCompany | null;
    },
  });
  const messages = useQuery({
    queryKey: ["messages", "lead", leadId],
    queryFn: async () => {
      const { data, error } = await supabase.from("messages").select("*").eq("lead_id", leadId).neq("status", "descartada").order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data as Message[];
    },
  });
  const history = useQuery({
    queryKey: ["history", leadId],
    queryFn: async () => {
      const { data, error } = await supabase.from("conversations").select("*").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(100);
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const followups = useQuery({
    queryKey: ["followups", leadId],
    queryFn: async () => {
      const { data, error } = await supabase.from("followups").select("*").eq("lead_id", leadId).order("due_at");
      if (error) throw new Error(error.message);
      return data;
    },
  });

  const [form, setForm] = useState({ contact_name: "", product_interest: "", value: "", next_activity: "", next_activity_at: "", notes: "" });
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [product, setProduct] = useState(ANY);
  const [entry, setEntry] = useState("");
  const [entryKind, setEntryKind] = useState<"nota" | "resposta">("nota");
  const [due, setDue] = useState("");
  const [dueNote, setDueNote] = useState("");

  useEffect(() => {
    const l = lead.data;
    if (l && loadedFor !== l.id) {
      setForm({
        contact_name: l.contact_name ?? "",
        product_interest: l.product_interest ?? "",
        value: l.potential_value_cents > 0 ? (l.potential_value_cents / 100).toFixed(2).replace(".", ",") : "",
        next_activity: l.next_activity ?? "",
        next_activity_at: l.next_activity_at ? l.next_activity_at.slice(0, 10) : "",
        notes: l.notes,
      });
      setLoadedFor(l.id);
    }
  }, [lead.data, loadedFor]);

  const refresh = () =>
    Promise.all(
      ["lead", "leads", "messages", "history", "followups", "dashboard", "opt-out"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
  const onError = (e: unknown) => toast.error(e instanceof Error ? e.message : "Não foi possível concluir a ação.");

  const patch = useMutation({
    mutationFn: async (values: Partial<LeadWithCompany>) => {
      const { companies: _c, ...rest } = values;
      const { error } = await supabase.from("leads").update(rest).eq("id", leadId);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError,
  });

  const analyze = useMutation({
    mutationFn: () => qualify({ data: { leadId } }),
    onSuccess: async (r) => {
      if (r.ok) toast.success("Análise concluída.");
      else toast.error(r.error ?? "A análise falhou.");
      await refresh();
    },
    onError,
  });
  const createMessage = useMutation({
    mutationFn: () => generate({ data: { leadId, productSlug: product === ANY ? null : product } }),
    onSuccess: async (r) => {
      if (r.ok) toast.success("Mensagem gerada. Revise e aprove antes do contato.");
      else toast.error(r.error ?? "Não foi possível gerar a mensagem.");
      await refresh();
    },
    onError,
  });
  const run = useMutation({ mutationFn: async (action: () => Promise<void>) => action(), onSuccess: refresh, onError });

  if (lead.isError) return <QueryError error={lead.error} />;
  if (lead.isPending) return <LoadingRows />;
  if (!lead.data) {
    return (
      <EmptyState title="Lead não encontrado">
        <Link to="/leads" className="text-primary underline">
          Voltar para os leads
        </Link>
      </EmptyState>
    );
  }

  const l = lead.data;
  const c = l.companies;
  const valueCents = Math.round(Number(form.value.replace(/\./g, "").replace(",", ".")) * 100);
  const productName = (slug: string) => products.data?.find((p) => p.slug === slug)?.name ?? slug;

  return (
    <>
      <Link to="/leads" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Leads
      </Link>

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-2xl font-semibold">{c.name}</h1>
            <Button
              variant="ghost"
              size="icon"
              aria-label={l.favorite ? "Remover dos favoritos" : "Favoritar"}
              aria-pressed={l.favorite}
              onClick={() => patch.mutate({ favorite: !l.favorite })}
            >
              <Star className={l.favorite ? "fill-warning text-warning" : "text-muted-foreground"} />
            </Button>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {c.segment} · {c.city ?? "cidade não informada"}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="stage">Etapa da venda</Label>
            <Select value={l.stage} onValueChange={(v) => stage.request(l, v)}>
              <SelectTrigger id="stage" className="w-56">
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
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" disabled={!c.phone}>
                <Ban /> Pediu para não ser contatado
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Incluir na lista de bloqueio?</AlertDialogTitle>
                <AlertDialogDescription>
                  O telefone de {c.name} entra na lista de bloqueio, as mensagens pendentes são descartadas e o lead vai
                  para "Venda perdida". Nenhum novo contato será liberado para este número.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() =>
                    run.mutate(async () => {
                      await addOptOut({ phone: c.phone ?? "", companyName: c.name, requestType: "oposicao", reason: "Pedido registrado na ficha do lead", userId: userId ?? "", lead: l });
                      toast.success("Número incluído na lista de bloqueio.");
                    })
                  }
                >
                  Confirmar bloqueio
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Dados da empresa</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Endereço</dt>
              <dd>{c.address ?? "—"}</dd>
              <dt className="text-muted-foreground">Telefone</dt>
              <dd>{c.phone ?? "Não disponível"}</dd>
              <dt className="text-muted-foreground">Avaliação</dt>
              <dd>{c.rating != null ? `${c.rating} (${c.reviews_count ?? 0} avaliações)` : "Sem avaliações públicas"}</dd>
              <dt className="text-muted-foreground">Links</dt>
              <dd className="flex flex-wrap gap-3">
                {[
                  ["Google Maps", c.maps_url],
                  ["Site", c.website],
                  ["Instagram", c.instagram],
                ].map(([label, href]) =>
                  href ? (
                    <a key={label} href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                      {label} <ExternalLink className="size-3" />
                    </a>
                  ) : null,
                )}
              </dd>
              <dt className="text-muted-foreground">Fonte</dt>
              <dd>{c.source}</dd>
              <dt className="text-muted-foreground">Finalidade</dt>
              <dd>{c.purpose}</dd>
              <dt className="text-muted-foreground">Base legal</dt>
              <dd>{c.legal_basis}</dd>
              <dt className="text-muted-foreground">Coleta</dt>
              <dd>
                {formatDate(c.collected_at)} · atualizado em {formatDate(c.updated_at)}
              </dd>
            </dl>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
            <CardTitle className="text-base">Análise do lead</CardTitle>
            <Button size="sm" disabled={analyze.isPending} onClick={() => analyze.mutate()}>
              <Sparkles /> {analyze.isPending ? "Analisando…" : l.analyzed_at ? "Refazer análise" : "Analisar lead"}
            </Button>
          </CardHeader>
          <CardContent>
            {l.analyzed_at ? (
              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <ScoreBadge score={l.score} />
                  <span className="text-muted-foreground">Potencial de compra:</span>
                  <PotentialBadge potential={l.potential} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {l.recommended_products.map((slug) => (
                    <Badge key={slug} variant="secondary">
                      {productName(slug)}
                    </Badge>
                  ))}
                </div>
                <div>
                  <p className="font-medium">Justificativa</p>
                  <p className="text-muted-foreground">{l.justification}</p>
                </div>
                <div>
                  <p className="font-medium">Melhor argumento comercial</p>
                  <p className="text-muted-foreground">{l.sales_argument}</p>
                </div>
                <div>
                  <p className="font-medium">Próxima ação recomendada</p>
                  <p className="text-muted-foreground">{l.next_action}</p>
                </div>
                <p className="text-xs text-muted-foreground">
                  Análise de {formatDate(l.analyzed_at, true)}, feita apenas com os dados públicos acima. São hipóteses, não
                  fatos sobre a empresa.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Este lead ainda não foi analisado. A análise dá uma pontuação de 0 a 100 e recomenda os produtos mais adequados.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Negociação</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                patch.mutate(
                  {
                    contact_name: form.contact_name.trim() || null,
                    product_interest: form.product_interest.trim() || null,
                    potential_value_cents: Number.isFinite(valueCents) && valueCents > 0 ? valueCents : 0,
                    next_activity: form.next_activity.trim() || null,
                    next_activity_at: form.next_activity_at ? `${form.next_activity_at}T12:00:00-03:00` : null,
                    notes: form.notes,
                  },
                  { onSuccess: () => toast.success("Dados salvos.") },
                );
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="contact">Contato comercial</Label>
                <Input id="contact" value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="interest">Produto de interesse</Label>
                <Input id="interest" value={form.product_interest} onChange={(e) => setForm({ ...form, product_interest: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="value">Valor potencial (R$)</Label>
                <Input id="value" inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="list">Lista de prospecção</Label>
                <Select value={l.list_id ?? NONE} onValueChange={(v) => patch.mutate({ list_id: v === NONE ? null : v })}>
                  <SelectTrigger id="list">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Nenhuma</SelectItem>
                    {(lists.data ?? []).map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="next">Próxima atividade</Label>
                <Input id="next" value={form.next_activity} onChange={(e) => setForm({ ...form, next_activity: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="next-at">Data da próxima atividade</Label>
                <Input id="next-at" type="date" value={form.next_activity_at} onChange={(e) => setForm({ ...form, next_activity_at: e.target.value })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="notes">Observações</Label>
                <Textarea id="notes" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              <div className="flex items-center justify-between gap-3 sm:col-span-2">
                <p className="text-xs text-muted-foreground">Último contato: {formatDate(l.last_contact_at, true)}</p>
                <Button type="submit" disabled={patch.isPending}>
                  Salvar
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Lembretes de acompanhamento</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="mb-4 grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                run.mutate(async () => {
                  const { error } = await supabase.from("followups").insert({ lead_id: leadId, due_at: new Date(due).toISOString(), note: dueNote.trim(), created_by: userId });
                  if (error) throw new Error(error.message);
                  setDue("");
                  setDueNote("");
                });
              }}
            >
              <Input aria-label="Data e hora do lembrete" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
              <Input aria-label="Descrição do lembrete" placeholder="Ex.: Ligar para confirmar interesse" value={dueNote} onChange={(e) => setDueNote(e.target.value)} />
              <Button type="submit" variant="outline" disabled={!due || run.isPending}>
                Adicionar
              </Button>
            </form>
            {followups.isError ? (
              <QueryError error={followups.error} />
            ) : followups.isPending ? (
              <LoadingRows rows={2} />
            ) : followups.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum lembrete para este lead.</p>
            ) : (
              <ul className="space-y-2">
                {followups.data.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
                    <Checkbox
                      aria-label="Marcar como feito"
                      checked={f.done}
                      onCheckedChange={(v) =>
                        run.mutate(async () => {
                          const { error } = await supabase.from("followups").update({ done: v === true }).eq("id", f.id);
                          if (error) throw new Error(error.message);
                        })
                      }
                    />
                    <span className={f.done ? "text-muted-foreground line-through" : ""}>
                      {formatDate(f.due_at, true)} {f.note ? `· ${f.note}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6 shadow-card">
        <CardHeader>
          <CardTitle className="text-base">Mensagens de WhatsApp</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="msg-product">Produto em destaque</Label>
              <Select value={product} onValueChange={setProduct}>
                <SelectTrigger id="msg-product" className="w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Recomendados na análise</SelectItem>
                  {(products.data ?? []).filter((p) => p.active).map((p) => (
                    <SelectItem key={p.slug} value={p.slug}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button disabled={createMessage.isPending} onClick={() => createMessage.mutate()}>
              <MessageSquarePlus /> {createMessage.isPending ? "Gerando…" : "Gerar mensagem"}
            </Button>
          </div>
          {messages.isError ? (
            <QueryError error={messages.error} />
          ) : messages.isPending ? (
            <LoadingRows rows={2} />
          ) : messages.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma mensagem preparada para este lead.</p>
          ) : (
            <div className="space-y-3">
              {messages.data.map((m) => (
                <MessageCard key={`${m.id}-${m.body.length}-${m.status}`} message={m} lead={l} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6 shadow-card">
        <CardHeader>
          <CardTitle className="text-base">Histórico</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="mb-4 grid gap-2 sm:grid-cols-[12rem_minmax(0,1fr)_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              run.mutate(async () => {
                await addHistory(leadId, userId ?? "", entryKind, entry.trim());
                setEntry("");
              });
            }}
          >
            <Select value={entryKind} onValueChange={(v) => setEntryKind(v === "resposta" ? "resposta" : "nota")}>
              <SelectTrigger aria-label="Tipo de registro">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nota">Observação</SelectItem>
                <SelectItem value="resposta">Resposta do cliente</SelectItem>
              </SelectContent>
            </Select>
            <Input aria-label="Texto do registro" value={entry} onChange={(e) => setEntry(e.target.value)} placeholder="Escreva o que aconteceu" />
            <Button type="submit" variant="outline" disabled={entry.trim().length < 2 || run.isPending || !userId}>
              Registrar
            </Button>
          </form>
          {history.isError ? (
            <QueryError error={history.error} />
          ) : history.isPending ? (
            <LoadingRows rows={3} />
          ) : history.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nada registrado ainda.</p>
          ) : (
            <ol className="space-y-3">
              {history.data.map((h) => (
                <li key={h.id} className="border-l-2 border-primary/30 pl-3 text-sm">
                  <p className="text-xs text-muted-foreground">
                    {KIND_LABEL[h.kind] ?? h.kind} · {formatDate(h.created_at, true)}
                  </p>
                  <p className="whitespace-pre-wrap">{h.content}</p>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      {stage.dialog}
    </>
  );
}

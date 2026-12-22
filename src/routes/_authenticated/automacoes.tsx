import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PauseCircle, PlayCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { LoadingRows, PageHeader, QueryError } from "@/components/app/ui-bits";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useIsAdmin, useProducts, useSettings, useUserId } from "@/hooks/use-team";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { SEGMENTS, formatDate } from "@/lib/domain";

export const Route = createFileRoute("/_authenticated/automacoes")({
  head: () => ({ meta: [{ title: "Automações — PlacaSmartNF Sales IA" }] }),
  component: Automations,
});

const ACTION_LABEL: Record<string, string> = {
  busca_empresas: "Busca de empresas",
  qualificacao_ia: "Análise de lead pela IA",
  analise_lead: "Análise de lead",
  mensagem_gerada: "Mensagem gerada",
  mensagem_aprovada: "Mensagem aprovada",
  contato_registrado: "Contato registrado",
  mudanca_etapa: "Mudança de etapa",
  bloqueio_adicionado: "Número incluído na lista de bloqueio",
  automacoes_pausadas: "Automações pausadas",
  automacoes_retomadas: "Automações retomadas",
  configuracoes_alteradas: "Configurações alteradas",
};

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function Automations() {
  const settings = useSettings();
  const products = useProducts();
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const userId = useUserId();
  const [form, setForm] = useState<Tables<"settings"> | null>(null);

  useEffect(() => {
    if (settings.data && form === null) setForm(settings.data);
  }, [settings.data, form]);

  const usage = useQuery({
    queryKey: ["usage"],
    queryFn: async () => {
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const { data, error } = await supabase.from("api_usage").select("count").eq("day", today).eq("service", "osm_search").maybeSingle();
      if (error) throw new Error(error.message);
      return data?.count ?? 0;
    },
  });
  const logs = useQuery({
    queryKey: ["audit"],
    queryFn: async () => {
      const [{ data, error }, profiles] = await Promise.all([
        supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(40),
        supabase.from("profiles").select("user_id, display_name, email"),
      ]);
      if (error) throw new Error(error.message);
      const names = new Map((profiles.data ?? []).map((p) => [p.user_id, p.display_name ?? p.email ?? "—"]));
      return data.map((row) => ({ ...row, who: row.user_id ? (names.get(row.user_id) ?? "—") : "—" }));
    },
  });

  const save = useMutation({
    mutationFn: async (input: { patch: TablesUpdate<"settings">; action: string }) => {
      const { id: _id, updated_at: _u, ...rest } = input.patch;
      const { error } = await supabase.from("settings").update(rest).eq("id", true);
      if (error) throw new Error(error.message);
      if (userId) {
        await supabase.from("audit_logs").insert({ user_id: userId, action: input.action, entity: "settings", entity_id: "geral" });
      }
    },
    onSuccess: async () => {
      toast.success("Configurações salvas.");
      await Promise.all(["settings", "audit", "dashboard"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível salvar."),
  });

  if (settings.isError) return <QueryError error={settings.error} />;
  if (settings.isPending || !form) return <LoadingRows />;

  const paused = settings.data.automations_paused;
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm({ ...form, [key]: value });

  return (
    <>
      <PageHeader
        title="Automações"
        description="Regras e limites da busca de empresas, da análise e dos contatos."
        actions={
          isAdmin ? (
            <Button
              variant={paused ? "default" : "destructive"}
              disabled={save.isPending}
              onClick={() =>
                save.mutate({
                  patch: { automations_paused: !paused },
                  action: paused ? "automacoes_retomadas" : "automacoes_pausadas",
                })
              }
            >
              {paused ? <PlayCircle /> : <PauseCircle />} {paused ? "Retomar automações" : "Pausar tudo agora"}
            </Button>
          ) : null
        }
      />

      {paused ? (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>
            Automações pausadas: a busca de empresas, a análise de leads e a geração de mensagens estão bloqueadas.
          </AlertDescription>
        </Alert>
      ) : null}
      {!isAdmin ? (
        <Alert className="mb-4">
          <AlertDescription>Somente administradores podem alterar estas configurações.</AlertDescription>
        </Alert>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ patch: { ...form, automations_paused: paused }, action: "configuracoes_alteradas" });
        }}
      >
        <fieldset disabled={!isAdmin} className="grid gap-6 lg:grid-cols-2">
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-base">Pesquisa de empresas</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="a-city">Cidade padrão</Label>
                <Input id="a-city" value={form.default_city} onChange={(e) => set("default_city", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="a-state">Estado</Label>
                <Input id="a-state" value={form.default_state} onChange={(e) => set("default_state", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="a-radius">Raio padrão (km)</Label>
                <Input id="a-radius" type="number" min={1} max={50} value={form.default_radius_km} onChange={(e) => set("default_radius_km", Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="a-limit">Limite diário de buscas</Label>
                <Input id="a-limit" type="number" min={0} max={500} value={form.daily_search_limit} onChange={(e) => set("daily_search_limit", Number(e.target.value))} />
                <p className="text-xs text-muted-foreground">
                  Usadas hoje: {usage.data ?? "…"} de {settings.data.daily_search_limit}. A busca é gratuita; o limite evita sobrecarregar o serviço.
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="mb-2 text-sm font-medium">Segmentos de interesse</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {SEGMENTS.map((s) => (
                    <label key={s} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={form.default_segments.includes(s)} onCheckedChange={() => set("default_segments", toggle(form.default_segments, s))} />
                      {s}
                    </label>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-base">Qualificação e contato</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="a-score">Pontuação mínima para qualificar</Label>
                <Input id="a-score" type="number" min={0} max={100} value={form.min_score} onChange={(e) => set("min_score", Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="a-days">Dias mínimos entre contatos</Label>
                <Input id="a-days" type="number" min={1} max={90} value={form.min_days_between_contacts} onChange={(e) => set("min_days_between_contacts", Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="a-start">Início do atendimento</Label>
                <Input id="a-start" type="time" value={form.hours_start} onChange={(e) => set("hours_start", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="a-end">Fim do atendimento</Label>
                <Input id="a-end" type="time" value={form.hours_end} onChange={(e) => set("hours_end", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="a-sender">Empresa remetente</Label>
                <Input id="a-sender" value={form.sender_name} onChange={(e) => set("sender_name", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="a-person">Responsável pelo atendimento</Label>
                <Input id="a-person" value={form.sender_person} onChange={(e) => set("sender_person", e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <Checkbox checked={form.use_ai} onCheckedChange={(v) => set("use_ai", v === true)} />
                  Usar inteligência artificial (consome créditos)
                </label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Desligada, a análise dos leads e as mensagens usam regras e modelos fixos, sem custo, e o consultor
                  da tela Prospecção IA fica indisponível.
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="mb-2 text-sm font-medium">Produtos prioritários</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {(products.data ?? []).map((p) => (
                    <label key={p.slug} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={form.priority_products.includes(p.slug)} onCheckedChange={() => set("priority_products", toggle(form.priority_products, p.slug))} />
                      {p.name}
                    </label>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </fieldset>
        {isAdmin ? (
          <Button type="submit" className="mt-4" disabled={save.isPending}>
            Salvar configurações
          </Button>
        ) : null}
      </form>

      <h2 className="mb-3 mt-8 text-lg font-semibold">Registro de atividades</h2>
      {logs.isError ? (
        <QueryError error={logs.error} />
      ) : logs.isPending ? (
        <LoadingRows rows={3} />
      ) : logs.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma atividade registrada ainda.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quando</TableHead>
                <TableHead>Atividade</TableHead>
                <TableHead>Quem</TableHead>
                <TableHead>Detalhes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.data.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(row.created_at, true)}</TableCell>
                  <TableCell>{ACTION_LABEL[row.action] ?? row.action}</TableCell>
                  <TableCell>{row.who}</TableCell>
                  <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                    {row.details && typeof row.details === "object" && !Array.isArray(row.details)
                      ? Object.entries(row.details)
                          .map(([k, v]) => `${k}: ${String(v)}`)
                          .join(" · ")
                      : ""}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}

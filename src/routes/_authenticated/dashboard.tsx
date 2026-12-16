import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Bell } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { EmptyState, LoadingRows, PageHeader, QueryError } from "@/components/app/ui-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL, formatDate } from "@/lib/domain";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — PlacaSmartNF Sales IA" }] }),
  component: Dashboard,
});

const PERIODS = {
  day: { label: "Diário", points: 14 },
  week: { label: "Semanal", points: 12 },
  month: { label: "Mensal", points: 12 },
} as const;
type Period = keyof typeof PERIODS;

function num(stats: unknown, key: string): number {
  if (typeof stats !== "object" || stats === null) return 0;
  const v = (stats as Record<string, unknown>)[key];
  return typeof v === "number" ? v : 0;
}

function Dashboard() {
  const [period, setPeriod] = useState<Period>("day");

  const stats = useQuery({
    queryKey: ["dashboard", "stats"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dashboard_stats");
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const series = useQuery({
    queryKey: ["dashboard", "series", period],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dashboard_series", {
        _bucket: period,
        _points: PERIODS[period].points,
      });
      if (error) throw new Error(error.message);
      return data.map((row) => ({
        label: new Date(`${row.bucket}T12:00:00`).toLocaleDateString(
          "pt-BR",
          period === "month" ? { month: "short", year: "2-digit" } : { day: "2-digit", month: "2-digit" },
        ),
        Empresas: row.companies,
        Contatos: row.contacts,
        Vendas: row.sales,
        Faturamento: row.revenue_cents / 100,
      }));
    },
  });
  const followups = useQuery({
    queryKey: ["dashboard", "followups"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("followups")
        .select("id, due_at, note, lead_id, leads(companies(name))")
        .eq("done", false)
        .order("due_at")
        .limit(8);
      if (error) throw new Error(error.message);
      return data;
    },
  });

  const s = stats.data;
  const contacted = num(s, "contacted_leads");
  const conversion = contacted > 0 ? (num(s, "won_leads") / contacted) * 100 : 0;
  const cards = [
    { label: "Empresas encontradas", value: num(s, "companies").toLocaleString("pt-BR") },
    { label: "Leads cadastrados", value: num(s, "leads").toLocaleString("pt-BR") },
    { label: "Leads qualificados", value: num(s, "qualified").toLocaleString("pt-BR") },
    { label: "Contatos realizados", value: num(s, "contacts").toLocaleString("pt-BR") },
    { label: "Respostas recebidas", value: num(s, "responses").toLocaleString("pt-BR") },
    { label: "Propostas enviadas", value: num(s, "proposals").toLocaleString("pt-BR") },
    { label: "Vendas realizadas", value: num(s, "sales").toLocaleString("pt-BR") },
    { label: "Faturamento total", value: formatBRL(num(s, "revenue_cents")) },
    { label: "Taxa de conversão", value: `${conversion.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` },
    { label: "Valor potencial em aberto", value: formatBRL(num(s, "potential_cents")) },
  ];
  const stale = num(s, "stale");
  const now = Date.now();

  return (
    <>
      <PageHeader title="Dashboard" description="Visão geral da prospecção e das vendas." />

      {stats.isError ? <QueryError error={stats.error} /> : null}

      {stale > 0 ? (
        <Link
          to="/crm"
          className="mb-6 flex items-center gap-3 rounded-xl border border-warning bg-warning/15 px-4 py-3 text-sm font-medium text-warning-foreground"
        >
          <AlertTriangle className="size-5 shrink-0" />
          {stale} oportunidade(s) sem acompanhamento há mais de 7 dias. Abrir o CRM
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((c) => (
          <Card key={c.label} className="shadow-card">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">{c.label}</p>
              <p className="mt-2 truncate font-display text-xl font-bold tabular-nums text-foreground">
                {stats.isPending ? "…" : c.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card className="shadow-card">
          <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
            <CardTitle className="text-base">Desempenho</CardTitle>
            <Tabs value={period} onValueChange={(v) => v in PERIODS && setPeriod(v as Period)}>
              <TabsList>
                {(Object.keys(PERIODS) as Period[]).map((p) => (
                  <TabsTrigger key={p} value={p}>
                    {PERIODS[p].label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            {series.isError ? (
              <QueryError error={series.error} />
            ) : series.isPending ? (
              <LoadingRows rows={4} />
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={series.data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="label" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} fontSize={12} tickLine={false} axisLine={false} width={32} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Empresas" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Contatos" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Vendas" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="size-4" /> Próximos acompanhamentos
            </CardTitle>
          </CardHeader>
          <CardContent>
            {followups.isError ? (
              <QueryError error={followups.error} />
            ) : followups.isPending ? (
              <LoadingRows rows={3} />
            ) : followups.data.length === 0 ? (
              <EmptyState title="Nenhum lembrete pendente">Crie lembretes na ficha de cada lead.</EmptyState>
            ) : (
              <ul className="space-y-2">
                {followups.data.map((f) => (
                  <li key={f.id}>
                    <Link
                      to="/leads/$leadId"
                      params={{ leadId: f.lead_id }}
                      className="block rounded-lg border px-3 py-2 hover:bg-muted"
                    >
                      <p className="truncate text-sm font-medium">{f.leads?.companies?.name ?? "Lead"}</p>
                      <p
                        className={
                          new Date(f.due_at).getTime() < now
                            ? "text-xs font-medium text-destructive"
                            : "text-xs text-muted-foreground"
                        }
                      >
                        {formatDate(f.due_at, true)} {f.note ? `· ${f.note}` : ""}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

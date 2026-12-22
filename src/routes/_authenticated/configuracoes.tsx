import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { toast } from "sonner";

import { LoadingRows, PageHeader, QueryError } from "@/components/app/ui-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useIsAdmin, useSettings, useUserId } from "@/hooks/use-team";
import { supabase } from "@/integrations/supabase/client";
import { integrationStatus } from "@/lib/prospecting.functions";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — PlacaSmartNF Sales IA" }] }),
  component: SettingsPage,
});

const ROLE_OPTIONS = [
  { value: "none", label: "Sem acesso" },
  { value: "vendedor", label: "Vendedor" },
  { value: "admin", label: "Administrador" },
] as const;

function SettingsPage() {
  const isAdmin = useIsAdmin();
  const userId = useUserId();
  const queryClient = useQueryClient();
  const getStatus = useServerFn(integrationStatus);
  const settings = useSettings();
  const aiOn = settings.data?.use_ai ?? false;

  const status = useQuery({ queryKey: ["integrations"], queryFn: () => getStatus() });
  const team = useQuery({
    queryKey: ["team"],
    queryFn: async () => {
      const [profiles, roles] = await Promise.all([
        supabase.from("profiles").select("user_id, display_name, email").order("created_at"),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      if (profiles.error) throw new Error(profiles.error.message);
      if (roles.error) throw new Error(roles.error.message);
      return profiles.data.map((p) => {
        const mine = roles.data.filter((r) => r.user_id === p.user_id).map((r) => r.role);
        return { ...p, role: mine.includes("admin") ? "admin" : mine.includes("vendedor") ? "vendedor" : "none" };
      });
    },
  });

  const setRole = useMutation({
    mutationFn: async (input: { userId: string; role: string }) => {
      const removed = await supabase.from("user_roles").delete().eq("user_id", input.userId);
      if (removed.error) throw new Error(removed.error.message);
      if (input.role === "admin" || input.role === "vendedor") {
        const { error } = await supabase.from("user_roles").insert({ user_id: input.userId, role: input.role });
        if (error) throw new Error(error.message);
      }
    },
    onSuccess: async () => {
      toast.success("Acesso atualizado.");
      await queryClient.invalidateQueries({ queryKey: ["team"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível alterar o acesso."),
  });

  const integrations = [
    { name: "OpenStreetMap", ok: true, state: "ativo", detail: "Busca gratuita de empresas por cidade, raio e segmento." },
    {
      name: "Inteligência artificial",
      ok: aiOn && status.data?.ai,
      state: aiOn ? (status.data?.ai ? "ativa" : "não configurada") : "desligada",
      detail: aiOn
        ? "Análise de leads, mensagens e consultor comercial. Consome créditos."
        : "A análise de leads e as mensagens usam regras fixas, sem custo. Pode ser ligada em Automações.",
    },
    {
      name: "WhatsApp Business (envio automático)",
      ok: status.data?.whatsappCloud,
      state: status.data?.whatsappCloud ? "ativo" : "não configurado",
      detail: "Não configurado. As mensagens são enviadas uma a uma pelo WhatsApp de quem atende, depois da aprovação.",
    },
    { name: "Envio de e-mails", ok: false, state: "não configurado", detail: "Não configurado." },
  ];

  return (
    <>
      <PageHeader title="Configurações" description="Integrações, equipe e tratamento de dados." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Integrações</CardTitle>
          </CardHeader>
          <CardContent>
            {status.isError ? (
              <QueryError error={status.error} />
            ) : status.isPending ? (
              <LoadingRows rows={3} />
            ) : (
              <ul className="space-y-3">
                {integrations.map((i) => (
                  <li key={i.name} className="flex gap-3 text-sm">
                    {i.ok ? <CheckCircle2 className="size-5 shrink-0 text-success" /> : <CircleAlert className="size-5 shrink-0 text-muted-foreground" />}
                    <div>
                      <p className="font-medium">
                        {i.name} — {i.state}
                      </p>
                      <p className="text-muted-foreground">{i.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Equipe</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm text-muted-foreground">
              Novas pessoas entram somente por convite. Depois do primeiro acesso, o nome aparece aqui para um
              administrador liberar como Vendedor ou Administrador.
            </p>
            {team.isError ? (
              <QueryError error={team.error} />
            ) : team.isPending ? (
              <LoadingRows rows={2} />
            ) : (
              <ul className="divide-y rounded-lg border">
                {team.data.map((m) => (
                  <li key={m.user_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{m.display_name ?? m.email ?? "Sem nome"}</p>
                      <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                    </div>
                    {isAdmin && m.user_id !== userId ? (
                      <Select value={m.role} onValueChange={(role) => setRole.mutate({ userId: m.user_id, role })}>
                        <SelectTrigger aria-label={`Acesso de ${m.display_name ?? m.email ?? "usuário"}`} className="w-40">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ROLE_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className="text-muted-foreground">{ROLE_OPTIONS.find((o) => o.value === m.role)?.label}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-card lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Dados e LGPD</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              <li>As empresas vêm apenas de dados públicos comerciais do OpenStreetMap (as mais antigas vieram do Google). Não há raspagem de sites nem coleta de dados privados.</li>
              <li>Cada empresa guarda a fonte, a finalidade, a base legal e a data de coleta e de atualização.</li>
              <li>Pedidos para não receber contatos ou para exclusão ficam na lista de bloqueio, na tela WhatsApp, e travam novos contatos.</li>
              <li>Buscas, análises, aprovações e contatos ficam no registro de atividades, em Automações.</li>
              <li>O Instagram só aparece quando consta nos dados públicos da empresa.</li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

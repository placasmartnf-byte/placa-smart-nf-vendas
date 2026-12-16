import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { MessageCard } from "@/components/app/MessageCard";
import { EmptyState, LoadingRows, PageHeader, QueryError } from "@/components/app/ui-bits";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIsAdmin, useOptOutPhones, useSettings, useUserId } from "@/hooks/use-team";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/domain";
import { type LeadWithCompany, type Message, addOptOut } from "@/lib/lead-actions";

export const Route = createFileRoute("/_authenticated/whatsapp")({
  head: () => ({ meta: [{ title: "WhatsApp — PlacaSmartNF Sales IA" }] }),
  component: WhatsAppPage,
});

type Row = Message & { leads: LeadWithCompany };
const TABS = [
  { id: "aguardando_aprovacao", label: "Aguardando aprovação" },
  { id: "aprovada", label: "Aprovadas" },
  { id: "enviada", label: "Contatos registrados" },
] as const;

function WhatsAppPage() {
  const userId = useUserId();
  const isAdmin = useIsAdmin();
  const settings = useSettings();
  const optOut = useOptOutPhones();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<string>("aguardando_aprovacao");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [type, setType] = useState<"oposicao" | "exclusao">("oposicao");

  const messages = useQuery({
    queryKey: ["messages", "queue", tab],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("*, leads!inner(*, companies!inner(*))")
        .eq("status", tab)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw new Error(error.message);
      return data as Row[];
    },
  });

  const block = useMutation({
    mutationFn: () => addOptOut({ phone, companyName: company.trim() || null, requestType: type, reason: "Incluído manualmente", userId: userId ?? "" }),
    onSuccess: async () => {
      toast.success("Número incluído na lista de bloqueio.");
      setPhone("");
      setCompany("");
      await queryClient.invalidateQueries({ queryKey: ["opt-out"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível incluir."),
  });
  const unblock = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("opt_out_list").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["opt-out"] }),
    onError: () => toast.error("Não foi possível remover."),
  });

  return (
    <>
      <PageHeader title="WhatsApp" description="Aprovação de mensagens, contatos e lista de bloqueio." />

      <Alert className="mb-6">
        <AlertTitle>Como o contato acontece</AlertTitle>
        <AlertDescription>
          Cada mensagem é aprovada e enviada uma a uma: o botão abre a conversa no seu WhatsApp com o texto pronto e você
          confirma o envio. Não há disparo em massa. O sistema bloqueia números da lista de bloqueio e novos contatos antes
          de {settings.data?.min_days_between_contacts ?? 7} dias. Horário de atendimento configurado:{" "}
          {settings.data ? `${settings.data.hours_start} às ${settings.data.hours_end}` : "…"}.
        </AlertDescription>
      </Alert>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={tab} className="mt-4">
          {messages.isError ? (
            <QueryError error={messages.error} />
          ) : messages.isPending ? (
            <LoadingRows rows={3} />
          ) : messages.data.length === 0 ? (
            <EmptyState title="Nenhuma mensagem aqui">
              Gere mensagens na ficha de cada lead, em{" "}
              <Link to="/leads" className="text-primary underline">
                Leads
              </Link>
              .
            </EmptyState>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {messages.data.map((m) => (
                <div key={`${m.id}-${m.body.length}-${m.status}`}>
                  <Link to="/leads/$leadId" params={{ leadId: m.lead_id }} className="mb-1.5 block text-sm font-semibold text-primary hover:underline">
                    {m.leads.companies.name} · {m.leads.companies.phone ?? "sem telefone"}
                  </Link>
                  <MessageCard message={m} lead={m.leads} />
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Card className="mt-8 shadow-card">
        <CardHeader>
          <CardTitle className="text-base">Lista de bloqueio</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-muted-foreground">
            Empresas que pediram para não receber contatos ou para ter os dados excluídos. Números desta lista nunca são
            liberados para contato.
          </p>
          <form
            className="mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_14rem_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              block.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="oo-phone">Telefone com DDD</Label>
              <Input id="oo-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(22) 99999-9999" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="oo-company">Empresa (opcional)</Label>
              <Input id="oo-company" value={company} onChange={(e) => setCompany(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="oo-type">Pedido</Label>
              <Select value={type} onValueChange={(v) => setType(v === "exclusao" ? "exclusao" : "oposicao")}>
                <SelectTrigger id="oo-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="oposicao">Não receber contatos</SelectItem>
                  <SelectItem value="exclusao">Exclusão dos dados</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" disabled={phone.trim().length < 8 || block.isPending || !userId}>
              Incluir
            </Button>
          </form>
          {optOut.isError ? (
            <QueryError error={optOut.error} />
          ) : optOut.isPending ? (
            <LoadingRows rows={2} />
          ) : optOut.data.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum número bloqueado.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {optOut.data.rows.map((r) => (
                <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      +{r.phone} {r.company_name ? `· ${r.company_name}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.request_type === "exclusao" ? "Pedido de exclusão dos dados" : "Pedido para não receber contatos"} ·{" "}
                      {formatDate(r.created_at)}
                    </p>
                  </div>
                  {isAdmin ? (
                    <Button variant="ghost" size="icon" aria-label={`Remover ${r.phone} da lista`} onClick={() => unblock.mutate(r.id)}>
                      <Trash2 />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}

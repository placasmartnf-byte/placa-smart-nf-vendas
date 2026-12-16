import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useOptOutPhones, useSettings, useUserId } from "@/hooks/use-team";
import { contactBlockReason, formatDate, normalizePhoneBR, whatsappUrl } from "@/lib/domain";
import {
  type LeadWithCompany,
  type Message,
  approveMessage,
  discardMessage,
  registerContact,
  saveMessageBody,
} from "@/lib/lead-actions";

const STATUS: Record<string, string> = {
  aguardando_aprovacao: "Aguardando aprovação",
  aprovada: "Aprovada",
  enviada: "Contato registrado",
  descartada: "Descartada",
};

export function MessageCard({ message, lead }: { message: Message; lead: LeadWithCompany }) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const settings = useSettings();
  const optOut = useOptOutPhones();
  const [body, setBody] = useState(message.body);
  const dirty = body.trim() !== message.body;

  const run = useMutation({
    mutationFn: async (action: () => Promise<void>) => action(),
    onSuccess: async () => {
      await Promise.all(
        ["messages", "leads", "lead", "history", "dashboard"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível concluir a ação."),
  });

  const closed = message.status === "enviada" || message.status === "descartada";
  const blockReason =
    settings.data && optOut.data
      ? contactBlockReason({
          phone: lead.companies.phone,
          optOutPhones: optOut.data.phones,
          lastContactAt: lead.last_contact_at,
          minDaysBetweenContacts: settings.data.min_days_between_contacts,
        })
      : "Carregando regras de contato…";
  const phone = normalizePhoneBR(lead.companies.phone);
  const canOpen = message.status === "aprovada" && !dirty && !blockReason && phone !== null;

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Badge variant={message.status === "aprovada" ? "default" : "secondary"}>
          {STATUS[message.status] ?? message.status}
        </Badge>
        <span className="text-xs text-muted-foreground">Criada em {formatDate(message.created_at, true)}</span>
      </div>
      <Textarea
        aria-label="Texto da mensagem"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={7}
        disabled={closed}
      />
      {!closed && blockReason ? <p className="mt-2 text-sm text-destructive">{blockReason}</p> : null}
      {!closed ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {dirty ? (
            <Button
              size="sm"
              disabled={run.isPending || body.trim().length < 10}
              onClick={() => run.mutate(() => saveMessageBody(message, body.trim()))}
            >
              Salvar edição
            </Button>
          ) : null}
          {message.status === "aguardando_aprovacao" && !dirty ? (
            <Button
              size="sm"
              disabled={run.isPending || !userId}
              onClick={() => run.mutate(() => approveMessage(message, userId ?? ""))}
            >
              <Check /> Aprovar mensagem
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void navigator.clipboard.writeText(body).then(
                () => toast.success("Mensagem copiada."),
                () => toast.error("Não foi possível copiar."),
              );
            }}
          >
            <Copy /> Copiar
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!canOpen}
            onClick={() => phone && window.open(whatsappUrl(phone, message.body), "_blank", "noopener")}
          >
            <ExternalLink /> Abrir conversa no WhatsApp
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={message.status !== "aprovada" || dirty || run.isPending || !userId}
            onClick={() =>
              run.mutate(async () => {
                await registerContact(message, lead, userId ?? "");
                toast.success("Contato registrado.");
              })
            }
          >
            <Send /> Registrar contato realizado
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={run.isPending}
            onClick={() => run.mutate(() => discardMessage(message))}
          >
            <Trash2 /> Descartar
          </Button>
        </div>
      ) : null}
      {message.status === "aguardando_aprovacao" && !dirty ? (
        <p className="mt-2 text-xs text-muted-foreground">
          A conversa no WhatsApp só é liberada depois da aprovação.
        </p>
      ) : null}
    </div>
  );
}

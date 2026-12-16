import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUserId } from "@/hooks/use-team";
import { type LeadWithCompany, changeStage } from "@/lib/lead-actions";

/** Stage changes go through here so a concluded sale always asks for its value. */
export function useStageChange() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<LeadWithCompany | null>(null);
  const [value, setValue] = useState("");

  const mutation = useMutation({
    mutationFn: async (input: { lead: LeadWithCompany; stage: string; saleCents?: number }) => {
      if (!userId) throw new Error("Sessão expirada.");
      await changeStage(input.lead, input.stage, userId, input.saleCents);
    },
    onSuccess: async () => {
      setPending(null);
      await Promise.all(
        ["leads", "lead", "dashboard", "history"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível mudar a etapa."),
  });

  const request = (lead: LeadWithCompany, stage: string) => {
    if (lead.stage === stage) return;
    if (stage === "venda_concluida") {
      setValue(lead.potential_value_cents > 0 ? (lead.potential_value_cents / 100).toFixed(2).replace(".", ",") : "");
      setPending(lead);
    } else {
      mutation.mutate({ lead, stage });
    }
  };

  const cents = Math.round(Number(value.replace(/\./g, "").replace(",", ".")) * 100);
  const valid = Number.isFinite(cents) && cents > 0;

  const dialog = (
    <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar venda</DialogTitle>
          <DialogDescription>
            Informe o valor fechado com {pending?.companies.name}. Ele entra no faturamento do painel.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="sale-value">Valor da venda (R$)</Label>
          <Input id="sale-value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="100,00" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setPending(null)}>
            Cancelar
          </Button>
          <Button
            disabled={!valid || mutation.isPending}
            onClick={() => pending && mutation.mutate({ lead: pending, stage: "venda_concluida", saleCents: cents })}
          >
            Confirmar venda
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return { request, dialog, isPending: mutation.isPending };
}

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CreditCard, Pencil, RectangleVertical } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { LoadingRows, PageHeader, QueryError } from "@/components/app/ui-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useIsAdmin, useProducts } from "@/hooks/use-team";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { formatBRL } from "@/lib/domain";

export const Route = createFileRoute("/_authenticated/produtos")({
  head: () => ({ meta: [{ title: "Produtos — PlacaSmartNF Sales IA" }] }),
  component: Products,
});

type Product = Tables<"products">;

function Products() {
  const products = useProducts();
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({ name: "", price: "", description: "", benefits: "", active: true });

  const open = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      price: (p.price_cents / 100).toFixed(2).replace(".", ","),
      description: p.description,
      benefits: p.benefits.join("\n"),
      active: p.active,
    });
  };
  const cents = Math.round(Number(form.price.replace(/\./g, "").replace(",", ".")) * 100);

  const save = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      const { error } = await supabase
        .from("products")
        .update({
          name: form.name.trim(),
          price_cents: cents,
          description: form.description.trim(),
          benefits: form.benefits.split("\n").map((b) => b.trim()).filter(Boolean),
          active: form.active,
        })
        .eq("id", editing.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      toast.success("Produto atualizado.");
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível salvar."),
  });

  return (
    <>
      <PageHeader
        title="Produtos"
        description="Catálogo usado pela IA nas recomendações e mensagens. Personalização e configuração incluídas no valor."
      />
      {products.isError ? (
        <QueryError error={products.error} />
      ) : products.isPending ? (
        <LoadingRows />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {products.data.map((p) => (
            <li key={p.id} className="flex flex-col rounded-2xl border bg-card p-5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                  {p.kind === "cartao" ? <CreditCard /> : <RectangleVertical />}
                </div>
                <div className="flex items-center gap-2">
                  {!p.active ? <Badge variant="outline">Inativo</Badge> : null}
                  <Badge variant="secondary">{p.kind === "cartao" ? "Cartão inteligente" : "Plaquinha inteligente"}</Badge>
                </div>
              </div>
              <h2 className="mt-4 text-lg font-semibold">{p.name}</h2>
              <p className="font-display text-2xl font-bold text-primary">{formatBRL(p.price_cents)}</p>
              <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>
              <ul className="mt-3 flex-1 list-disc space-y-1 pl-5 text-sm">
                {p.benefits.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              {isAdmin ? (
                <Button variant="outline" size="sm" className="mt-4 self-start" onClick={() => open(p)}>
                  <Pencil /> Editar
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar produto</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="p-name">Nome</Label>
              <Input id="p-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-price">Preço (R$)</Label>
              <Input id="p-price" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-desc">Descrição</Label>
              <Textarea id="p-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-benefits">Benefícios (um por linha)</Label>
              <Textarea id="p-benefits" rows={4} value={form.benefits} onChange={(e) => setForm({ ...form, benefits: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
              Produto ativo (usado pela IA)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button disabled={save.isPending || form.name.trim().length < 2 || !Number.isFinite(cents) || cents < 0} onClick={() => save.mutate()}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

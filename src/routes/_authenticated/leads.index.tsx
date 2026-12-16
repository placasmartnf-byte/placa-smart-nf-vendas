import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Download, ListPlus, Sparkles, Star } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, LoadingRows, PageHeader, PotentialBadge, QueryError, ScoreBadge, StageBadge } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLists, useProducts, useUserId } from "@/hooks/use-team";
import { supabase } from "@/integrations/supabase/client";
import { POTENTIAL_LABEL, SEGMENTS, STAGES, formatBRL, formatDate, stageLabel, toCsv } from "@/lib/domain";
import type { LeadWithCompany } from "@/lib/lead-actions";
import { qualifyLead } from "@/lib/prospecting.functions";

interface LeadSearch {
  q?: string;
  city?: string;
  segment?: string;
  potential?: string;
  product?: string;
  stage?: string;
  list?: string;
  from?: string;
  fav?: boolean;
  page?: number;
}

const TEXT_KEYS = ["q", "city", "segment", "potential", "product", "stage", "list", "from"] as const;

export const Route = createFileRoute("/_authenticated/leads/")({
  validateSearch: (s: Record<string, unknown>): LeadSearch => {
    const out: LeadSearch = {};
    for (const key of TEXT_KEYS) {
      const v = s[key];
      if (typeof v === "string" && v.length > 0 && v.length < 80) out[key] = v;
    }
    if (s["fav"] === true || s["fav"] === "true") out.fav = true;
    const page = Number(s["page"]);
    if (Number.isInteger(page) && page > 0) out.page = page;
    return out;
  },
  head: () => ({ meta: [{ title: "Leads — PlacaSmartNF Sales IA" }] }),
  component: LeadsPage,
});

const PAGE_SIZE = 25;
const ALL = "__all";

function buildQuery(search: LeadSearch) {
  let query = supabase.from("leads").select("*, companies!inner(*)", { count: "exact" });
  if (search.q) query = query.ilike("companies.name", `%${search.q.replace(/[%_]/g, "")}%`);
  if (search.city) query = query.ilike("companies.city", `%${search.city.replace(/[%_]/g, "")}%`);
  if (search.segment) query = query.eq("companies.segment", search.segment);
  if (search.potential) query = query.eq("potential", search.potential);
  if (search.product) query = query.contains("recommended_products", [search.product]);
  if (search.stage) query = query.eq("stage", search.stage);
  if (search.list) query = query.eq("list_id", search.list);
  if (search.from) query = query.gte("created_at", `${search.from}T00:00:00-03:00`);
  if (search.fav) query = query.eq("favorite", true);
  return query.order("created_at", { ascending: false }).order("id");
}

function LeadsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const userId = useUserId();
  const products = useProducts();
  const lists = useLists();
  const qualify = useServerFn(qualifyLead);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<string | null>(null);
  const [listDialog, setListDialog] = useState(false);
  const [listChoice, setListChoice] = useState<string>("__new");
  const [newListName, setNewListName] = useState("");
  const [exporting, setExporting] = useState(false);
  const page = (search.page ?? 1) - 1;

  const leads = useQuery({
    queryKey: ["leads", "list", search],
    queryFn: async () => {
      const { data, error, count } = await buildQuery(search).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      return { rows: data as LeadWithCompany[], count: count ?? 0 };
    },
  });

  const setFilter = (patch: Partial<LeadSearch>) => {
    setSelected(new Set());
    void navigate({
      to: ".",
      search: (prev) => {
        const next: LeadSearch = { ...prev, ...patch };
        delete next.page;
        for (const key of Object.keys(next) as Array<keyof LeadSearch>) {
          if (next[key] === undefined || next[key] === "" || next[key] === false) delete next[key];
        }
        return next;
      },
    });
  };

  const refresh = () =>
    Promise.all(["leads", "dashboard", "lists"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));

  const favorite = useMutation({
    mutationFn: async (lead: LeadWithCompany) => {
      const { error } = await supabase.from("leads").update({ favorite: !lead.favorite }).eq("id", lead.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: () => toast.error("Não foi possível favoritar."),
  });

  const analyze = async () => {
    const ids = [...selected];
    let done = 0;
    for (const leadId of ids) {
      setProgress(`Analisando ${done + 1} de ${ids.length}…`);
      try {
        const result = await qualify({ data: { leadId } });
        if (!result.ok) {
          toast.error(result.error ?? "A análise falhou.");
          break;
        }
        done++;
      } catch {
        toast.error("A análise falhou. Tente novamente.");
        break;
      }
    }
    setProgress(null);
    if (done > 0) toast.success(`${done} lead(s) analisado(s) pela IA.`);
    setSelected(new Set());
    await refresh();
  };

  const addToList = useMutation({
    mutationFn: async () => {
      let listId = listChoice;
      if (listChoice === "__new") {
        const { data, error } = await supabase
          .from("prospecting_campaigns")
          .insert({ name: newListName.trim(), created_by: userId })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        listId = data.id;
      }
      const { error } = await supabase.from("leads").update({ list_id: listId }).in("id", [...selected]);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      toast.success("Leads adicionados à lista.");
      setListDialog(false);
      setNewListName("");
      setSelected(new Set());
      await refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível salvar a lista."),
  });

  const exportCsv = async () => {
    setExporting(true);
    try {
      const all: LeadWithCompany[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await buildQuery(search).range(from, from + 499);
        if (error) throw new Error(error.message);
        all.push(...(data as LeadWithCompany[]));
        if (data.length < 500) break;
      }
      if (all.length === 0) {
        toast.info("Não há leads para exportar com esses filtros.");
        return;
      }
      const csv = toCsv(
        all.map((l) => ({
          Empresa: l.companies.name,
          Segmento: l.companies.segment,
          Cidade: l.companies.city,
          Telefone: l.companies.phone,
          Site: l.companies.website,
          Instagram: l.companies.instagram,
          "Google Maps": l.companies.maps_url,
          Etapa: stageLabel(l.stage),
          Pontuação: l.score,
          Potencial: l.potential ? POTENTIAL_LABEL[l.potential] : "",
          "Produtos recomendados": l.recommended_products.join(", "),
          "Valor potencial (R$)": (l.potential_value_cents / 100).toFixed(2).replace(".", ","),
          "Último contato": formatDate(l.last_contact_at),
          Cadastro: formatDate(l.created_at),
          Fonte: l.companies.source,
        })),
      );
      const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `leads-placasmartnf-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(e instanceof Error ? `A exportação falhou: ${e.message}` : "A exportação falhou.");
    } finally {
      setExporting(false);
    }
  };

  const rows = leads.data?.rows ?? [];
  const pages = Math.max(1, Math.ceil((leads.data?.count ?? 0) / PAGE_SIZE));
  const allSelected = rows.length > 0 && rows.every((l) => selected.has(l.id));

  const filterSelect = (
    label: string,
    key: "segment" | "potential" | "product" | "stage" | "list",
    options: Array<{ value: string; label: string }>,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`f-${key}`}>{label}</Label>
      <Select value={search[key] ?? ALL} onValueChange={(v) => setFilter({ [key]: v === ALL ? undefined : v })}>
        <SelectTrigger id={`f-${key}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Leads"
        description="Todas as empresas encontradas, com análise da IA e situação da negociação."
        actions={
          <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
            <Download /> {exporting ? "Exportando…" : "Exportar relatório (CSV)"}
          </Button>
        }
      />

      <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="f-q">Empresa</Label>
          <Input id="f-q" defaultValue={search.q ?? ""} placeholder="Buscar por nome" onBlur={(e) => setFilter({ q: e.target.value.trim() })} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-city">Cidade</Label>
          <Input id="f-city" defaultValue={search.city ?? ""} onBlur={(e) => setFilter({ city: e.target.value.trim() })} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        </div>
        {filterSelect("Segmento", "segment", SEGMENTS.map((s) => ({ value: s, label: s })))}
        {filterSelect("Potencial de compra", "potential", Object.entries(POTENTIAL_LABEL).map(([value, label]) => ({ value, label })))}
        {filterSelect("Produto recomendado", "product", (products.data ?? []).map((p) => ({ value: p.slug, label: p.name })))}
        {filterSelect("Status de negociação", "stage", STAGES.map((s) => ({ value: s.id, label: s.label })))}
        {filterSelect("Lista de prospecção", "list", (lists.data ?? []).map((l) => ({ value: l.id, label: l.name })))}
        <div className="space-y-1.5">
          <Label htmlFor="f-from">Cadastrados a partir de</Label>
          <Input id="f-from" type="date" value={search.from ?? ""} onChange={(e) => setFilter({ from: e.target.value })} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={search.fav ?? false} onCheckedChange={(v) => setFilter({ fav: v === true })} />
          Somente favoritos
        </label>
      </div>

      <div className="my-4 flex flex-wrap items-center gap-2">
        <Button disabled={selected.size === 0 || progress !== null} onClick={() => void analyze()}>
          <Sparkles /> {progress ?? `Analisar com IA (${selected.size})`}
        </Button>
        <Button variant="outline" disabled={selected.size === 0} onClick={() => setListDialog(true)}>
          <ListPlus /> Adicionar à lista
        </Button>
        <span className="text-sm text-muted-foreground">{leads.data ? `${leads.data.count} lead(s)` : ""}</span>
      </div>

      {leads.isError ? (
        <QueryError error={leads.error} />
      ) : leads.isPending ? (
        <LoadingRows />
      ) : rows.length === 0 ? (
        <EmptyState title="Nenhum lead encontrado">
          Ajuste os filtros ou{" "}
          <Link to="/empresas" className="text-primary underline">
            busque novas empresas
          </Link>
          .
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Selecionar todos"
                      checked={allSelected}
                      onCheckedChange={(v) => setSelected(v === true ? new Set(rows.map((l) => l.id)) : new Set())}
                    />
                  </TableHead>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Cidade</TableHead>
                  <TableHead>Pontuação</TableHead>
                  <TableHead>Potencial</TableHead>
                  <TableHead>Etapa</TableHead>
                  <TableHead>Valor potencial</TableHead>
                  <TableHead>Cadastro</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Selecionar ${l.companies.name}`}
                        checked={selected.has(l.id)}
                        onCheckedChange={(v) =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (v === true) next.add(l.id);
                            else next.delete(l.id);
                            return next;
                          })
                        }
                      />
                    </TableCell>
                    <TableCell className="max-w-64">
                      <Link to="/leads/$leadId" params={{ leadId: l.id }} className="font-medium text-primary hover:underline">
                        {l.companies.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">{l.companies.segment}</p>
                    </TableCell>
                    <TableCell>{l.companies.city ?? "—"}</TableCell>
                    <TableCell>
                      <ScoreBadge score={l.score} />
                    </TableCell>
                    <TableCell>
                      <PotentialBadge potential={l.potential} />
                    </TableCell>
                    <TableCell>
                      <StageBadge stage={l.stage} />
                    </TableCell>
                    <TableCell className="tabular-nums">{l.potential_value_cents > 0 ? formatBRL(l.potential_value_cents) : "—"}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{formatDate(l.created_at)}</TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={l.favorite ? "Remover dos favoritos" : "Favoritar"}
                        aria-pressed={l.favorite}
                        onClick={() => favorite.mutate(l)}
                      >
                        <Star className={l.favorite ? "fill-warning text-warning" : "text-muted-foreground"} />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Página {page + 1} de {pages}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev, page: page }) })}>
                Anterior
              </Button>
              <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev, page: page + 2 }) })}>
                Próxima
              </Button>
            </div>
          </div>
        </>
      )}

      <Dialog open={listDialog} onOpenChange={setListDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adicionar {selected.size} lead(s) a uma lista</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="list-choice">Lista</Label>
              <Select value={listChoice} onValueChange={setListChoice}>
                <SelectTrigger id="list-choice">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__new">Criar nova lista</SelectItem>
                  {(lists.data ?? []).map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {listChoice === "__new" ? (
              <div className="space-y-1.5">
                <Label htmlFor="list-name">Nome da nova lista</Label>
                <Input id="list-name" value={newListName} onChange={(e) => setNewListName(e.target.value)} placeholder="Ex.: Restaurantes do Centro" />
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setListDialog(false)}>
              Cancelar
            </Button>
            <Button disabled={addToList.isPending || (listChoice === "__new" && newListName.trim().length < 2)} onClick={() => addToList.mutate()}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

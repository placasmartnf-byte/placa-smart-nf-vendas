import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Search, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState, LoadingRows, PageHeader, QueryError } from "@/components/app/ui-bits";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSettings } from "@/hooks/use-team";
import { supabase } from "@/integrations/supabase/client";
import { SEGMENTS, formatDate } from "@/lib/domain";
import { searchCompanies } from "@/lib/prospecting.functions";

export const Route = createFileRoute("/_authenticated/empresas")({
  head: () => ({ meta: [{ title: "Encontrar Empresas — PlacaSmartNF Sales IA" }] }),
  component: FindCompanies,
});

const OTHER = "Outro segmento";
const PAGE_SIZE = 20;

function FindCompanies() {
  const settings = useSettings();
  const queryClient = useQueryClient();
  const search = useServerFn(searchCompanies);

  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [country, setCountry] = useState("Brasil");
  const [radius, setRadius] = useState("10");
  const [segment, setSegment] = useState<string>(SEGMENTS[0]);
  const [customSegment, setCustomSegment] = useState("");
  const [quantity, setQuantity] = useState("20");
  const [page, setPage] = useState(0);
  const [loadedDefaults, setLoadedDefaults] = useState(false);

  useEffect(() => {
    if (settings.data && !loadedDefaults) {
      setCity(settings.data.default_city);
      setState(settings.data.default_state);
      setCountry(settings.data.default_country);
      setRadius(String(settings.data.default_radius_km));
      setLoadedDefaults(true);
    }
  }, [settings.data, loadedDefaults]);

  const companies = useQuery({
    queryKey: ["companies", page],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("companies")
        .select("*, leads(id)", { count: "exact" })
        .order("updated_at", { ascending: false })
        .order("id")
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      return { rows: data, count: count ?? 0 };
    },
  });

  const mutation = useMutation({
    mutationFn: search,
    onSuccess: async (result) => {
      if (!result.ok || !result.data) {
        toast.error(result.error ?? "A busca falhou.");
        return;
      }
      const { found, added, updated, limited } = result.data;
      if (found === 0) toast.info("Nenhuma empresa encontrada com esses critérios.");
      else
        toast.success(
          `${found} empresa(s) encontrada(s): ${added} nova(s) e ${updated} já cadastrada(s), com dados atualizados.`,
        );
      if (limited) toast.warning("A busca parou no limite diário de buscas.");
      setPage(0);
      await Promise.all(
        ["companies", "leads", "dashboard"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      );
    },
    onError: () => toast.error("A busca falhou. Tente novamente."),
  });

  const finalSegment = segment === OTHER ? customSegment.trim() : segment;
  const radiusKm = Number(radius);
  const valid = city.trim().length >= 2 && finalSegment.length >= 2 && radiusKm >= 1 && radiusKm <= 50;
  const paused = settings.data?.automations_paused ?? false;
  const pages = Math.max(1, Math.ceil((companies.data?.count ?? 0) / PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Encontrar Empresas"
        description="Busca gratuita de dados públicos de empresas no OpenStreetMap. Empresas já cadastradas não são duplicadas."
      />

      {paused ? (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>As automações estão pausadas. Reative-as em Automações para buscar empresas.</AlertDescription>
        </Alert>
      ) : null}

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="text-base">Nova busca</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate({
                data: {
                  city: city.trim(),
                  state: state.trim(),
                  country: country.trim(),
                  radiusKm,
                  segment: finalSegment,
                  quantity: Number(quantity),
                },
              });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="city">Cidade</Label>
              <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="state">Estado</Label>
              <Input id="state" value={state} onChange={(e) => setState(e.target.value)} placeholder="RJ" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="country">País</Label>
              <Input id="country" value={country} onChange={(e) => setCountry(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="radius">Raio de pesquisa (km, até 50)</Label>
              <Input id="radius" type="number" min={1} max={50} value={radius} onChange={(e) => setRadius(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="segment">Segmento</Label>
              <Select value={segment} onValueChange={setSegment}>
                <SelectTrigger id="segment">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[...SEGMENTS, OTHER].map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {segment === OTHER ? (
              <div className="space-y-1.5">
                <Label htmlFor="custom-segment">Qual segmento?</Label>
                <Input id="custom-segment" value={customSegment} onChange={(e) => setCustomSegment(e.target.value)} placeholder="Ex.: Floriculturas" />
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="quantity">Quantidade de empresas</Label>
              <Select value={quantity} onValueChange={setQuantity}>
                <SelectTrigger id="quantity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["10", "20", "40", "60"].map((q) => (
                    <SelectItem key={q} value={q}>
                      até {q}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={!valid || mutation.isPending || paused}>
                <Search /> {mutation.isPending ? "Buscando…" : "Buscar empresas"}
              </Button>
            </div>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">
            Dados ©{" "}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
              colaboradores do OpenStreetMap
            </a>
            . A busca não traz avaliações e mostra primeiro as empresas com telefone.
          </p>
        </CardContent>
      </Card>

      <h2 className="mb-3 mt-8 text-lg font-semibold">
        Empresas cadastradas{companies.data ? ` (${companies.data.count})` : ""}
      </h2>
      {companies.isError ? (
        <QueryError error={companies.error} />
      ) : companies.isPending ? (
        <LoadingRows />
      ) : companies.data.rows.length === 0 ? (
        <EmptyState title="Nenhuma empresa ainda">Faça a primeira busca acima para começar a prospecção.</EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Segmento</TableHead>
                  <TableHead>Cidade</TableHead>
                  <TableHead>Telefone</TableHead>
                  <TableHead>Avaliação</TableHead>
                  <TableHead>Links</TableHead>
                  <TableHead>Fonte / atualização</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.data.rows.map((c) => {
                  const leadId = Array.isArray(c.leads) ? c.leads[0]?.id : (c.leads as { id: string } | null)?.id;
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="max-w-64">
                        {leadId ? (
                          <Link to="/leads/$leadId" params={{ leadId }} className="font-medium text-primary hover:underline">
                            {c.name}
                          </Link>
                        ) : (
                          <span className="font-medium">{c.name}</span>
                        )}
                        <p className="truncate text-xs text-muted-foreground">{c.address}</p>
                      </TableCell>
                      <TableCell>{c.segment}</TableCell>
                      <TableCell>{c.city ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap">{c.phone ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {c.rating != null ? (
                          <span className="inline-flex items-center gap-1">
                            <Star className="size-3.5 fill-warning text-warning" /> {c.rating} ({c.reviews_count ?? 0})
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-0.5 text-xs">
                          {c.maps_url ? (
                            <a href={c.maps_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                              Ver no mapa <ExternalLink className="size-3" />
                            </a>
                          ) : null}
                          {c.website ? (
                            <a href={c.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                              Site <ExternalLink className="size-3" />
                            </a>
                          ) : null}
                          {c.instagram ? (
                            <a href={c.instagram} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                              Instagram <ExternalLink className="size-3" />
                            </a>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {c.source}
                        <br />
                        {formatDate(c.updated_at)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Página {page + 1} de {pages}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Anterior
              </Button>
              <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
                Próxima
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

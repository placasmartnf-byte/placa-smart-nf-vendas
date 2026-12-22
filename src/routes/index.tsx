import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { Bot, Building2, KanbanSquare, MessageCircle } from "lucide-react";

import { Logo } from "@/components/app/Brand";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable-client";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { error?: string; error_description?: string } => {
    const error = s["error"];
    const description = s["error_description"];
    return {
      ...(typeof error === "string" ? { error } : {}),
      ...(typeof description === "string" ? { error_description: description } : {}),
    };
  },
  beforeLoad: ({ context }) => {
    if (context.session) throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "PlacaSmartNF Sales IA — prospecção comercial inteligente" },
      {
        name: "description",
        content:
          "Plataforma da PlacaSmartNF para encontrar empresas, qualificar leads com IA, preparar abordagens de WhatsApp e acompanhar as vendas.",
      },
      { property: "og:title", content: "PlacaSmartNF Sales IA" },
      {
        property: "og:description",
        content: "Encontre empresas, qualifique leads com IA e acompanhe cada venda até o fechamento.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: Building2, title: "Encontre empresas", text: "Busca por cidade, raio e segmento com dados públicos do OpenStreetMap." },
  { icon: Bot, title: "Qualifique os leads", text: "Pontuação de 0 a 100 e produtos recomendados para cada empresa." },
  { icon: MessageCircle, title: "Aborde pelo WhatsApp", text: "Mensagens personalizadas, aprovadas antes de cada contato." },
  { icon: KanbanSquare, title: "Acompanhe as vendas", text: "CRM em quadro, do primeiro contato à venda concluída." },
];

function Landing() {
  const router = useRouter();
  const search = Route.useSearch();

  const signIn = () => {
    void lovable.auth
      .signIn({ callbackURL: "/dashboard", errorCallbackURL: "/", locale: "pt-BR" })
      .then(({ error }) => {
        if (!error) void router.invalidate();
      });
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-background via-secondary to-accent">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
        <header className="flex items-center justify-between">
          <Logo />
          <Button variant="outline" onClick={signIn}>
            Entrar
          </Button>
        </header>

        <main className="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="inline-flex rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
              Plataforma interna da equipe PlacaSmartNF
            </p>
            <h1 className="mt-5 text-4xl font-bold leading-tight text-foreground sm:text-5xl">
              Prospecção comercial <span className="text-primary">inteligente</span>, do primeiro
              contato à venda.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              Encontre empresas em qualquer cidade do Brasil, descubra quais têm mais chance de
              comprar plaquinhas e cartões inteligentes e conduza cada negociação em um só lugar.
            </p>

            {search.error ? (
              <Alert variant="destructive" className="mt-6 max-w-xl">
                <AlertTitle>A entrada não foi concluída</AlertTitle>
                <AlertDescription>
                  {search.error_description ??
                    (search.error === "access_denied"
                      ? "O acesso é restrito à equipe. Peça um convite ao administrador."
                      : "Tente entrar novamente.")}
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button size="lg" onClick={signIn}>
                Entrar no sistema
              </Button>
              <p className="text-sm text-muted-foreground">Acesso apenas por convite.</p>
            </div>
          </div>

          <ul className="grid gap-4 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <li key={f.title} className="rounded-2xl border bg-card p-5 shadow-card">
                <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <f.icon className="size-5" />
                </div>
                <h2 className="mt-4 text-base font-semibold">{f.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
              </li>
            ))}
          </ul>
        </main>

        <footer className="text-xs text-muted-foreground">
          © PlacaSmartNF — Tecnologia que conecta seu negócio. Dados tratados conforme a LGPD.
        </footer>
      </div>
    </div>
  );
}

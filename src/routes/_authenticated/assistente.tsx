import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/app/ui-bits";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useSettings } from "@/hooks/use-team";
import { supabase } from "@/integrations/supabase/client";
import { askConsultant } from "@/lib/prospecting.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/assistente")({
  head: () => ({ meta: [{ title: "Prospecção IA — PlacaSmartNF Sales IA" }] }),
  component: Assistant,
});

type Turn = { role: "user" | "assistant"; content: string };
const NONE = "__none";
const SUGGESTIONS = [
  "Qual produto oferecer primeiro para este cliente e por quê?",
  "O cliente disse que achou caro. Como respondo?",
  "Sugira uma venda adicional depois da plaquinha Google.",
];

function Assistant() {
  const ask = useServerFn(askConsultant);
  const settings = useSettings();
  const aiOff = settings.data ? !settings.data.use_ai : false;
  const [leadId, setLeadId] = useState(NONE);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");

  const leads = useQuery({
    queryKey: ["leads", "picker"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select("id, companies!inner(name)")
        .not("stage", "in", "(venda_concluida,venda_perdida)")
        .order("updated_at", { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message);
      return data;
    },
  });

  const mutation = useMutation({
    mutationFn: (next: Turn[]) => ask({ data: { leadId: leadId === NONE ? null : leadId, turns: next.slice(-30) } }),
    onSuccess: (result) => {
      if (result.ok && result.data) {
        const reply = result.data.reply;
        setTurns((prev) => [...prev, { role: "assistant", content: reply }]);
      } else toast.error(result.error ?? "A IA não respondeu.");
    },
    onError: () => toast.error("A IA não respondeu. Tente novamente."),
  });

  const send = (content: string) => {
    const clean = content.trim();
    if (!clean || mutation.isPending || aiOff) return;
    const next: Turn[] = [...turns, { role: "user", content: clean }];
    setTurns(next);
    setText("");
    mutation.mutate(next);
  };

  return (
    <>
      <PageHeader
        title="Prospecção IA"
        description="Consultor comercial da PlacaSmartNF: tira dúvidas, sugere abordagens e o próximo passo de cada venda."
      />
      {aiOff ? (
        <Alert className="mb-4">
          <AlertDescription>
            O consultor usa inteligência artificial, que está desligada para não gastar créditos. A busca de empresas,
            a análise dos leads e as mensagens funcionam sem ela. Um administrador pode ligá-la em{" "}
            <Link to="/automacoes" className="font-medium text-primary underline">
              Automações
            </Link>
            .
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="mb-4 max-w-md space-y-1.5">
        <Label htmlFor="lead">Conversar sobre um lead (opcional)</Label>
        <Select
          value={leadId}
          onValueChange={(v) => {
            setLeadId(v);
            setTurns([]);
          }}
        >
          <SelectTrigger id="lead">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Nenhum — dúvidas gerais</SelectItem>
            {(leads.data ?? []).map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.companies.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card className="shadow-card">
        <CardContent className="p-4">
          <div className="min-h-64 space-y-3" aria-live="polite">
            {turns.length === 0 ? (
              <div className="py-8 text-center">
                <Bot className="mx-auto size-10 text-primary" />
                <p className="mt-3 text-sm text-muted-foreground">Pergunte algo ou comece por uma sugestão:</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <Button key={s} variant="outline" size="sm" className="h-auto whitespace-normal py-2 text-left" disabled={aiOff} onClick={() => send(s)}>
                      {s}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              turns.map((t, i) => (
                <div key={i} className={cn("flex", t.role === "user" ? "justify-end" : "justify-start")}>
                  <p
                    className={cn(
                      "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm",
                      t.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
                    )}
                  >
                    {t.content}
                  </p>
                </div>
              ))
            )}
            {mutation.isPending ? <p className="text-sm text-muted-foreground">A IA está escrevendo…</p> : null}
          </div>
          <form
            className="mt-4 flex items-end gap-2 border-t pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
          >
            <Textarea
              aria-label="Sua pergunta"
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Escreva sua pergunta"
              disabled={aiOff}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(text);
                }
              }}
            />
            <Button type="submit" disabled={!text.trim() || mutation.isPending || aiOff}>
              <Send /> Enviar
            </Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}

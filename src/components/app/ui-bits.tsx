import type { ReactNode } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { POTENTIAL_LABEL, stageLabel } from "@/lib/domain";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function QueryError({ error }: { error: unknown }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>
        Não foi possível carregar os dados. {error instanceof Error ? error.message : ""}
      </AlertDescription>
    </Alert>
  );
}

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed bg-card px-6 py-12 text-center">
      <p className="font-medium text-foreground">{title}</p>
      {children ? <div className="mt-2 text-sm text-muted-foreground">{children}</div> : null}
    </div>
  );
}

export function ScoreBadge({ score }: { score: number | null }) {
  if (score == null) return <Badge variant="outline">Sem análise</Badge>;
  return (
    <Badge
      className={cn(
        "tabular-nums",
        score >= 70
          ? "bg-success text-success-foreground hover:bg-success"
          : score >= 40
            ? "bg-warning text-warning-foreground hover:bg-warning"
            : "bg-muted text-muted-foreground hover:bg-muted",
      )}
    >
      {score}/100
    </Badge>
  );
}

export function PotentialBadge({ potential }: { potential: string | null }) {
  if (!potential) return <span className="text-muted-foreground">—</span>;
  return <Badge variant="secondary">{POTENTIAL_LABEL[potential] ?? potential}</Badge>;
}

export function StageBadge({ stage }: { stage: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        stage === "venda_concluida" && "border-success text-success",
        stage === "venda_perdida" && "border-destructive text-destructive",
      )}
    >
      {stageLabel(stage)}
    </Badge>
  );
}

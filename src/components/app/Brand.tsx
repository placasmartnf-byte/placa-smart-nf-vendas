import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return <img src="/favicon.svg" alt="" className={cn("size-9 rounded-xl", className)} />;
}

export function Logo({ className, onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <div className="leading-tight">
        <p className={cn("font-display text-sm font-bold", onDark ? "text-sidebar-foreground" : "text-foreground")}>
          PlacaSmartNF
        </p>
        <p className={cn("text-xs font-medium", onDark ? "text-sidebar-primary" : "text-success")}>Sales IA</p>
      </div>
    </div>
  );
}

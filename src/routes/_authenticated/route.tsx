import { Link, Outlet, createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import {
  Bot,
  Building2,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Package,
  Settings,
  SlidersHorizontal,
  UserCog,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { Logo } from "@/components/app/Brand";
import { LoadingRows, QueryError } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { useRoles } from "@/hooks/use-team";
import { lovable } from "@/integrations/lovable-client";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ context }) => {
    if (!context.session) throw redirect({ to: "/" });
  },
  component: AppLayout,
});

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/empresas", label: "Encontrar Empresas", icon: Building2 },
  { to: "/leads", label: "Leads", icon: Users },
  { to: "/assistente", label: "Prospecção IA", icon: Bot },
  { to: "/whatsapp", label: "WhatsApp", icon: MessageCircle },
  { to: "/crm", label: "CRM", icon: KanbanSquare },
  { to: "/produtos", label: "Produtos", icon: Package },
  { to: "/automacoes", label: "Automações", icon: SlidersHorizontal },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

function AppLayout() {
  const router = useRouter();
  const { data: session } = lovable.auth.useSession();
  const roles = useRoles();

  const signOut = () => {
    void lovable.auth.signOut({ callbackURL: "/" }).then(({ error }) => {
      if (error) toast.error("Não foi possível sair. Tente novamente.");
      else void router.invalidate();
    });
  };
  const manageAccount = () => {
    const { error } = lovable.auth.openAccount({ locale: "pt-BR" });
    if (error) toast.error("Não foi possível abrir a sua conta.");
  };

  const user = session?.user;
  const userLabel = user?.name ?? user?.email ?? "Conta";

  if (roles.isSuccess && roles.data.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md rounded-2xl border bg-card p-8 text-center shadow-card">
          <Logo className="justify-center" />
          <h1 className="mt-6 text-xl font-semibold">Aguardando liberação</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sua conta ({userLabel}) entrou, mas ainda não foi liberada. Peça a um administrador da
            PlacaSmartNF para liberar o seu acesso em Configurações → Equipe.
          </p>
          <Button variant="outline" className="mt-6" onClick={signOut}>
            <LogOut /> Sair
          </Button>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="px-4 py-5">
          <Logo onDark />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {NAV.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild>
                      <Link
                        to={item.to}
                        activeProps={{ "data-active": "true" }}
                        className="data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground data-[active=true]:font-semibold"
                      >
                        <item.icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="gap-2 border-t border-sidebar-border p-3">
          <div className="flex min-w-0 items-center gap-2 px-1">
            {user?.image ? (
              <img src={user.image} alt="" className="size-8 shrink-0 rounded-full" />
            ) : (
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-sm font-semibold uppercase">
                {userLabel.slice(0, 1)}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{userLabel}</p>
              <p className="truncate text-xs text-sidebar-foreground/70">
                {roles.data?.includes("admin") ? "Administrador" : "Vendedor"}
              </p>
            </div>
          </div>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={manageAccount}>
                <UserCog /> <span>Gerenciar conta</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={signOut}>
                <LogOut /> <span>Sair</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="flex h-14 items-center gap-3 border-b bg-card px-4 md:hidden">
          <SidebarTrigger aria-label="Abrir menu" />
          <Logo />
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8 md:py-8">
          {roles.isError ? <QueryError error={roles.error} /> : roles.isPending ? <LoadingRows /> : <Outlet />}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

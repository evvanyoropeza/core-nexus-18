import { Link, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import {
  LayoutDashboard,
  Users,
  Package,
  FileText,
  ShoppingCart,
  History,
  Settings,
  Building2,
  ChevronsUpDown,
  BookOpen,
  Kanban,
  BarChart3,
  FileBarChart,
  CreditCard,
  UsersRound,
  Plus,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useAuth } from "@/lib/auth";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSubscription, type FeatureCode } from "@/lib/subscription";
import { canSeeNav, type NavKey } from "@/lib/permissions";
import { CreateCompanyDialog } from "@/components/app/CreateCompanyDialog";

type NavItem = {
  to: string; label: string; icon: typeof LayoutDashboard;
  soon?: boolean; feature?: FeatureCode; nav: NavKey;
};

const mainNav: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, nav: "dashboard" },
  { to: "/customers", label: "Clientes", icon: Users, feature: "customers", nav: "customers" },
  { to: "/products", label: "Productos", icon: Package, feature: "customers", nav: "products" },
  { to: "/quotations", label: "Cotizaciones", icon: FileText, feature: "quotations", nav: "quotations" },
  { to: "/pipeline", label: "Pipeline", icon: Kanban, feature: "pipeline", nav: "pipeline" },
  { to: "/orders", label: "Órdenes", icon: ShoppingCart, feature: "orders", nav: "orders" },
  { to: "/analytics", label: "Analíticas", icon: BarChart3, feature: "analytics", nav: "analytics" },
  { to: "/reports", label: "Reportes", icon: FileBarChart, feature: "reports", nav: "reports" },
];

const orgNav: NavItem[] = [
  { to: "/team", label: "Equipo", icon: UsersRound, nav: "team" },
  { to: "/billing", label: "Suscripción", icon: CreditCard, nav: "billing" },
  { to: "/docs", label: "Ayuda", icon: BookOpen, nav: "docs" },
  { to: "/audit", label: "Actividad", icon: History, nav: "audit" },
  { to: "/settings", label: "Configuración", icon: Settings, nav: "settings" },
];

export function AppSidebar() {
  const [createOpen, setCreateOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { currentTenant, memberships, switchTenant } = useAuth();
  const subQ = useSubscription();
  const features = new Set<string>((subQ.data?.effectiveFeatures ?? []) as string[]);
  const role = currentTenant?.role;
  const visibleNav = mainNav.filter(
    (i) => (!i.feature || features.has(i.feature)) && canSeeNav(role, i.nav),
  );
  const visibleOrgNav = orgNav.filter((i) => canSeeNav(role, i.nav));

  const isActive = (path: string) => pathname === path || pathname.startsWith(path + "/");

  return (
    <>
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
              <div className="flex aspect-square size-8 items-center justify-center rounded-md bg-gradient-brand text-primary-foreground">
                <Building2 className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">
                  {currentTenant?.tenant.name ?? "Sin empresa"}
                </span>
                <span className="truncate text-xs text-muted-foreground capitalize">
                  {currentTenant?.role ?? "—"}
                </span>
              </div>
              <ChevronsUpDown className="ml-auto size-4 opacity-50" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuLabel className="text-xs">Tus empresas</DropdownMenuLabel>
            {memberships.map((m) => (
              <DropdownMenuItem key={m.tenant_id} onClick={() => switchTenant(m.tenant_id)}>
                <Building2 className="mr-2 size-4" />
                <div className="flex flex-col">
                  <span>{m.tenant.name}</span>
                  <span className="text-xs text-muted-foreground capitalize">{m.role}</span>
                </div>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setCreateOpen(true)}>
              <Plus className="mr-2 size-4" /> Nueva empresa
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Operación</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleNav.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton asChild isActive={isActive(item.to)} tooltip={item.label}>
                    {item.soon ? (
                      <button type="button" className="opacity-60 cursor-not-allowed" disabled>
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                        <span className="ml-auto text-[10px] uppercase tracking-wide text-muted-foreground">
                          pronto
                        </span>
                      </button>
                    ) : (
                      <Link to={item.to}>
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                      </Link>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Organización</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleOrgNav.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton asChild isActive={isActive(item.to)} tooltip={item.label}>
                    <Link to={item.to}>
                      <item.icon className="size-4" />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <div className="px-2 py-1.5 text-[11px] text-muted-foreground">
          Industria ERP · v0.1 · Fase 1
        </div>
      </SidebarFooter>
    </Sidebar>
    <CreateCompanyDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}

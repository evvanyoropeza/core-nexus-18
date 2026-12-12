import { useState } from "react";
import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Building2, FileText, Loader2, Package, Plus, RefreshCw, Search, ShoppingCart, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PortalRequestForm } from "@/components/customers/PortalRequestForm";
import { fulfillmentPct, portalTokenSchema } from "@/lib/portal";
import { fetchCustomerPortal } from "@/lib/portal.functions";

const portalOptions = (token: string) => queryOptions({
  queryKey: ["customer-portal", token],
  queryFn: () => fetchCustomerPortal({ data: { token } }),
  retry: false, staleTime: 0, gcTime: 0,
});

export const Route = createFileRoute("/portal/$token")({
  loader: async ({ context, params }) => {
    if (!portalTokenSchema.safeParse({ token: params.token }).success) throw notFound();
    const data = await context.queryClient.ensureQueryData(portalOptions(params.token));
    if (!data.ok) throw notFound();
  },
  component: CustomerPortal,
  pendingComponent: () => <div role="status" className="flex min-h-screen items-center justify-center gap-2 bg-background text-muted-foreground"><Loader2 className="size-4 motion-safe:animate-spin" /> Cargando tu cuenta…</div>,
  notFoundComponent: () => <div className="mx-auto max-w-lg px-6 py-24"><h1 className="text-2xl font-semibold">Enlace no disponible</h1><p className="mt-3 text-muted-foreground">El enlace es inválido o fue revocado. Solicita uno nuevo a tu asesor.</p></div>,
  errorComponent: () => {
    const router = useRouter();
    return <div role="alert" className="mx-auto max-w-lg space-y-4 px-6 py-24"><h1 className="text-2xl font-semibold">No se pudo cargar tu cuenta</h1><p className="text-muted-foreground">Intenta nuevamente o contacta a tu asesor.</p><Button onClick={() => void router.invalidate()}><RefreshCw /> Reintentar</Button></div>;
  },
  head: () => ({ meta: [
    { title: "Portal de clientes B2B | Nexus" },
    { name: "description", content: "Consulta tus pedidos, cotizaciones y precios pactados; solicita resurtido a tu proveedor." },
    { property: "og:title", content: "Portal de clientes B2B | Nexus" },
    { property: "og:description", content: "Pedidos, cotizaciones y solicitudes de resurtido en tu cuenta privada." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow, noarchive" },
    { name: "referrer", content: "no-referrer" },
  ] }),
});

const labels: Record<string, string> = { draft: "En revisión", sent: "Enviada", accepted: "Aceptada", rejected: "Rechazada", expired: "Expirada", converted: "Convertida a pedido", confirmed: "Confirmado", in_progress: "En proceso", fulfilled: "Surtido", cancelled: "Cancelado" };
const lists: Record<string, string> = { public: "Público", wholesale: "Mayoreo", distributor: "Distribuidor" };
const dateLabel = (value: string | null | undefined) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("es-MX") : "Por confirmar";
const money = (value: number, currency: string) => new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(value);

function CustomerPortal() {
  const { token } = Route.useParams();
  const { data, refetch, isFetching } = useSuspenseQuery(portalOptions(token));
  const [tab, setTab] = useState("orders");
  const [search, setSearch] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  if (!data.ok) throw notFound();
  const { tenant, customer, orders, quotations, products, currency } = data;
  const filtered = products.filter((p) => `${p.name} ${p.sku}`.toLocaleLowerCase("es-MX").includes(search.toLocaleLowerCase("es-MX")));
  const selectedCount = Object.keys(quantities).length;
  const changeQuantity = (id: string, quantity: number) => setQuantities((previous) => {
    const next = { ...previous };
    if (quantity === 0) delete next[id]; else next[id] = quantity;
    return next;
  });
  return <div className="min-h-screen bg-background">
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">{tenant?.logo_url ? <img src={tenant.logo_url} alt={tenant.name} className="size-10 shrink-0 object-contain" referrerPolicy="no-referrer" /> : <Building2 className="size-8 shrink-0 text-primary" />}<div className="min-w-0"><p className="break-words text-lg font-semibold">{tenant?.name ?? "Portal de clientes"}</p><p className="text-xs text-muted-foreground">Portal de clientes B2B</p></div></div>
        <Button variant="ghost" size="icon" aria-label="Actualizar cuenta" title="Actualizar cuenta" disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={isFetching ? "motion-safe:animate-spin" : ""} /></Button>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
      <section className="border-b py-8">
        <p className="text-sm text-muted-foreground">Tu cuenta</p><h1 className="mt-1 break-words text-2xl font-semibold sm:text-3xl">{customer.name}</h1>
        {customer.legal_name && customer.legal_name !== customer.name && <p className="mt-2 break-words text-sm text-muted-foreground">{customer.legal_name}</p>}
        <dl className="mt-7 grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-4">
          <div><dt className="text-xs text-muted-foreground">Lista de precios</dt><dd className="mt-1 font-semibold">{lists[customer.price_list] ?? customer.price_list}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Descuento comercial</dt><dd className="mt-1 font-semibold">{customer.commercial_discount_pct}%</dd></div>
          <div><dt className="text-xs text-muted-foreground">Condición de pago</dt><dd className="mt-1 font-semibold">{customer.credit_days > 0 ? `${customer.credit_days} días de crédito` : "Contado"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Pedidos por entregar</dt><dd className="mt-1 font-semibold">{orders.filter((o) => ["confirmed", "in_progress"].includes(o.status)).length}</dd></div>
        </dl>
      </section>
      <Tabs value={tab} onValueChange={setTab} className="pt-6">
        <div className="overflow-x-auto pb-2"><TabsList className="h-auto min-w-max gap-1 bg-transparent p-0">
          <TabsTrigger className="gap-2 py-2" value="orders"><Truck className="size-4" /> Mis pedidos</TabsTrigger>
          <TabsTrigger className="gap-2 py-2" value="quotations"><FileText className="size-4" /> Mis cotizaciones</TabsTrigger>
          <TabsTrigger className="gap-2 py-2" value="catalog"><Package className="size-4" /> Catálogo y precios</TabsTrigger>
          <TabsTrigger className="gap-2 py-2" value="request"><ShoppingCart className="size-4" /> Resurtido {selectedCount > 0 && <span>({selectedCount})</span>}</TabsTrigger>
        </TabsList></div>
        <TabsContent value="orders" className="py-4"><h2 className="mb-5 text-xl font-semibold">Mis pedidos y entregas</h2>
          {orders.length === 0 ? <EmptyState icon={Truck} text="Aún no tienes pedidos registrados." /> : <div className="divide-y border-y">{orders.map((o) => {
            const pct = fulfillmentPct(Number(o.ordered), Number(o.fulfilled));
            return <article key={o.id} className="grid gap-5 py-5 sm:grid-cols-[1fr_1fr_auto]">
              <div><p className="font-semibold">{o.folio}</p><Badge className="mt-2" variant={o.status === "cancelled" ? "destructive" : "secondary"}>{labels[o.status] ?? o.status}</Badge><p className="mt-2 text-xs text-muted-foreground">Emitido: {dateLabel(o.issue_date)}</p></div>
              <div className="space-y-2 text-sm"><div className="flex justify-between gap-3"><span className="text-muted-foreground">Surtido</span><span>{pct}%</span></div><Progress value={pct} aria-label={`Surtido de ${o.folio}: ${pct}%`} /><p className="text-xs text-muted-foreground">Entrega prevista: {dateLabel(o.expected_delivery_date)}</p><p className="text-xs text-muted-foreground">Vencimiento de pago: {dateLabel(o.payment_due_date)}</p></div>
              <p className="font-semibold sm:text-right">{money(o.total, o.currency)}</p>
            </article>;
          })}</div>}
        </TabsContent>
        <TabsContent value="quotations" className="py-4"><h2 className="mb-5 text-xl font-semibold">Mis cotizaciones</h2>
          {quotations.length === 0 ? <EmptyState icon={FileText} text="Aún no tienes cotizaciones registradas." /> : <div className="divide-y border-y">{quotations.map((q) => <article key={q.id} className="flex flex-wrap items-start justify-between gap-4 py-5"><div><p className="font-semibold">{q.folio}</p><div className="mt-2 flex flex-wrap gap-2"><Badge variant="secondary">{labels[q.status] ?? q.status}</Badge>{q.portal_request && <Badge variant="outline">Solicitud B2B</Badge>}</div><p className="mt-2 text-xs text-muted-foreground">Emisión: {dateLabel(q.issue_date)} · Vigencia: {q.valid_until ? dateLabel(q.valid_until) : "Sin fecha definida"}</p></div><p className="font-semibold">{money(q.total, q.currency)}</p></article>)}</div>}
        </TabsContent>
        <TabsContent value="catalog" className="py-4">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-xl font-semibold">Catálogo con mis precios</h2><p className="mt-1 text-xs text-muted-foreground">{currency} · Precios antes de impuestos</p></div><Button variant="outline" onClick={() => setTab("request")}><ShoppingCart /> Mi solicitud ({selectedCount})</Button></div>
          <label className="relative mb-6 block max-w-md"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" /><Input className="pl-9" aria-label="Buscar productos" placeholder="Buscar por nombre o código" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          {filtered.length === 0 ? <EmptyState icon={Package} text={search ? "No hay productos que coincidan con tu búsqueda." : "El catálogo no tiene productos disponibles."} /> : <div className="divide-y border-y">{filtered.map((p) => <article key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-4"><div className="min-w-0 flex-1 basis-48"><p className="break-words font-medium">{p.name}</p><p className="mt-1 text-xs text-muted-foreground">{p.sku} · {p.unit}</p><p className={p.available ? "mt-1 text-xs text-success" : "mt-1 text-xs text-muted-foreground"}>{p.available ? "Disponible" : "Disponibilidad por confirmar"}</p></div><div className="text-right"><p className="font-semibold">{money(p.price, currency)}</p>{p.price < p.list_price && <p className="text-xs text-muted-foreground line-through">{money(p.list_price, currency)}</p>}</div><Button variant={p.id in quantities ? "secondary" : "outline"} size="sm" aria-label={`Agregar ${p.name}`} onClick={() => changeQuantity(p.id, (quantities[p.id] || 0) + 1)}><Plus />{p.id in quantities ? `Agregado (${quantities[p.id]})` : "Agregar"}</Button></article>)}</div>}
        </TabsContent>
        <TabsContent value="request"><PortalRequestForm token={token} products={products} currency={currency} quantities={quantities} onChange={changeQuantity} onDone={refetch} /></TabsContent>
      </Tabs>
    </main>
    <footer className="border-t px-4 py-5 text-center text-xs text-muted-foreground">{tenant?.name} · Portal privado de clientes</footer>
  </div>;
}

function EmptyState({ icon: Icon, text }: { icon: typeof Package; text: string }) {
  return <div className="flex flex-col items-center gap-3 border-y py-14 text-center"><Icon className="size-7 text-muted-foreground" /><p className="text-sm text-muted-foreground">{text}</p></div>;
}
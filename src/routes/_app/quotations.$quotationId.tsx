import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft, Copy, FileDown, History, Link2, Loader2, Plus, Printer,
  Send, Share2, ShoppingCart, Trash2, CheckCircle2, XCircle,
} from "lucide-react";
import { useAuth, logAudit } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import {
  createPublicToken,
  duplicateQuotation,
  listPublicTokens,
  listQuotationVersions,
  publicQuotationUrl,
  revokePublicToken,
  snapshotQuotationVersion,
  type QuotationPublicToken,
  type QuotationVersion,
} from "@/lib/quotation-actions";
import { convertQuotationToOrder } from "@/lib/orders";
import { generateQuotationPdf } from "@/lib/quotations.functions";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  type Quotation,
  type QuotationItem,
  type QuotationStatus,
  STATUS_LABEL,
  STATUS_VARIANT,
  fetchQuotation,
  fetchQuotationItems,
  formatMoney,
  maxDiscountOf,
  needsDiscountApproval,
  DISCOUNT_APPROVAL_THRESHOLD,
} from "@/lib/quotations";
import { DiscountApprovalBanner } from "@/components/quotations/DiscountApprovalBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { PRICE_LIST_LABELS, paymentTerms } from "@/lib/commercial-terms";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/quotations/$quotationId")({
  component: QuotationDetail,
  head: () => ({ meta: [{ title: "Detalle de cotización | Nexus" }, { name: "description", content: "Condiciones comerciales, conceptos y respuestas del cliente." }, { property: "og:title", content: "Detalle de cotización | Nexus" }, { property: "og:description", content: "Condiciones comerciales, conceptos y respuestas del cliente." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),

});

interface ProductOpt {
  id: string;
  sku: string;
  name: string;
  unit: string;
  list_price: number;
  tax_rate: number;
}

function QuotationDetail() {
  const { quotationId } = Route.useParams();
  const { currentTenant, hasRole } = useAuth();
  const navigate = useNavigate();
  const canEdit = hasRole(["superadmin", "admin", "sales", "operations"]);

  const [q, setQ] = useState<Quotation | null>(null);
  const [items, setItems] = useState<QuotationItem[]>([]);
  const [products, setProducts] = useState<ProductOpt[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [qd, it] = await Promise.all([fetchQuotation(quotationId), fetchQuotationItems(quotationId)]);
    setQ(qd);
    setItems(it);
  }, [quotationId]);

  useEffect(() => {
    setLoading(true);
    reload().finally(() => setLoading(false));
  }, [reload]);

  useEffect(() => {
    if (!currentTenant) return;
    supabase
      .from("products")
      .select("id, sku, name, unit, list_price, tax_rate")
      .eq("tenant_id", currentTenant.tenant_id)
      .eq("is_active", true)
      .order("name")
      .limit(500)
      .then(({ data }) => setProducts((data ?? []) as ProductOpt[]));
  }, [currentTenant]);

  if (loading || !q) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" /> Cargando…
      </div>
    );
  }

  const snap = (q.customer_snapshot as Record<string, string | null>) ?? {};
  const isLocked = q.status !== "draft";
  const isAdmin = hasRole(["superadmin", "admin"]);
  const maxDiscount = maxDiscountOf(q, items);
  const blocked = !isAdmin && needsDiscountApproval(q, items);

  const updateHeader = async (patch: Partial<Quotation>) => {
    const { error } = await supabase.from("quotations").update(patch).eq("id", q.id);
    if (error) return toast.error(error.message);
    await reload();
  };

  const addLine = async (product?: ProductOpt) => {
    if (!currentTenant) return;
    const { error } = await supabase.from("quotation_items").insert({
      tenant_id: currentTenant.tenant_id,
      quotation_id: q.id,
      product_id: product?.id ?? null,
      sku: product?.sku ?? null,
      name: product?.name ?? "Nuevo concepto",
      unit: product?.unit ?? "pza",
      quantity: 1,
      unit_price: product?.list_price ?? 0,
      tax_rate: product?.tax_rate ?? 16,
      discount_pct: 0,
      position: items.length,
    });
    if (error) return toast.error(error.message);
    await reload();
  };

  const updateLine = async (id: string, patch: Partial<QuotationItem>) => {
    const { error } = await supabase.from("quotation_items").update(patch).eq("id", id);
    if (error) return toast.error(error.message);
    await reload();
  };

  const removeLine = async (id: string) => {
    const { error } = await supabase.from("quotation_items").delete().eq("id", id);
    if (error) return toast.error(error.message);
    await reload();
  };

  const changeStatus = async (status: QuotationStatus) => {
    const patch: Partial<Quotation> = { status };
    if (status === "sent") patch.sent_at = new Date().toISOString();
    if (status === "accepted" || status === "rejected") patch.decided_at = new Date().toISOString();
    await updateHeader(patch);
    await logAudit({
      tenantId: q.tenant_id,
      action: `quotation.${status}`,
      entityType: "quotation",
      entityId: q.id,
      metadata: { folio: q.folio },
    });
    toast.success(`Estado actualizado: ${STATUS_LABEL[status]}`);
  };

  const onDelete = async () => {
    const { error } = await supabase.from("quotations").delete().eq("id", q.id);
    if (error) return toast.error(error.message);
    await logAudit({
      tenantId: q.tenant_id, action: "quotation.delete", entityType: "quotation",
      entityId: q.id, metadata: { folio: q.folio },
    });
    toast.success("Cotización eliminada");
    navigate({ to: "/quotations" });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/quotations" })}>
            <ArrowLeft className="mr-2 size-4" /> Listado
          </Button>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{q.folio}</h1>
            <p className="text-sm text-muted-foreground">{snap.name ?? "Cliente"}</p>
          </div>
          <Badge variant={STATUS_VARIANT[q.status]}>{STATUS_LABEL[q.status]}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate({ to: "/quotations/$quotationId/print", params: { quotationId: q.id } })}>
            <Printer className="mr-2 size-4" /> Imprimir
          </Button>
          {!blocked && <PdfButton quotationId={q.id} />}
          {!blocked && <ShareDialog tenantId={q.tenant_id} quotationId={q.id} />}
          {canEdit && (
            <DuplicateButton
              quotationId={q.id}
              onDone={(newId) => navigate({ to: "/quotations/$quotationId", params: { quotationId: newId } })}
            />
          )}
          {canEdit && q.status === "draft" && !blocked && (
            <Button size="sm" onClick={async () => {
              await snapshotQuotationVersion(q.id, "Enviada al cliente").catch(() => {});
              await changeStatus("sent");
            }}>
              <Send className="mr-2 size-4" /> Marcar enviada
            </Button>
          )}
          {canEdit && q.status === "sent" && (
            <>
              <Button size="sm" variant="default" onClick={() => changeStatus("accepted")}>
                <CheckCircle2 className="mr-2 size-4" /> Aceptada
              </Button>
              <Button size="sm" variant="destructive" onClick={() => changeStatus("rejected")}>
                <XCircle className="mr-2 size-4" /> Rechazada
              </Button>
            </>
          )}
          {canEdit && !blocked && (q.status === "accepted" || q.status === "sent") && (
            <ConvertToOrderButton
              quotationId={q.id}
              onDone={(orderId) => navigate({ to: "/orders/$orderId", params: { orderId } })}
            />
          )}
          {hasRole("admin") && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm" variant="outline"><Trash2 className="mr-2 size-4" /> Eliminar</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Eliminar cotización</AlertDialogTitle>
                  <AlertDialogDescription>
                    Esta acción no se puede deshacer. Se eliminará la cotización {q.folio} y todas sus líneas.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={onDelete}>Eliminar</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      {(maxDiscount > DISCOUNT_APPROVAL_THRESHOLD || q.approval_status !== "not_required") && (
        <DiscountApprovalBanner
          quotation={q}
          maxDiscount={maxDiscount}
          needsApproval={needsDiscountApproval(q, items)}
          isAdmin={isAdmin}
          onChanged={reload}
        />
      )}

      {q.public_response && <section className="border-l-2 border-primary py-2 pl-4"><h2 className="font-semibold">{q.public_response === "accepted" ? "Aceptada por el cliente" : "Ajustes solicitados por el cliente"}</h2><p className="text-sm text-muted-foreground">{q.public_response_name} · {q.public_response_at ? new Date(q.public_response_at).toLocaleString("es-MX") : ""}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm">{q.public_response_note}</p></section>}
      {/* Cabecera */}
      <Card>
        <CardHeader><CardTitle>Datos generales</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Field label="Fecha de emisión">
            <Input type="date" disabled={isLocked || !canEdit} value={q.issue_date}
              onChange={(e) => updateHeader({ issue_date: e.target.value })} />
          </Field>
          <Field label="Válido hasta">
            <Input type="date" disabled={!canEdit} value={q.valid_until ?? ""}
              onChange={(e) => updateHeader({ valid_until: e.target.value || null })} />
          </Field>
          <Field label="Moneda">
            <Select value={q.currency} onValueChange={(v) => updateHeader({ currency: v })} disabled={isLocked || !canEdit}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="MXN">MXN — Peso mexicano</SelectItem>
                <SelectItem value="USD">USD — Dólar</SelectItem>
                <SelectItem value="EUR">EUR — Euro</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Lista comercial"><Input disabled value={PRICE_LIST_LABELS[q.price_list as keyof typeof PRICE_LIST_LABELS] ?? q.price_list} /></Field>
          <Field label="Días de crédito"><Input type="number" min={0} max={365} disabled={isLocked || !canEdit} value={q.credit_days} onChange={(e) => { const days = Number(e.target.value); if (Number.isInteger(days) && days >= 0 && days <= 365) void updateHeader({ credit_days: days, payment_terms: paymentTerms(days) }); }} /></Field>
          <Field label="Condiciones de pago">
            <Input disabled={!canEdit} key={`payment_terms-${q.id}`} defaultValue={q.payment_terms ?? ""} placeholder="Ej. 30 días"
              onBlur={(e) => { if (e.target.value !== (q.payment_terms ?? "")) void updateHeader({ payment_terms: e.target.value }); }} />
          </Field>
          <Field label="Condiciones de entrega">
            <Input disabled={!canEdit} key={`delivery_terms-${q.id}`} defaultValue={q.delivery_terms ?? ""} placeholder="Ej. LAB Planta"
              onBlur={(e) => { if (e.target.value !== (q.delivery_terms ?? "")) void updateHeader({ delivery_terms: e.target.value }); }} />
          </Field>
          <Field label="Descuento global %">
            <Input type="number" min="0" max="100" step="0.01" disabled={!canEdit}
              key={`disc-${q.id}-${q.discount_pct}`} defaultValue={Number(q.discount_pct)}
              onBlur={(e) => { const v = Number(e.target.value); if (v !== Number(q.discount_pct)) void updateHeader({ discount_pct: v }); }} />
          </Field>
          <Field label="Notas para el cliente" className="md:col-span-3">
            <Textarea disabled={!canEdit} rows={2} key={`notes-${q.id}`} defaultValue={q.notes ?? ""}
              onBlur={(e) => { if (e.target.value !== (q.notes ?? "")) void updateHeader({ notes: e.target.value }); }} />
          </Field>
          <Field label="Notas internas (no se imprimen)" className="md:col-span-3">
            <Textarea disabled={!canEdit} rows={2} key={`internal_notes-${q.id}`} defaultValue={q.internal_notes ?? ""}
              onBlur={(e) => { if (e.target.value !== (q.internal_notes ?? "")) void updateHeader({ internal_notes: e.target.value }); }} />
          </Field>
        </CardContent>
      </Card>

      {/* Líneas */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Conceptos</CardTitle>
          {canEdit && (
            <div className="flex items-center gap-2">
              <Select onValueChange={(id) => addLine(products.find((p) => p.id === id))}>
                <SelectTrigger className="w-64"><SelectValue placeholder="Añadir desde catálogo…" /></SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.sku} — {p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" onClick={() => addLine()}>
                <Plus className="mr-2 size-4" /> Manual
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {items.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Sin conceptos. Añade al menos uno.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[280px]">Concepto</TableHead>
                    <TableHead className="w-20">Unidad</TableHead>
                    <TableHead className="w-24">Cant.</TableHead>
                    <TableHead className="w-32">P. unitario</TableHead>
                    <TableHead className="w-20">Desc. %</TableHead>
                    <TableHead className="w-20">IVA %</TableHead>
                    <TableHead className="w-32 text-right">Total</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((it) => (
                    <TableRow key={it.id}>
                      <TableCell>
                        <Input disabled={!canEdit} value={it.name}
                          onChange={(e) => setItems((arr) => arr.map((x) => x.id === it.id ? { ...x, name: e.target.value } : x))}
                          onBlur={(e) => updateLine(it.id, { name: e.target.value })} />
                        {it.sku && <p className="mt-1 font-mono text-[11px] text-muted-foreground">{it.sku}</p>}
                      </TableCell>
                      <TableCell>
                        <Input disabled={!canEdit} value={it.unit}
                          onChange={(e) => setItems((arr) => arr.map((x) => x.id === it.id ? { ...x, unit: e.target.value } : x))}
                          onBlur={(e) => updateLine(it.id, { unit: e.target.value })} />
                      </TableCell>
                      <TableCell>
                        <Input disabled={!canEdit} type="number" step="0.01" value={Number(it.quantity)}
                          onChange={(e) => setItems((arr) => arr.map((x) => x.id === it.id ? { ...x, quantity: Number(e.target.value) } : x))}
                          onBlur={(e) => updateLine(it.id, { quantity: Number(e.target.value) })} />
                      </TableCell>
                      <TableCell>
                        <Input disabled={!canEdit} type="number" step="0.0001" value={Number(it.unit_price)}
                          onChange={(e) => setItems((arr) => arr.map((x) => x.id === it.id ? { ...x, unit_price: Number(e.target.value) } : x))}
                          onBlur={(e) => updateLine(it.id, { unit_price: Number(e.target.value) })} />
                      </TableCell>
                      <TableCell>
                        <Input disabled={!canEdit} type="number" step="0.01" value={Number(it.discount_pct)}
                          onChange={(e) => setItems((arr) => arr.map((x) => x.id === it.id ? { ...x, discount_pct: Number(e.target.value) } : x))}
                          onBlur={(e) => updateLine(it.id, { discount_pct: Number(e.target.value) })} />
                      </TableCell>
                      <TableCell>
                        <Input disabled={!canEdit} type="number" step="0.01" value={Number(it.tax_rate)}
                          onChange={(e) => setItems((arr) => arr.map((x) => x.id === it.id ? { ...x, tax_rate: Number(e.target.value) } : x))}
                          onBlur={(e) => updateLine(it.id, { tax_rate: Number(e.target.value) })} />
                      </TableCell>
                      <TableCell className="text-right font-medium">{formatMoney(it.total, q.currency)}</TableCell>
                      <TableCell>
                        {canEdit && (
                          <Button variant="ghost" size="icon" onClick={() => removeLine(it.id)}>
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <Totals q={q} />
        </CardContent>
      </Card>

      <HistoryCard quotationId={q.id} />
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={"space-y-1.5 " + (className ?? "")}>
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function Totals({ q }: { q: Quotation }) {
  return (
    <div className="ml-auto w-full max-w-sm space-y-1.5 rounded-md border bg-muted/30 p-4 text-sm">
      <Row label="Subtotal" value={formatMoney(q.subtotal, q.currency)} />
      {Number(q.discount_amount) > 0 && (
        <Row label={`Descuento (${Number(q.discount_pct)}%)`} value={`- ${formatMoney(q.discount_amount, q.currency)}`} />
      )}
      <Row label="Impuestos" value={formatMoney(q.tax_amount, q.currency)} />
      <div className="my-2 border-t" />
      <Row label="Total" value={formatMoney(q.total, q.currency)} strong />
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={"flex items-center justify-between " + (strong ? "text-base font-semibold" : "")}>
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}

function PdfButton({ quotationId }: { quotationId: string }) {
  const gen = useServerFn(generateQuotationPdf);
  const [loading, setLoading] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        try {
          const res = await gen({ data: { quotationId } });
          window.open(res.signedUrl, "_blank", "noopener");
          toast.success("PDF generado");
        } catch (e) {
          toast.error((e as Error).message);
        } finally {
          setLoading(false);
        }
      }}
    >
      {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <FileDown className="mr-2 size-4" />}
      PDF
    </Button>
  );
}

function DuplicateButton({ quotationId, onDone }: { quotationId: string; onDone: (id: string) => void }) {
  const [loading, setLoading] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        try {
          const newId = await duplicateQuotation(quotationId);
          toast.success("Cotización duplicada");
          onDone(newId);
        } catch (e) {
          toast.error((e as Error).message);
        } finally {
          setLoading(false);
        }
      }}
    >
      {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Copy className="mr-2 size-4" />}
      Duplicar
    </Button>
  );
}

function ShareDialog({ tenantId, quotationId }: { tenantId: string; quotationId: string }) {
  const [open, setOpen] = useState(false);
  const [tokens, setTokens] = useState<QuotationPublicToken[]>([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    setTokens(await listPublicTokens(quotationId));
  }, [quotationId]);

  useEffect(() => { if (open) reload(); }, [open, reload]);

  const create = async () => {
    setLoading(true);
    try {
      await createPublicToken(tenantId, quotationId, 30);
      toast.success("Enlace creado (válido 30 días)");
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setLoading(false); }
  };

  const revoke = async (id: string) => {
    await revokePublicToken(id);
    toast.success("Enlace revocado");
    await reload();
  };

  const active = tokens.filter((t) => !t.revoked_at);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm"><Share2 className="mr-2 size-4" /> Compartir</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Compartir cotización</DialogTitle>
          <DialogDescription>
            Genera un enlace público para que tu cliente vea y descargue la cotización sin necesidad de cuenta.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Button onClick={create} disabled={loading} className="w-full">
            {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Link2 className="mr-2 size-4" />}
            Crear nuevo enlace (30 días)
          </Button>

          <div className="space-y-2">
            {active.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Sin enlaces activos.</p>
            ) : active.map((t) => {
              const url = publicQuotationUrl(t.token);
              return (
                <div key={t.id} className="space-y-1 rounded-md border p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <Input readOnly value={url} className="font-mono text-xs" />
                    <Button size="sm" variant="outline" onClick={() => {
                      navigator.clipboard.writeText(url);
                      toast.success("Enlace copiado");
                    }}>Copiar</Button>
                    <Button size="sm" variant="ghost" onClick={() => revoke(t.id)}>Revocar</Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t.view_count} vistas · expira {t.expires_at ? new Date(t.expires_at).toLocaleDateString("es-MX") : "—"}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function HistoryCard({ quotationId }: { quotationId: string }) {
  const [versions, setVersions] = useState<QuotationVersion[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setVersions(await listQuotationVersions(quotationId));
    } finally { setLoading(false); }
  }, [quotationId]);

  useEffect(() => { reload(); }, [reload]);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2"><History className="size-4" /> Historial de versiones</CardTitle>
        <Button variant="outline" size="sm" onClick={async () => {
          try {
            const n = await snapshotQuotationVersion(quotationId, "Snapshot manual");
            toast.success(`Versión v${n} guardada`);
            await reload();
          } catch (e) { toast.error((e as Error).message); }
        }}>Guardar versión</Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Cargando…</p>
        ) : versions.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Sin versiones guardadas. Se crean automáticamente al marcar como enviada.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Ver.</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead className="text-right">Fecha</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {versions.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-mono">v{v.version_number}</TableCell>
                  <TableCell className="text-sm">{v.reason ?? "—"}</TableCell>
                  <TableCell className="text-right text-sm text-muted-foreground">
                    {new Date(v.created_at).toLocaleString("es-MX")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function ConvertToOrderButton({
  quotationId,
  onDone,
}: {
  quotationId: string;
  onDone: (orderId: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  return (
    <Button
      size="sm"
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        try {
          const orderId = await convertQuotationToOrder(quotationId);
          toast.success("Orden de venta creada");
          onDone(orderId);
        } catch (e) {
          toast.error((e as Error).message);
        } finally {
          setLoading(false);
        }
      }}
    >
      {loading ? (
        <Loader2 className="mr-2 size-4 animate-spin" />
      ) : (
        <ShoppingCart className="mr-2 size-4" />
      )}
      Convertir a orden
    </Button>
  );
}

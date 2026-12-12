import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { portalRequestSchema, type PortalData } from "@/lib/portal";
import { submitPortalRequest } from "@/lib/portal.functions";

export function PortalRequestForm({ token, products, currency, quantities, onChange, onDone }: {
  token: string;
  products: PortalData["products"];
  currency: string;
  quantities: Record<string, number>;
  onChange: (id: string, quantity: number) => void;
  onDone: () => Promise<unknown>;
}) {
  const [note, setNote] = useState("");
  const [validationError, setValidationError] = useState("");
  const submit = useServerFn(submitPortalRequest);
  const selected = products.filter((p) => p.id in quantities);
  const money = (value: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(value);
  const mutation = useMutation({
    mutationFn: (items: { product_id: string; quantity: number }[]) => submit({ data: { token, items, note } }),
    onSuccess: () => {
      for (const p of selected) onChange(p.id, 0);
      setNote("");
      void onDone();
    },
  });
  return <form className="max-w-3xl space-y-6 py-4" onSubmit={(event) => {
    event.preventDefault();
    const items = selected.map((p) => ({ product_id: p.id, quantity: quantities[p.id] }));
    const parsed = portalRequestSchema.safeParse({ token, items, note });
    if (!parsed.success) { setValidationError(parsed.error.issues[0]?.message ?? "Revisa las cantidades."); return; }
    setValidationError("");
    mutation.mutate(parsed.data.items);
  }}>
    <h2 className="text-xl font-semibold">Solicitar resurtido</h2>
    {mutation.isSuccess && <div role="status" className="flex items-start gap-3 border-l-2 border-success bg-success/5 p-4">
      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
      <div><p className="font-semibold">Solicitud recibida: {mutation.data.folio}</p><p className="mt-1 text-sm text-muted-foreground">Tu asesor revisará los productos y confirmará la cotización.</p></div>
    </div>}
    <label className="block space-y-2 text-sm font-medium">Agregar producto
      <select aria-label="Agregar producto a la solicitud" value="" disabled={mutation.isPending} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" onChange={(event) => { if (event.target.value) onChange(event.target.value, 1); }}>
        <option value="">Selecciona un artículo…</option>
        {products.filter((p) => !(p.id in quantities)).map((p) => <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}
      </select>
    </label>
    {selected.length === 0 ? <p className="border-y py-8 text-center text-sm text-muted-foreground">Sin artículos seleccionados.</p> : <div className="divide-y border-y">
      {selected.map((p) => <div key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-3 py-4 sm:grid-cols-[1fr_120px_120px_36px]">
        <div className="min-w-0"><p className="break-words text-sm font-medium">{p.name}</p><p className="text-xs text-muted-foreground">{p.sku} · {money(p.price)} / {p.unit}</p>{!p.available && <p className="mt-1 text-xs text-warning-foreground">Disponibilidad por confirmar</p>}</div>
        <label className="flex items-center gap-2 text-sm"><span className="sr-only">Cantidad de {p.name}</span><Input aria-label={`Cantidad de ${p.name}`} className="w-24" type="number" min="0.001" max="1000000" step="any" value={Number.isNaN(quantities[p.id]) ? "" : quantities[p.id]} disabled={mutation.isPending} onChange={(event) => onChange(p.id, event.target.value === "" ? NaN : Number(event.target.value))} /></label>
        <p className="text-sm font-medium sm:text-right">{money(p.price * (quantities[p.id] || 0))}</p>
        <Button type="button" variant="ghost" size="icon" title={`Quitar ${p.name}`} aria-label={`Quitar ${p.name}`} disabled={mutation.isPending} onClick={() => onChange(p.id, 0)}><Trash2 /></Button>
      </div>)}
    </div>}
    <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">Importe estimado antes de impuestos</span><strong>{money(selected.reduce((sum, p) => sum + p.price * (quantities[p.id] || 0), 0))}</strong></div>
    <label className="block space-y-2 text-sm font-medium">Comentarios
      <Textarea aria-label="Comentarios de la solicitud" value={note} maxLength={1000} rows={3} disabled={mutation.isPending} onChange={(event) => setNote(event.target.value)} />
    </label>
    {(validationError || mutation.isError) && <p role="alert" className="text-sm text-destructive">{validationError || (mutation.error instanceof Error ? mutation.error.message : "No se pudo enviar. Intenta nuevamente.")}</p>}
    <Button type="submit" disabled={mutation.isPending || selected.length === 0}>{mutation.isPending ? <Loader2 className="motion-safe:animate-spin" /> : <Send />} Enviar solicitud</Button>
  </form>;
}
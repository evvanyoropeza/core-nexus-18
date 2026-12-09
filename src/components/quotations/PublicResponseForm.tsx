import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, MessageSquare, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { publicResponseSchema } from "@/lib/commercial-terms";
import { respondPublicQuotation } from "@/lib/quotations.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function PublicResponseForm({ token, adjustmentsRequested, onDone }: { token: string; adjustmentsRequested: boolean; onDone: () => Promise<unknown> }) {
  const respond = useServerFn(respondPublicQuotation);
  const [action, setAction] = useState<"accepted" | "adjustment" | null>(null);
  const [name, setName] = useState(""); const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false); const [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = publicResponseSchema.safeParse({ token, action, name, note });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Datos inválidos"); return; }
    if (action === "accepted" && !confirmed) return;
    setSaving(true);
    try { await respond({ data: parsed.data }); await onDone(); setAction(null); toast.success(action === "accepted" ? "Cotización aceptada" : "Solicitud de ajustes enviada"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo enviar la respuesta"); }
    finally { setSaving(false); }
  };
  return <>
    <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
      <Button variant="outline" disabled={adjustmentsRequested} onClick={() => { setAction("adjustment"); setNote(""); }}><MessageSquare />Solicitar ajustes</Button>
      <Button onClick={() => { setAction("accepted"); setConfirmed(false); setNote(""); }}><CheckCircle2 />Aceptar cotización</Button>
    </div>
    <Dialog open={action !== null} onOpenChange={(open) => { if (!open && !saving) setAction(null); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{action === "accepted" ? "Aceptar cotización" : "Solicitar ajustes"}</DialogTitle><DialogDescription>{action === "accepted" ? "Confirma los precios y condiciones de esta cotización." : "Tu solicitud se enviará a la empresa que emitió la cotización."}</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="response-name">Nombre de quien autoriza *</Label><Input id="response-name" required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="response-note">{action === "adjustment" ? "Ajustes solicitados *" : "Observaciones (opcional)"}</Label><Textarea id="response-note" required={action === "adjustment"} minLength={action === "adjustment" ? 5 : 0} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} rows={4} /></div>
          {action === "accepted" && <div className="flex items-start gap-2"><Checkbox id="response-confirm" checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} /><Label htmlFor="response-confirm" className="text-sm leading-relaxed">Acepto los precios, conceptos y condiciones de esta cotización.</Label></div>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => setAction(null)}>Cancelar</Button><Button type="submit" disabled={saving || (action === "accepted" && !confirmed)}>{saving && <Loader2 className="animate-spin" />}{action === "accepted" ? "Confirmar aceptación" : "Enviar solicitud"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}

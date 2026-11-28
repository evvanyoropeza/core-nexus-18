import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { companySchema } from "@/lib/companies";

export function CreateCompanyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [fiscalId, setFiscalId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  const submitting = useRef(false);

  const changeOpen = (next: boolean) => {
    if (submitting.current) return;
    if (!next) {
      setName("");
      setFiscalId("");
      setError(null);
      requestId.current = null;
    }
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current) return;
    const parsed = companySchema.safeParse({ name, fiscalId });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revisa los datos de la empresa");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError(null);
    requestId.current ??= crypto.randomUUID();
    try {
      const { error: creationError } = await supabase.rpc("create_company", {
        _name: parsed.data.name,
        _fiscal_id: parsed.data.fiscalId,
        _request_id: requestId.current,
      });
      if (creationError) throw new Error(creationError.message);
      await queryClient.cancelQueries();
      queryClient.clear();
      await refresh();
      await navigate({ to: "/dashboard" });
      toast.success("Empresa creada. Ya estás trabajando en ella.");
      submitting.current = false;
      changeOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo crear la empresa. Inténtalo de nuevo.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md" onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }} onPointerDownOutside={(event) => { if (busy) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>Nueva empresa</DialogTitle>
          <DialogDescription>Serás su administrador y propietario. Los clientes, productos y documentos de tus otras empresas no se copiarán.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="company-name">Nombre de la empresa</Label>
            <Input id="company-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required disabled={busy} autoComplete="organization" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="company-fiscal-id">RFC / identificador fiscal (opcional)</Label>
            <Input id="company-fiscal-id" value={fiscalId} onChange={(event) => setFiscalId(event.target.value)} maxLength={30} disabled={busy} />
          </div>
          <p className="text-sm text-muted-foreground">Incluye el periodo de prueba Comercial de 30 días, igual que una cuenta nueva.</p>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => changeOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Building2 className="size-4" />}
              {busy ? "Creando…" : "Crear empresa"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
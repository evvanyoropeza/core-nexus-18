import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Copy, Link2, Loader2, Ban } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { logAudit } from "@/lib/auth";

export function PortalLinkButton({ tenantId, customerId, userId }: { tenantId: string; customerId: string; userId: string }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const key = ["portal-token", customerId];
  const { data: token } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data } = await supabase.from("customer_portal_tokens").select("id, token")
        .eq("customer_id", customerId).is("revoked_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
      return data;
    },
  });
  const url = token ? `${window.location.origin}/portal/${token.token}` : "";

  const create = async () => {
    setBusy(true);
    const { error } = await supabase.from("customer_portal_tokens").insert({ tenant_id: tenantId, customer_id: customerId, created_by: userId });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await logAudit({ tenantId, action: "customer.portal_link_created", entityType: "customer", entityId: customerId, metadata: {} });
    qc.invalidateQueries({ queryKey: key });
  };
  const revoke = async () => {
    if (!token) return;
    setBusy(true);
    const { error } = await supabase.from("customer_portal_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", token.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await logAudit({ tenantId, action: "customer.portal_link_revoked", entityType: "customer", entityId: customerId, metadata: {} });
    toast.success("Enlace revocado");
    qc.invalidateQueries({ queryKey: key });
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm"><Link2 className="size-4" /> Portal B2B</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Portal de autoservicio</DialogTitle>
          <DialogDescription>
            Comparte este enlace privado con tu cliente. Verá sus pedidos, cotizaciones y el catálogo con su precio pactado, y podrá solicitar resurtido.
          </DialogDescription>
        </DialogHeader>
        {token ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input readOnly value={url} aria-label="Enlace del portal" />
              <Button onClick={() => { void navigator.clipboard.writeText(url); toast.success("Enlace copiado"); }}>
                <Copy className="size-4" /> Copiar
              </Button>
            </div>
            <Button variant="ghost" size="sm" className="text-destructive" onClick={revoke} disabled={busy}>
              <Ban className="size-4" /> Revocar enlace
            </Button>
          </div>
        ) : (
          <Button onClick={create} disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" />} Generar enlace del portal
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

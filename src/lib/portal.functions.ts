import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { portalRequestSchema, portalTokenSchema, type PortalData } from "./portal";

export const fetchCustomerPortal = createServerFn({ method: "POST" })
  .inputValidator((d) => portalTokenSchema.parse(d))
  .handler(async ({ data }): Promise<PortalData | { ok: false }> => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: res, error } = await supabaseAdmin.rpc("get_customer_portal", { _token: data.token });
    if (error) { console.error("portal", error); return { ok: false }; }
    const portal = (res ?? { ok: false }) as unknown as PortalData | { ok: false };
    if (!portal.ok) return { ok: false };
    // The RPC has already verified this customer's capability token.
    const { data: link, error: linkError } = await supabaseAdmin.from("customer_portal_tokens")
      .select("tenant_id,customer_id").eq("token", data.token).is("revoked_at", null).maybeSingle();
    if (linkError || !link) return { ok: false };
    const [settings, quotations] = await Promise.all([
      supabaseAdmin.from("organization_settings").select("currency").eq("tenant_id", link.tenant_id).maybeSingle(),
      supabaseAdmin.from("quotations").select("id,valid_until").eq("tenant_id", link.tenant_id)
        .eq("customer_id", link.customer_id).order("created_at", { ascending: false }).limit(1000),
    ]);
    if (settings.error || quotations.error) throw new Error("No se pudo cargar el portal. Intenta nuevamente.");
    return { ...portal, currency: settings.data?.currency ?? "MXN", quotations: portal.quotations.map((q) => ({
      ...q, valid_until: quotations.data?.find((row) => row.id === q.id)?.valid_until ?? null,
    })) };
  });

export const submitPortalRequest = createServerFn({ method: "POST" })
  .inputValidator((d) => portalRequestSchema.parse(d))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: folio, error } = await supabaseAdmin.rpc("submit_portal_request", {
      _token: data.token, _items: data.items, _note: data.note,
    });
    if (error) throw new Error(error.message);
    return { folio: String(folio) };
  });

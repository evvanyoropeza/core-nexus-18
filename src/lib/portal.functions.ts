import { createServerFn } from "@tanstack/react-start";
import { portalRequestSchema, portalTokenSchema, type PortalData } from "./portal";

export const fetchCustomerPortal = createServerFn({ method: "POST" })
  .inputValidator((d) => portalTokenSchema.parse(d))
  .handler(async ({ data }): Promise<PortalData | { ok: false }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: res, error } = await supabaseAdmin.rpc("get_customer_portal", { _token: data.token });
    if (error) { console.error("portal", error); return { ok: false }; }
    return (res ?? { ok: false }) as unknown as PortalData | { ok: false };
  });

export const submitPortalRequest = createServerFn({ method: "POST" })
  .inputValidator((d) => portalRequestSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: folio, error } = await supabaseAdmin.rpc("submit_portal_request", {
      _token: data.token, _items: data.items, _note: data.note,
    });
    if (error) throw new Error(error.message);
    return { folio: String(folio) };
  });

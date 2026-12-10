CREATE INDEX IF NOT EXISTS cpt_customer_id_idx ON public.customer_portal_tokens(customer_id);
DROP POLICY cpt_select_staff ON public.customer_portal_tokens;
DROP POLICY cpt_insert_staff ON public.customer_portal_tokens;
DROP POLICY cpt_update_staff ON public.customer_portal_tokens;
DROP POLICY cpt_delete_staff ON public.customer_portal_tokens;
CREATE POLICY cpt_select_staff ON public.customer_portal_tokens FOR SELECT TO authenticated
  USING (public.has_any_role((select auth.uid()), tenant_id, ARRAY['superadmin','admin','sales']::app_role[]));
CREATE POLICY cpt_insert_staff ON public.customer_portal_tokens FOR INSERT TO authenticated
  WITH CHECK (created_by = (select auth.uid()) AND public.has_any_role((select auth.uid()), tenant_id, ARRAY['superadmin','admin','sales']::app_role[])
    AND EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.tenant_id = customer_portal_tokens.tenant_id));
CREATE POLICY cpt_update_staff ON public.customer_portal_tokens FOR UPDATE TO authenticated
  USING (public.has_any_role((select auth.uid()), tenant_id, ARRAY['superadmin','admin','sales']::app_role[]))
  WITH CHECK (public.has_any_role((select auth.uid()), tenant_id, ARRAY['superadmin','admin','sales']::app_role[]));
CREATE POLICY cpt_delete_staff ON public.customer_portal_tokens FOR DELETE TO authenticated
  USING (public.has_any_role((select auth.uid()), tenant_id, ARRAY['superadmin','admin','sales']::app_role[]));
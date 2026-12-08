UPDATE public.subscriptions s SET plan_id = (SELECT id FROM public.plans WHERE code='operations')
 WHERE s.status='trial' AND s.plan_id = (SELECT id FROM public.plans WHERE code='commercial');

CREATE OR REPLACE FUNCTION public.create_company(_name text, _fiscal_id text, _request_id uuid)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_name text := btrim(COALESCE(_name, ''));
  v_fiscal text := NULLIF(upper(btrim(COALESCE(_fiscal_id, ''))), '');
  v_plan uuid;
  v_slug text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesión'; END IF;
  IF length(v_name) < 2 OR length(v_name) > 120 THEN RAISE EXCEPTION 'El nombre debe tener entre 2 y 120 caracteres'; END IF;
  IF length(v_fiscal) > 30 THEN RAISE EXCEPTION 'El identificador fiscal admite hasta 30 caracteres'; END IF;
  IF _request_id IS NULL THEN RAISE EXCEPTION 'Solicitud inválida'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_request_id::text, 0));
  IF EXISTS (SELECT 1 FROM public.tenants WHERE id = _request_id) THEN
    IF EXISTS (SELECT 1 FROM public.user_tenants WHERE tenant_id = _request_id AND user_id = v_user AND is_owner AND is_active) THEN
      UPDATE public.profiles SET current_tenant_id = _request_id WHERE id = v_user;
      RETURN _request_id;
    END IF;
    RAISE EXCEPTION 'Solicitud inválida';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user) THEN RAISE EXCEPTION 'No se encontró tu perfil'; END IF;
  SELECT id INTO v_plan FROM public.plans WHERE code = 'operations' AND is_active LIMIT 1;
  IF v_plan IS NULL THEN SELECT id INTO v_plan FROM public.plans WHERE code = 'commercial' AND is_active LIMIT 1; END IF;
  IF v_plan IS NULL THEN RAISE EXCEPTION 'No hay un plan inicial disponible'; END IF;
  v_slug := trim(both '-' from lower(regexp_replace(v_name, '[^a-zA-Z0-9]+', '-', 'g')));
  IF v_slug = '' THEN v_slug := 'empresa'; END IF;
  INSERT INTO public.tenants(id, name, slug, fiscal_id)
    VALUES (_request_id, v_name, v_slug || '-' || _request_id::text, v_fiscal);
  INSERT INTO public.organization_settings(tenant_id) VALUES (_request_id);
  INSERT INTO public.user_tenants(user_id, tenant_id, role, is_owner)
    VALUES (v_user, _request_id, 'admin', true);
  INSERT INTO public.subscriptions(tenant_id, plan_id, status, start_date, trial_end_date)
    VALUES (_request_id, v_plan, 'trial', CURRENT_DATE, CURRENT_DATE + INTERVAL '30 days');
  UPDATE public.profiles SET current_tenant_id = _request_id WHERE id = v_user;
  PERFORM public.log_audit_event(_request_id, 'tenant.created', 'tenant', _request_id::text, jsonb_build_object('name', v_name));
  RETURN _request_id;
END; $function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  new_tenant_id UUID; org_name TEXT; base_slug TEXT; final_slug TEXT; counter INT := 0; v_plan_id uuid;
BEGIN
  org_name := COALESCE(NEW.raw_user_meta_data->>'organization_name', 'Mi Empresa');
  base_slug := trim(both '-' from lower(regexp_replace(org_name, '[^a-zA-Z0-9]+', '-', 'g')));
  IF base_slug = '' THEN base_slug := 'empresa'; END IF;
  final_slug := base_slug;
  WHILE EXISTS (SELECT 1 FROM public.tenants WHERE slug = final_slug) LOOP
    counter := counter + 1; final_slug := base_slug || '-' || counter::text;
  END LOOP;
  INSERT INTO public.tenants (name, slug) VALUES (org_name, final_slug) RETURNING id INTO new_tenant_id;
  INSERT INTO public.organization_settings (tenant_id) VALUES (new_tenant_id);
  INSERT INTO public.profiles (id, full_name, current_tenant_id)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)), new_tenant_id);
  INSERT INTO public.user_tenants (user_id, tenant_id, role, is_owner) VALUES (NEW.id, new_tenant_id, 'admin', true);
  SELECT id INTO v_plan_id FROM public.plans WHERE code = 'operations' LIMIT 1;
  IF v_plan_id IS NULL THEN SELECT id INTO v_plan_id FROM public.plans WHERE code = 'commercial' LIMIT 1; END IF;
  IF v_plan_id IS NOT NULL THEN
    INSERT INTO public.subscriptions(tenant_id, plan_id, status, start_date, trial_end_date)
    VALUES (new_tenant_id, v_plan_id, 'trial', CURRENT_DATE, CURRENT_DATE + INTERVAL '30 days');
  END IF;
  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity_type, entity_id, metadata)
  VALUES (new_tenant_id, NEW.id, 'user.signup', 'user', NEW.id::text,
          jsonb_build_object('email', NEW.email, 'organization', org_name));
  RETURN NEW;
END; $function$;

DROP POLICY IF EXISTS "Authorized roles can insert stock movements" ON public.stock_movements;
CREATE POLICY "Authorized roles can insert stock movements" ON public.stock_movements
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(auth.uid(), tenant_id, ARRAY['superadmin','admin','operations','sales','warehouse']::app_role[])
    AND created_by = auth.uid()
  );

DROP POLICY IF EXISTS "tfo_manage_admin" ON public.tenant_feature_overrides;
CREATE POLICY "tfo_manage_admin" ON public.tenant_feature_overrides
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), tenant_id, ARRAY['superadmin','admin']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), tenant_id, ARRAY['superadmin','admin']::app_role[]));
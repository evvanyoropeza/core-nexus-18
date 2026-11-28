CREATE OR REPLACE FUNCTION public.create_company(_name text, _fiscal_id text, _request_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  SELECT id INTO v_plan FROM public.plans WHERE code = 'commercial' AND is_active LIMIT 1;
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
END; $$;
REVOKE ALL ON FUNCTION public.create_company(text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_company(text, text, uuid) TO authenticated;
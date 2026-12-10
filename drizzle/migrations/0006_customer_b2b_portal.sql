CREATE TABLE public.customer_portal_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(24), 'hex'),
  revoked_at timestamptz,
  last_viewed_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cpt_customer_idx ON public.customer_portal_tokens(tenant_id, customer_id);
ALTER TABLE public.customer_portal_tokens ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_portal_tokens TO authenticated;
GRANT ALL ON public.customer_portal_tokens TO service_role;
CREATE POLICY cpt_select_staff ON public.customer_portal_tokens FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), tenant_id, ARRAY['superadmin','admin','sales']::app_role[]));
CREATE POLICY cpt_insert_staff ON public.customer_portal_tokens FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.has_any_role(auth.uid(), tenant_id, ARRAY['superadmin','admin','sales']::app_role[])
    AND EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.tenant_id = customer_portal_tokens.tenant_id));
CREATE POLICY cpt_update_staff ON public.customer_portal_tokens FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), tenant_id, ARRAY['superadmin','admin','sales']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), tenant_id, ARRAY['superadmin','admin','sales']::app_role[]));
CREATE POLICY cpt_delete_staff ON public.customer_portal_tokens FOR DELETE TO authenticated
  USING (public.has_any_role(auth.uid(), tenant_id, ARRAY['superadmin','admin','sales']::app_role[]));

ALTER TABLE public.quotations ADD COLUMN IF NOT EXISTS portal_request boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.get_customer_portal(_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t record; c record; result jsonb;
BEGIN
  SELECT * INTO t FROM customer_portal_tokens WHERE token = _token AND revoked_at IS NULL;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false); END IF;
  SELECT * INTO c FROM customers WHERE id = t.customer_id AND tenant_id = t.tenant_id AND is_active;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false); END IF;
  UPDATE customer_portal_tokens SET last_viewed_at = now() WHERE id = t.id;
  SELECT jsonb_build_object(
    'ok', true,
    'tenant', (SELECT jsonb_build_object('name', name, 'logo_url', logo_url) FROM tenants WHERE id = t.tenant_id),
    'customer', jsonb_build_object('name', c.name, 'legal_name', c.legal_name, 'price_list', c.price_list,
        'commercial_discount_pct', c.commercial_discount_pct, 'credit_days', c.credit_days),
    'orders', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', o.id, 'folio', o.folio, 'status', o.status, 'issue_date', o.issue_date,
        'expected_delivery_date', o.expected_delivery_date, 'payment_due_date', o.payment_due_date, 'total', o.total, 'currency', o.currency,
        'ordered', (SELECT COALESCE(sum(quantity),0) FROM sales_order_items WHERE order_id = o.id),
        'fulfilled', (SELECT COALESCE(sum(quantity_fulfilled),0) FROM sales_order_items WHERE order_id = o.id)) ORDER BY o.created_at DESC)
        FROM sales_orders o WHERE o.customer_id = c.id AND o.tenant_id = t.tenant_id AND o.status <> 'draft'), '[]'::jsonb),
    'quotations', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', q.id, 'folio', q.folio, 'status', q.status, 'issue_date', q.issue_date,
        'total', q.total, 'currency', q.currency, 'portal_request', q.portal_request) ORDER BY q.created_at DESC)
        FROM quotations q WHERE q.customer_id = c.id AND q.tenant_id = t.tenant_id AND (q.status <> 'draft' OR q.portal_request)), '[]'::jsonb),
    'products', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'sku', p.sku, 'name', p.name, 'unit', p.unit,
        'list_price', p.list_price, 'price', round(p.list_price * (1 - c.commercial_discount_pct/100), 2),
        'available', p.type = 'service' OR p.stock_current > 0) ORDER BY p.name)
        FROM products p WHERE p.tenant_id = t.tenant_id AND p.is_active), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.submit_portal_request(_token text, _items jsonb, _note text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t record; c record; s record; v_folio text; v_qid uuid; it jsonb; p record; pos int := 0; n int := 0;
BEGIN
  SELECT * INTO t FROM customer_portal_tokens WHERE token = _token AND revoked_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Enlace inválido o revocado' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM customers WHERE id = t.customer_id AND tenant_id = t.tenant_id AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cliente no disponible' USING ERRCODE = '42501'; END IF;
  IF jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 OR jsonb_array_length(_items) > 100 THEN
    RAISE EXCEPTION 'Agrega entre 1 y 100 productos'; END IF;
  IF (SELECT count(*) FROM quotations WHERE customer_id = c.id AND portal_request AND created_at > now() - interval '1 minute') > 0 THEN
    RAISE EXCEPTION 'Espera un momento antes de enviar otra solicitud'; END IF;
  SELECT * INTO s FROM organization_settings WHERE tenant_id = t.tenant_id;
  v_folio := generate_quotation_folio(t.tenant_id);
  INSERT INTO quotations (tenant_id, folio, customer_id, customer_snapshot, status, currency, notes, created_by, portal_request)
  VALUES (t.tenant_id, v_folio, c.id,
    jsonb_build_object('name', c.name, 'legal_name', c.legal_name, 'tax_id', c.tax_id, 'email', c.email, 'phone', c.phone,
      'address_line1', c.address_line1, 'city', c.city, 'state', c.state, 'country', c.country, 'postal_code', c.postal_code),
    'draft', COALESCE(s.currency, 'MXN'),
    'Solicitud desde el portal B2B' || CASE WHEN length(trim(COALESCE(_note,''))) > 0 THEN ': ' || left(trim(_note), 1000) ELSE '' END,
    t.created_by, true)
  RETURNING id INTO v_qid;
  FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    SELECT * INTO p FROM products WHERE id = (it->>'product_id')::uuid AND tenant_id = t.tenant_id AND is_active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Producto no disponible'; END IF;
    IF (it->>'quantity')::numeric <= 0 OR (it->>'quantity')::numeric > 1000000 THEN RAISE EXCEPTION 'Cantidad inválida'; END IF;
    INSERT INTO quotation_items (tenant_id, quotation_id, product_id, sku, name, description, unit, quantity, unit_price, discount_pct, tax_rate, position)
    VALUES (t.tenant_id, v_qid, p.id, p.sku, p.name, p.description, p.unit, (it->>'quantity')::numeric, p.list_price,
      c.commercial_discount_pct, p.tax_rate, pos);
    pos := pos + 1; n := n + 1;
  END LOOP;
  INSERT INTO audit_logs (tenant_id, user_id, action, entity_type, entity_id, metadata)
  VALUES (t.tenant_id, NULL, 'quotation.portal_request', 'quotation', v_qid::text, jsonb_build_object('folio', v_folio, 'items', n));
  RETURN v_folio;
END; $$;

REVOKE ALL ON FUNCTION public.get_customer_portal(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_portal_request(text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_portal(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.submit_portal_request(text, jsonb, text) TO service_role;
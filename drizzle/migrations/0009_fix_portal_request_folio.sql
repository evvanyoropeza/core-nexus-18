CREATE OR REPLACE FUNCTION public.submit_portal_request(_token text, _items jsonb, _note text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t record; c record; s record; v_folio text; v_prefix text; v_next integer; v_qid uuid; it jsonb; p record; pos int := 0;
BEGIN
  SELECT * INTO t FROM customer_portal_tokens WHERE token = _token AND revoked_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Enlace inválido o revocado' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM tenants WHERE id = t.tenant_id AND is_active) THEN RAISE EXCEPTION 'Empresa no disponible'; END IF;
  SELECT * INTO c FROM customers WHERE id = t.customer_id AND tenant_id = t.tenant_id AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cliente no disponible' USING ERRCODE = '42501'; END IF;
  IF _items IS NULL OR jsonb_typeof(_items) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Agrega entre 1 y 100 productos'; END IF;
  IF jsonb_array_length(_items) = 0 OR jsonb_array_length(_items) > 100 THEN RAISE EXCEPTION 'Agrega entre 1 y 100 productos'; END IF;
  IF EXISTS (SELECT 1 FROM quotations WHERE tenant_id = t.tenant_id AND customer_id = c.id AND portal_request AND created_at > now() - interval '1 minute') THEN RAISE EXCEPTION 'Espera un momento antes de enviar otra solicitud'; END IF;
  SELECT * INTO s FROM organization_settings WHERE tenant_id = t.tenant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Configuración de empresa no disponible'; END IF;
  -- The verified capability token authorizes this tenant only. Do not weaken the internal folio RPC's membership check.
  UPDATE organization_settings SET folio_next = folio_next + 1 WHERE tenant_id = t.tenant_id RETURNING folio_prefix, folio_next - 1 INTO v_prefix, v_next;
  v_folio := v_prefix || '-' || LPAD(v_next::text, 5, '0');
  INSERT INTO quotations (tenant_id, folio, customer_id, customer_snapshot, status, currency, notes, created_by, portal_request)
  VALUES (t.tenant_id, v_folio, c.id, jsonb_build_object('name', c.name, 'legal_name', c.legal_name, 'tax_id', c.tax_id, 'email', c.email, 'phone', c.phone, 'address_line1', c.address_line1, 'city', c.city, 'state', c.state, 'country', c.country, 'postal_code', c.postal_code), 'draft', COALESCE(s.currency, 'MXN'), 'Solicitud desde el portal B2B' || CASE WHEN length(trim(COALESCE(_note,''))) > 0 THEN ': ' || left(trim(_note),1000) ELSE '' END, t.created_by, true) RETURNING id INTO v_qid;
  FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    SELECT * INTO p FROM products WHERE id = (it->>'product_id')::uuid AND tenant_id = t.tenant_id AND is_active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Producto no disponible'; END IF;
    IF (it->>'quantity') IS NULL OR (it->>'quantity')::numeric <= 0 OR (it->>'quantity')::numeric > 1000000 OR (it->>'quantity')::numeric::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Cantidad inválida'; END IF;
    -- initialize_commercial_terms snapshots the customer's discount on the header; do not apply it again on each line.
    INSERT INTO quotation_items (tenant_id, quotation_id, product_id, sku, name, description, unit, quantity, unit_price, discount_pct, tax_rate, position)
    VALUES (t.tenant_id, v_qid, p.id, p.sku, p.name, p.description, p.unit, (it->>'quantity')::numeric, p.list_price, 0, p.tax_rate, pos);
    pos := pos + 1;
  END LOOP;
  INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,metadata) VALUES (t.tenant_id,NULL,'quotation.portal_request','quotation',v_qid::text,jsonb_build_object('folio',v_folio,'items',pos));
  RETURN v_folio;
END; $$;
REVOKE ALL ON FUNCTION public.submit_portal_request(text,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_portal_request(text,jsonb,text) TO service_role;
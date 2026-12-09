ALTER TABLE public.customers ADD COLUMN price_list text NOT NULL DEFAULT 'public' CHECK (price_list IN ('public','wholesale','distributor')), ADD COLUMN commercial_discount_pct numeric NOT NULL DEFAULT 0 CHECK (commercial_discount_pct BETWEEN 0 AND 100);
ALTER TABLE public.quotations ADD COLUMN price_list text NOT NULL DEFAULT 'public' CHECK (price_list IN ('public','wholesale','distributor')), ADD COLUMN credit_days integer NOT NULL DEFAULT 0 CHECK (credit_days BETWEEN 0 AND 365), ADD COLUMN public_response text CHECK (public_response IN ('accepted','adjustment')), ADD COLUMN public_response_name text, ADD COLUMN public_response_note text, ADD COLUMN public_response_at timestamptz;
ALTER TABLE public.sales_orders ADD COLUMN price_list text NOT NULL DEFAULT 'public' CHECK (price_list IN ('public','wholesale','distributor')), ADD COLUMN credit_days integer NOT NULL DEFAULT 0 CHECK (credit_days BETWEEN 0 AND 365), ADD COLUMN payment_due_date date;
CREATE FUNCTION public.initialize_commercial_terms() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.customers%ROWTYPE; q public.quotations%ROWTYPE;
BEGIN
IF TG_TABLE_NAME='quotations' THEN
 SELECT * INTO c FROM public.customers WHERE id=NEW.customer_id AND tenant_id=NEW.tenant_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cliente no disponible en esta empresa'; END IF;
 NEW.price_list := c.price_list; NEW.credit_days := c.credit_days;
 IF NEW.discount_pct=0 THEN NEW.discount_pct := c.commercial_discount_pct; END IF;
 IF NEW.payment_terms IS NULL THEN NEW.payment_terms := CASE WHEN c.credit_days=0 THEN 'Contado' ELSE 'Crédito '||c.credit_days||' días' END; END IF;
ELSIF NEW.quotation_id IS NOT NULL THEN
 SELECT * INTO q FROM public.quotations WHERE id=NEW.quotation_id AND tenant_id=NEW.tenant_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cotización no disponible en esta empresa'; END IF;
 NEW.credit_days := q.credit_days; NEW.price_list := q.price_list;
END IF;
IF TG_TABLE_NAME='sales_orders' THEN NEW.payment_due_date := NEW.issue_date + NEW.credit_days; END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.initialize_commercial_terms() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER quotation_commercial_terms BEFORE INSERT ON public.quotations FOR EACH ROW EXECUTE FUNCTION public.initialize_commercial_terms();
CREATE TRIGGER order_commercial_terms BEFORE INSERT ON public.sales_orders FOR EACH ROW EXECUTE FUNCTION public.initialize_commercial_terms();
CREATE FUNCTION public.refresh_payment_due_date() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.payment_due_date := NEW.issue_date + NEW.credit_days; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.refresh_payment_due_date() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER order_payment_due_date BEFORE UPDATE OF issue_date, credit_days ON public.sales_orders FOR EACH ROW EXECUTE FUNCTION public.refresh_payment_due_date();
CREATE FUNCTION public.respond_public_quotation(_token text, _action text, _name text, _note text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.quotation_public_tokens%ROWTYPE; q public.quotations%ROWTYPE; m numeric;
BEGIN
 IF _action NOT IN ('accepted','adjustment') OR _action IS NULL OR length(btrim(coalesce(_name,''))) NOT BETWEEN 2 AND 120 OR length(coalesce(_note,''))>2000 THEN RAISE EXCEPTION 'Respuesta inválida'; END IF;
 IF _action='adjustment' AND length(btrim(coalesce(_note,'')))<5 THEN RAISE EXCEPTION 'Describe los ajustes solicitados'; END IF;
 SELECT * INTO t FROM public.quotation_public_tokens WHERE token=_token FOR UPDATE;
 IF NOT FOUND OR t.revoked_at IS NOT NULL OR (t.expires_at IS NOT NULL AND t.expires_at<=now()) THEN RAISE EXCEPTION 'Enlace inválido o vencido'; END IF;
 SELECT * INTO q FROM public.quotations WHERE id=t.quotation_id AND tenant_id=t.tenant_id FOR UPDATE;
 IF NOT FOUND OR q.status<>'sent' OR (q.valid_until IS NOT NULL AND q.valid_until<CURRENT_DATE) OR NOT EXISTS(SELECT 1 FROM public.tenants WHERE id=q.tenant_id AND is_active) THEN RAISE EXCEPTION 'Esta cotización ya no admite respuestas'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.quotation_items WHERE quotation_id=q.id) THEN RAISE EXCEPTION 'Cotización sin conceptos'; END IF;
 m := public.quotation_max_discount(q.id);
 IF m>15 AND (q.approval_status<>'approved' OR coalesce(q.approved_discount_pct,0)<m) THEN RAISE EXCEPTION 'Cotización pendiente de autorización'; END IF;
 IF q.public_response='adjustment' AND _action='adjustment' THEN RAISE EXCEPTION 'Ya recibimos tu solicitud de ajustes'; END IF;
 UPDATE public.quotations SET public_response=_action, public_response_name=btrim(_name), public_response_note=btrim(coalesce(_note,'')), public_response_at=now(), status=CASE WHEN _action='accepted' THEN 'accepted'::public.quotation_status ELSE status END, decided_at=CASE WHEN _action='accepted' THEN now() ELSE decided_at END WHERE id=q.id;
 INSERT INTO public.audit_logs(tenant_id,action,entity_type,entity_id,metadata) VALUES(q.tenant_id,'quotation.public_'||_action,'quotation',q.id::text,jsonb_build_object('name',btrim(_name),'note',btrim(coalesce(_note,'')),'folio',q.folio));
 RETURN q.id;
END $$;
REVOKE ALL ON FUNCTION public.respond_public_quotation(text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.respond_public_quotation(text,text,text,text) TO service_role;
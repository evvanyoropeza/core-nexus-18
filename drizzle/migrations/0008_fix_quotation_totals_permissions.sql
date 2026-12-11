ALTER FUNCTION public.quotation_header_refresh() SECURITY DEFINER;
ALTER FUNCTION public.quotation_item_refresh_header() SECURITY DEFINER;
ALTER FUNCTION public.order_header_refresh() SECURITY DEFINER;
ALTER FUNCTION public.order_item_refresh_header() SECURITY DEFINER;
REVOKE EXECUTE ON FUNCTION public.quotation_header_refresh(), public.quotation_item_refresh_header(), public.order_header_refresh(), public.order_item_refresh_header() FROM PUBLIC, anon, authenticated;
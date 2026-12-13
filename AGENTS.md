# Architecture rules

- Derive inventory warning states through the browser-safe stock-alerts helper from persisted product levels; reuse it in the catalog, kardex and notification center to keep thresholds consistent without external services.
- Derive actionable notifications from existing tenant-scoped records and store only per-user event read receipts; this avoids duplicate event history and automatically removes resolved alerts.
- Scope notification queries by user, tenant and role, and own one uniquely named Realtime channel inside an effect with cleanup; this prevents cross-company cache reuse and leaked subscriptions.
- Create additional companies through an authenticated, atomic database RPC using a retry-stable request ID; it initializes owner membership, settings and the same initial subscription as signup without copying tenant data, avoiding partial or duplicate companies.
- Snapshot customer commercial terms on quotation creation and inherit them into orders through database triggers; later customer edits must not rewrite existing commercial documents.
- Process public quotation responses in an atomic, service-only token RPC with expiry, status and discount checks; project only public-safe fields from the viewer.
- Load the customer portal through its service-only token RPC, keep token responses uncached, and submit requests through the existing atomic RPC; this preserves tenant isolation and commercial approval rules.
- Reserve portal quotation folios inside the token-validated transaction and snapshot commercial discounts only on the header; this avoids requiring a customer session and applying discounts twice.
- Normalize company logos to bounded PNG/JPEG data URLs in the browser and embed those bytes in PDFs without fetching remote URLs server-side; this prevents server-side request forgery and preserves offline document branding.

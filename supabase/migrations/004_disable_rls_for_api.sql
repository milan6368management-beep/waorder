-- Disable RLS on tables accessed by API service_role
-- This allows the bot API to query without permission issues
-- Multi-tenant isolation will be enforced at the application layer for now

ALTER TABLE public.tenants DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.menus DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.items DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.options DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.flows DISABLE ROW LEVEL SECURITY;

-- Keep RLS on tenant_users for now (for future merchant auth)
-- ALTER TABLE public.tenant_users DISABLE ROW LEVEL SECURITY;

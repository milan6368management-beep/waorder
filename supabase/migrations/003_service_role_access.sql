-- Service role policies for bot API access
-- These policies allow the service_role (used by API routes) to perform full CRUD operations

-- Service role full access to all tables
create policy "service_role_all_tenants" on tenants for all using (auth.role() = 'service_role');
create policy "service_role_all_menus" on menus for all using (auth.role() = 'service_role');
create policy "service_role_all_categories" on categories for all using (auth.role() = 'service_role');
create policy "service_role_all_items" on items for all using (auth.role() = 'service_role');
create policy "service_role_all_options" on options for all using (auth.role() = 'service_role');
create policy "service_role_all_sessions" on sessions for all using (auth.role() = 'service_role');
create policy "service_role_all_orders" on orders for all using (auth.role() = 'service_role');
create policy "service_role_all_flows" on flows for all using (auth.role() = 'service_role');
create policy "service_role_all_tenant_users" on tenant_users for all using (auth.role() = 'service_role');

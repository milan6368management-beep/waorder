-- Allow service_role (bot) to read and write public data
-- Service role has unlimited access by design, but explicit policies help with clarity

-- Fix: tenants table - public read for service role to list tenants
create policy "service_role_full_access" on tenants
  for all using (auth.role() = 'service_role');

-- Fix: all other tables - service role full access for bot operations
create policy "service_role_full_access" on menus
  for all using (auth.role() = 'service_role');

create policy "service_role_full_access" on categories
  for all using (auth.role() = 'service_role');

create policy "service_role_full_access" on items
  for all using (auth.role() = 'service_role');

create policy "service_role_full_access" on options
  for all using (auth.role() = 'service_role');

create policy "service_role_full_access" on sessions
  for all using (auth.role() = 'service_role');

create policy "service_role_full_access" on orders
  for all using (auth.role() = 'service_role');

create policy "service_role_full_access" on flows
  for all using (auth.role() = 'service_role');

create policy "service_role_full_access" on tenant_users
  for all using (auth.role() = 'service_role');

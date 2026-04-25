-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Tenants (one per merchant)
create table tenants (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  slug text unique not null,
  whatsapp_number text not null,
  phone_support text not null,
  delivery_enabled boolean not null default false,
  uber_direct_enabled boolean not null default false,
  active boolean not null default true,
  plan text not null default 'starter' check (plan in ('starter', 'pro')),
  commission_rate numeric(4,3) not null default 0.015,
  created_at timestamptz not null default now()
);

-- Menus
create table menus (
  id uuid primary key default uuid_generate_v4(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  active boolean not null default true,
  valid_hours_start time,
  valid_hours_end time
);

-- Categories
create table categories (
  id uuid primary key default uuid_generate_v4(),
  menu_id uuid not null references menus(id) on delete cascade,
  tenant_id uuid not null references tenants(id) on delete cascade,
  name_fr text not null,
  name_de text not null default '',
  position integer not null default 0,
  active boolean not null default true
);

-- Items
create table items (
  id uuid primary key default uuid_generate_v4(),
  category_id uuid not null references categories(id) on delete cascade,
  tenant_id uuid not null references tenants(id) on delete cascade,
  name_fr text not null,
  name_de text not null default '',
  description_fr text not null default '',
  description_de text not null default '',
  price_chf numeric(10,2) not null,
  available boolean not null default true,
  position integer not null default 0
);

-- Options (supplements)
create table options (
  id uuid primary key default uuid_generate_v4(),
  item_id uuid not null references items(id) on delete cascade,
  tenant_id uuid not null references tenants(id) on delete cascade,
  name_fr text not null,
  name_de text not null default '',
  price_chf numeric(10,2) not null default 0,
  available boolean not null default true
);

-- Bot sessions (ephemeral, purged every 7 days)
create table sessions (
  id uuid primary key default uuid_generate_v4(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  customer_phone text not null,
  state text not null default 'ACCUEIL',
  cart jsonb not null default '[]',
  unrecognized_count integer not null default 0,
  delivery_address text,
  order_type text check (order_type in ('takeaway', 'delivery')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  unique (tenant_id, customer_phone)
);

-- Orders (kept forever for accounting)
create table orders (
  id uuid primary key default uuid_generate_v4(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  session_id uuid references sessions(id) on delete set null,
  customer_phone text not null,
  items jsonb not null,
  total_chf numeric(10,2) not null,
  type text not null check (type in ('takeaway', 'delivery')),
  delivery_address text,
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed')),
  payment_provider text not null default 'stripe',
  stripe_session_id text,
  delivery_status text not null default 'none' check (delivery_status in ('none', 'pending', 'in_progress', 'delivered')),
  uber_tracking_url text,
  status text not null default 'received' check (status in ('received', 'preparing', 'ready', 'delivered', 'cancelled')),
  created_at timestamptz not null default now()
);

-- Bot flows (JSON decision tree per tenant)
create table flows (
  id uuid primary key default uuid_generate_v4(),
  tenant_id uuid not null references tenants(id) on delete cascade unique,
  flow_json jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- Row Level Security
alter table tenants enable row level security;
alter table menus enable row level security;
alter table categories enable row level security;
alter table items enable row level security;
alter table options enable row level security;
alter table sessions enable row level security;
alter table orders enable row level security;
alter table flows enable row level security;

-- Merchant-to-tenant link
create table tenant_users (
  id uuid primary key default uuid_generate_v4(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  unique (tenant_id, user_id)
);
alter table tenant_users enable row level security;

-- RLS policies
create policy "merchant_read_own" on tenants
  for select using (
    id in (select tenant_id from tenant_users where user_id = auth.uid())
  );

create policy "merchant_read_own_orders" on orders
  for select using (
    tenant_id in (select tenant_id from tenant_users where user_id = auth.uid())
  );

create policy "merchant_update_own_orders" on orders
  for update using (
    tenant_id in (select tenant_id from tenant_users where user_id = auth.uid())
  );

create policy "merchant_read_own_items" on items
  for select using (
    tenant_id in (select tenant_id from tenant_users where user_id = auth.uid())
  );

create policy "merchant_update_own_items" on items
  for update using (
    tenant_id in (select tenant_id from tenant_users where user_id = auth.uid())
  );

-- tenant_users: self-read (needed by all policy subqueries)
create policy "tenant_users_self_read" on tenant_users
  for select using (user_id = auth.uid());

-- menus
create policy "merchant_read_own_menus" on menus
  for select using (
    tenant_id in (select tenant_id from tenant_users where user_id = auth.uid())
  );

-- categories
create policy "merchant_read_own_categories" on categories
  for select using (
    tenant_id in (select tenant_id from tenant_users where user_id = auth.uid())
  );

-- options
create policy "merchant_read_own_options" on options
  for select using (
    tenant_id in (select tenant_id from tenant_users where user_id = auth.uid())
  );

-- flows
create policy "merchant_read_own_flows" on flows
  for select using (
    tenant_id in (select tenant_id from tenant_users where user_id = auth.uid())
  );

-- sessions (read-only for merchant; bot uses service role)
create policy "merchant_read_own_sessions" on sessions
  for select using (
    tenant_id in (select tenant_id from tenant_users where user_id = auth.uid())
  );

-- Performance indexes
create index idx_menus_tenant on menus(tenant_id);
create index idx_categories_tenant on categories(tenant_id);
create index idx_categories_menu on categories(menu_id);
create index idx_items_tenant on items(tenant_id);
create index idx_items_category on items(category_id);
create index idx_options_tenant on options(tenant_id);
create index idx_options_item on options(item_id);
create index idx_sessions_expires on sessions(expires_at);
create index idx_orders_tenant_created on orders(tenant_id, created_at desc);
create index idx_orders_stripe_session on orders(stripe_session_id) where stripe_session_id is not null;
create index idx_orders_session on orders(session_id) where session_id is not null;
create index idx_tenant_users_user on tenant_users(user_id);

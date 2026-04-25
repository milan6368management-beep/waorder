# WaOrder MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the WaOrder MVP — WhatsApp ordering bot for Swiss merchants with Stripe payment, real-time merchant dashboard, and admin backoffice.

**Architecture:** Next.js 15 App Router with a multi-tenant Supabase backend. Each merchant gets an isolated WhatsApp webhook route. A JSON-driven bot engine processes messages via a state machine stored per tenant. Stripe handles payments via hosted Checkout links sent directly in WhatsApp.

**Tech Stack:** Next.js 15 + TypeScript strict + Supabase (DB + Auth + Realtime) + Stripe + WhatsApp Cloud API (Meta) + Vitest + Tailwind CSS v4

**Scope:** Phases 1–5 (MVP, launchable with 1 client). Phases 6–8 (Uber Direct, Datatrans/Twint, QR codes) are V2.

---

## File Map

```
waorder/
├── app/
│   ├── layout.tsx                          root layout + font
│   ├── api/
│   │   ├── whatsapp/[tenantId]/route.ts   Meta webhook (GET verify + POST messages)
│   │   ├── webhooks/stripe/route.ts        Stripe payment confirmation
│   │   └── cron/purge/route.ts             Weekly session purge
│   ├── admin/
│   │   ├── layout.tsx                      Admin auth guard
│   │   ├── login/page.tsx                  Magic link login
│   │   ├── page.tsx                        Tenant list + commission overview
│   │   └── tenants/
│   │       ├── new/page.tsx                Create tenant form
│   │       └── [id]/
│   │           ├── page.tsx                Tenant detail + menu editor
│   │           └── flow/page.tsx           Flow JSON editor
│   └── [slug]/
│       ├── layout.tsx                      Merchant auth guard
│       ├── login/page.tsx                  Magic link login
│       ├── page.tsx                        Orders dashboard (Realtime)
│       ├── menu/page.tsx                   Item availability toggles
│       └── stats/page.tsx                  CA + top items
├── lib/
│   ├── supabase/
│   │   ├── client.ts                       Browser Supabase client
│   │   ├── server.ts                       Server Supabase client (cookies)
│   │   └── types.ts                        Manual DB types
│   ├── whatsapp/
│   │   └── client.ts                       sendMessage + verifySignature
│   ├── bot/
│   │   ├── types.ts                        Flow/Session/BotResult types
│   │   └── engine.ts                       processMessage() state machine
│   └── payments/
│       ├── interface.ts                    PaymentProvider interface
│       ├── stripe.ts                       StripeProvider
│       └── index.ts                        getPaymentProvider(tenant) factory
├── supabase/
│   └── migrations/
│       └── 001_initial_schema.sql
├── tests/
│   └── bot/
│       └── engine.test.ts
├── .env.local.example
├── vercel.json                             Cron config
└── vitest.config.ts
```

---

## Task 1: Project Scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `.env.local.example`, `vitest.config.ts`

- [ ] **Step 1: Scaffold Next.js project**

```bash
cd "/Volumes/TERRA 4/waorder"
npx create-next-app@latest . \
  --typescript \
  --tailwind \
  --eslint \
  --app \
  --no-src-dir \
  --import-alias "@/*"
```

- [ ] **Step 2: Install dependencies**

```bash
npm install @supabase/supabase-js @supabase/ssr stripe zod
npm install -D vitest @vitest/coverage-v8 @types/node
```

- [ ] **Step 3: Configure TypeScript strict mode**

Edit `tsconfig.json` — ensure these are set:
```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true
  }
}
```

- [ ] **Step 4: Configure Vitest**

Create `vitest.config.ts`:
```typescript
import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
})
```

- [ ] **Step 5: Create .env.local.example**

Create `.env.local.example`:
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

WHATSAPP_VERIFY_TOKEN=waorder_verify_token_change_me
WHATSAPP_APP_SECRET=

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=

ADMIN_EMAIL=milan6368management@gmail.com
CRON_SECRET=

NEXT_PUBLIC_APP_URL=http://localhost:3000
```

- [ ] **Step 6: Configure Vercel cron**

Create `vercel.json`:
```json
{
  "crons": [
    {
      "path": "/api/cron/purge",
      "schedule": "0 3 * * 0"
    }
  ]
}
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: project scaffold with Next.js 15, Supabase, Stripe, Vitest"
```

---

## Task 2: Supabase Schema

**Files:**
- Create: `supabase/migrations/001_initial_schema.sql`
- Create: `lib/supabase/types.ts`
- Create: `lib/supabase/client.ts`
- Create: `lib/supabase/server.ts`

- [ ] **Step 1: Create Supabase project**

Go to https://supabase.com → New project. Copy URL and keys to `.env.local`.

- [ ] **Step 2: Write migration**

Create `supabase/migrations/001_initial_schema.sql`:
```sql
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

-- Service role bypasses RLS (used server-side in API routes)
-- Merchant auth: Supabase magic link sets auth.uid() = tenant user id
-- We use a tenant_users table to link auth users to tenants

create table tenant_users (
  id uuid primary key default uuid_generate_v4(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  unique (tenant_id, user_id)
);
alter table tenant_users enable row level security;

-- RLS: merchant sees their own tenant data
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
```

- [ ] **Step 3: Run migration in Supabase**

Go to Supabase Dashboard → SQL Editor → paste the migration → Run.

- [ ] **Step 4: Create Supabase types**

Create `lib/supabase/types.ts`:
```typescript
export type OrderStatus = 'received' | 'preparing' | 'ready' | 'delivered' | 'cancelled'
export type PaymentStatus = 'pending' | 'paid' | 'failed'
export type OrderType = 'takeaway' | 'delivery'
export type TenantPlan = 'starter' | 'pro'

export interface Tenant {
  id: string
  name: string
  slug: string
  whatsapp_number: string
  phone_support: string
  delivery_enabled: boolean
  uber_direct_enabled: boolean
  active: boolean
  plan: TenantPlan
  commission_rate: number
  created_at: string
}

export interface Menu {
  id: string
  tenant_id: string
  name: string
  active: boolean
  valid_hours_start: string | null
  valid_hours_end: string | null
}

export interface Category {
  id: string
  menu_id: string
  tenant_id: string
  name_fr: string
  name_de: string
  position: number
  active: boolean
}

export interface Item {
  id: string
  category_id: string
  tenant_id: string
  name_fr: string
  name_de: string
  description_fr: string
  description_de: string
  price_chf: number
  available: boolean
  position: number
}

export interface ItemOption {
  id: string
  item_id: string
  tenant_id: string
  name_fr: string
  name_de: string
  price_chf: number
  available: boolean
}

export interface Session {
  id: string
  tenant_id: string
  customer_phone: string
  state: string
  cart: CartItem[]
  unrecognized_count: number
  delivery_address: string | null
  order_type: OrderType | null
  created_at: string
  updated_at: string
  expires_at: string
}

export interface CartItem {
  item_id: string
  name_fr: string
  price_chf: number
  quantity: number
  options: { name_fr: string; price_chf: number }[]
}

export interface Order {
  id: string
  tenant_id: string
  session_id: string | null
  customer_phone: string
  items: CartItem[]
  total_chf: number
  type: OrderType
  delivery_address: string | null
  payment_status: PaymentStatus
  payment_provider: string
  stripe_session_id: string | null
  delivery_status: string
  uber_tracking_url: string | null
  status: OrderStatus
  created_at: string
}

export interface Flow {
  id: string
  tenant_id: string
  flow_json: FlowJson
  updated_at: string
}

export interface FlowJson {
  initial: string
  nodes: Record<string, FlowNode>
}

export interface FlowNode {
  message: string
  options?: FlowOption[]
  input?: boolean
  next?: string
}

export interface FlowOption {
  key: string
  label: string
  next: string
}
```

- [ ] **Step 5: Create Supabase browser client**

Create `lib/supabase/client.ts`:
```typescript
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
```

- [ ] **Step 6: Create Supabase server client**

Create `lib/supabase/server.ts`:
```typescript
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {}
        },
      },
    }
  )
}

export function createServiceClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } }
  )
}
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: Supabase schema migration + typed client utilities"
```

---

## Task 3: Bot Engine (TDD)

**Files:**
- Create: `lib/bot/types.ts`
- Create: `lib/bot/engine.ts`
- Create: `tests/bot/engine.test.ts`

- [ ] **Step 1: Create bot types**

Create `lib/bot/types.ts`:
```typescript
import type { Session, Tenant, FlowJson, CartItem } from '@/lib/supabase/types'

export interface BotContext {
  tenant: Tenant
  session: Session
  flow: FlowJson
  categories: { id: string; name_fr: string }[]
  items: { id: string; category_id: string; name_fr: string; price_chf: number; available: boolean }[]
  options: { id: string; item_id: string; name_fr: string; price_chf: number; available: boolean }[]
}

export interface BotResult {
  reply: string
  nextState: string
  cart: CartItem[]
  sessionUpdates: Partial<Session>
  shouldCreateOrder: boolean
  shouldEscalate: boolean
}
```

- [ ] **Step 2: Write failing tests**

Create `tests/bot/engine.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { processMessage } from '@/lib/bot/engine'
import type { BotContext } from '@/lib/bot/types'
import type { FlowJson, Tenant, Session } from '@/lib/supabase/types'

const mockTenant: Tenant = {
  id: 'tenant-1',
  name: 'Snack Test',
  slug: 'snack-test',
  whatsapp_number: '+41791234567',
  phone_support: '+41791234567',
  delivery_enabled: true,
  uber_direct_enabled: false,
  active: true,
  plan: 'starter',
  commission_rate: 0.015,
  created_at: new Date().toISOString(),
}

const mockFlow: FlowJson = {
  initial: 'ACCUEIL',
  nodes: {
    ACCUEIL: {
      message: 'Bonjour ! Tapez 1 pour commander, 2 pour nous appeler.',
      options: [
        { key: '1', label: 'Commander', next: 'MENU' },
        { key: '2', label: 'Appeler', next: 'ESCALADE' },
      ],
    },
    MENU: {
      message: 'Choisissez une catégorie :',
      options: [],
    },
    ESCALADE: {
      message: 'Appelez-nous au {phone_support}',
      options: [],
    },
  },
}

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-1',
    tenant_id: 'tenant-1',
    customer_phone: '+41799999999',
    state: 'ACCUEIL',
    cart: [],
    unrecognized_count: 0,
    delivery_address: null,
    order_type: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    ...overrides,
  }
}

const mockCtx: BotContext = {
  tenant: mockTenant,
  session: makeSession(),
  flow: mockFlow,
  categories: [{ id: 'cat-1', name_fr: 'Burgers' }, { id: 'cat-2', name_fr: 'Boissons' }],
  items: [
    { id: 'item-1', category_id: 'cat-1', name_fr: 'Classic Burger', price_chf: 12.5, available: true },
    { id: 'item-2', category_id: 'cat-1', name_fr: 'Double Burger', price_chf: 16.0, available: true },
  ],
  options: [
    { id: 'opt-1', item_id: 'item-1', name_fr: 'Extra sauce', price_chf: 1.0, available: true },
  ],
}

describe('Bot Engine', () => {
  it('responds to ACCUEIL with welcome message and stays in ACCUEIL on first load', async () => {
    const result = await processMessage('', mockCtx)
    expect(result.reply).toContain('Bonjour')
    expect(result.nextState).toBe('ACCUEIL')
  })

  it('moves to MENU when user sends "1"', async () => {
    const result = await processMessage('1', mockCtx)
    expect(result.nextState).toBe('MENU')
  })

  it('escalates when user sends "2"', async () => {
    const result = await processMessage('2', mockCtx)
    expect(result.nextState).toBe('ESCALADE')
    expect(result.shouldEscalate).toBe(true)
  })

  it('shows numbered category list from MENU state', async () => {
    const ctx = { ...mockCtx, session: makeSession({ state: 'MENU' }) }
    const result = await processMessage('', ctx)
    expect(result.reply).toContain('1. Burgers')
    expect(result.reply).toContain('2. Boissons')
  })

  it('navigates to CATEGORIE when user picks a category number', async () => {
    const ctx = { ...mockCtx, session: makeSession({ state: 'MENU' }) }
    const result = await processMessage('1', ctx)
    expect(result.nextState).toBe('CATEGORIE')
    expect(result.reply).toContain('Classic Burger')
  })

  it('increments unrecognized_count on unknown input', async () => {
    const result = await processMessage('xyz', mockCtx)
    expect(result.sessionUpdates.unrecognized_count).toBe(1)
  })

  it('escalates after 2 consecutive unrecognized messages', async () => {
    const ctx = { ...mockCtx, session: makeSession({ unrecognized_count: 1 }) }
    const result = await processMessage('xyz', ctx)
    expect(result.shouldEscalate).toBe(true)
  })

  it('escalates on keyword "problème"', async () => {
    const result = await processMessage('problème', mockCtx)
    expect(result.shouldEscalate).toBe(true)
  })

  it('escalates on keyword "aide"', async () => {
    const result = await processMessage('aide', mockCtx)
    expect(result.shouldEscalate).toBe(true)
  })

  it('replaces {phone_support} placeholder in messages', async () => {
    const ctx = { ...mockCtx, session: makeSession({ state: 'ESCALADE' }) }
    const result = await processMessage('', ctx)
    expect(result.reply).toContain('+41791234567')
    expect(result.reply).not.toContain('{phone_support}')
  })
})
```

- [ ] **Step 3: Run tests to verify they fail**

```bash
npx vitest run tests/bot/engine.test.ts
```
Expected: multiple FAIL errors — `processMessage` not defined.

- [ ] **Step 4: Implement the bot engine**

Create `lib/bot/engine.ts`:
```typescript
import type { BotContext, BotResult } from '@/lib/bot/types'
import type { CartItem, Session } from '@/lib/supabase/types'

const ESCALATION_KEYWORDS = ['problème', 'probleme', 'aide', 'help', 'erreur', 'annuler']

export async function processMessage(
  message: string,
  ctx: BotContext
): Promise<BotResult> {
  const { tenant, session, flow, categories, items } = ctx
  const input = message.trim().toLowerCase()

  const base: BotResult = {
    reply: '',
    nextState: session.state,
    cart: session.cart,
    sessionUpdates: {},
    shouldCreateOrder: false,
    shouldEscalate: false,
  }

  // Escalation keywords override everything
  if (ESCALATION_KEYWORDS.some((k) => input.includes(k))) {
    return escalate(base, tenant.phone_support)
  }

  // After 2 unrecognized, escalate
  if (session.unrecognized_count >= 1 && !matchesAnyOption(input, session.state, flow)) {
    return escalate(base, tenant.phone_support)
  }

  switch (session.state) {
    case 'ACCUEIL':
      return handleAccueil(input, base, flow, tenant.phone_support)

    case 'MENU':
      return handleMenu(input, base, categories)

    case 'CATEGORIE': {
      const activeCategoryId = getCategoryIdFromCart(session) ?? categories[0]?.id ?? ''
      return handleCategorie(input, base, activeCategoryId, items)
    }

    case 'ARTICLE': {
      const pendingItemId = session.sessionUpdates?.pending_item_id as string | undefined
      return handleArticle(input, base, pendingItemId ?? '', ctx)
    }

    case 'PANIER': {
      return handlePanier(input, base, session.cart, tenant.delivery_enabled)
    }

    case 'TYPE_COMMANDE':
      return handleTypeCommande(input, base, tenant.delivery_enabled)

    case 'ADRESSE_LIVRAISON':
      return handleAdresse(message, base)

    case 'RECAP':
      return handleRecap(input, base, session)

    case 'PAIEMENT':
      return { ...base, reply: 'En attente de votre paiement... 💳', nextState: 'PAIEMENT' }

    default:
      return handleAccueil('', base, flow, tenant.phone_support)
  }
}

function escalate(base: BotResult, phoneSupport: string): BotResult {
  return {
    ...base,
    reply: `Un souci ? Appelez directement le ${phoneSupport} 📞`,
    shouldEscalate: true,
    sessionUpdates: { unrecognized_count: 0 },
  }
}

function handleAccueil(input: string, base: BotResult, flow: import('@/lib/supabase/types').FlowJson, phone: string): BotResult {
  const node = flow.nodes['ACCUEIL']
  if (!node) return base

  if (!input) {
    return {
      ...base,
      reply: resolvePlaceholders(node.message, phone),
      nextState: 'ACCUEIL',
    }
  }

  const option = node.options?.find((o) => o.key === input)
  if (option) {
    if (option.next === 'ESCALADE') return escalate(base, phone)
    return { ...base, reply: '', nextState: option.next, sessionUpdates: { unrecognized_count: 0 } }
  }

  return unrecognized(base)
}

function handleMenu(
  input: string,
  base: BotResult,
  categories: BotContext['categories']
): BotResult {
  const activeCategories = categories
  const list = activeCategories.map((c, i) => `${i + 1}. ${c.name_fr}`).join('\n')

  if (!input) {
    return { ...base, reply: `Choisissez une catégorie :\n${list}`, nextState: 'MENU' }
  }

  const idx = parseInt(input, 10) - 1
  if (isNaN(idx) || idx < 0 || idx >= activeCategories.length) return unrecognized(base)

  const category = activeCategories[idx]!
  return {
    ...base,
    reply: '',
    nextState: 'CATEGORIE',
    sessionUpdates: { unrecognized_count: 0, pending_category_id: category.id } as unknown as Partial<Session>,
  }
}

function handleCategorie(
  input: string,
  base: BotResult,
  categoryId: string,
  items: BotContext['items']
): BotResult {
  const categoryItems = items.filter((i) => i.category_id === categoryId && i.available)
  const list = categoryItems.map((item, i) => `${i + 1}. ${item.name_fr} — CHF ${item.price_chf.toFixed(2)}`).join('\n')

  if (!input) {
    return {
      ...base,
      reply: `${list}\n\n0 = retour au menu`,
      nextState: 'CATEGORIE',
    }
  }

  if (input === '0') return { ...base, reply: '', nextState: 'MENU' }

  const idx = parseInt(input, 10) - 1
  if (isNaN(idx) || idx < 0 || idx >= categoryItems.length) return unrecognized(base)

  const item = categoryItems[idx]!
  return {
    ...base,
    reply: '',
    nextState: 'ARTICLE',
    sessionUpdates: { unrecognized_count: 0, pending_item_id: item.id } as unknown as Partial<Session>,
  }
}

function handleArticle(
  input: string,
  base: BotResult,
  itemId: string,
  ctx: BotContext
): BotResult {
  const item = ctx.items.find((i) => i.id === itemId)
  if (!item) return unrecognized(base)

  const itemOptions = ctx.options.filter((o) => o.item_id === itemId && o.available)
  const optionsList = itemOptions.length
    ? '\n\nOptions :\n' + itemOptions.map((o, i) => `${i + 1}. ${o.name_fr} +CHF ${o.price_chf.toFixed(2)}`).join('\n')
    : ''

  if (!input) {
    return {
      ...base,
      reply: `*${item.name_fr}* — CHF ${item.price_chf.toFixed(2)}${optionsList}\n\nAjouter au panier ? (O/N)`,
      nextState: 'ARTICLE',
    }
  }

  if (input === 'o' || input === 'oui') {
    const cartItem: CartItem = {
      item_id: item.id,
      name_fr: item.name_fr,
      price_chf: item.price_chf,
      quantity: 1,
      options: [],
    }
    const newCart = [...base.cart, cartItem]
    return {
      ...base,
      reply: `✅ ${item.name_fr} ajouté !\n\nO = continuer | 1 = voir panier | 2 = commander`,
      nextState: 'PANIER',
      cart: newCart,
      sessionUpdates: { unrecognized_count: 0 },
    }
  }

  if (input === 'n' || input === 'non') {
    return { ...base, reply: '', nextState: 'CATEGORIE', sessionUpdates: { unrecognized_count: 0 } }
  }

  return unrecognized(base)
}

function handlePanier(
  input: string,
  base: BotResult,
  cart: CartItem[],
  deliveryEnabled: boolean
): BotResult {
  if (!input || input === 'o') return { ...base, reply: '', nextState: 'MENU' }

  if (input === '1') {
    const summary = formatCart(cart)
    return { ...base, reply: `🛒 Votre panier :\n${summary}\n\nO = continuer | 2 = commander`, nextState: 'PANIER' }
  }

  if (input === '2') {
    if (deliveryEnabled) {
      return { ...base, reply: '1 = À emporter 🥡 | 2 = Livraison 🛵', nextState: 'TYPE_COMMANDE' }
    }
    return { ...base, reply: '', nextState: 'RECAP', sessionUpdates: { order_type: 'takeaway' } }
  }

  return unrecognized(base)
}

function handleTypeCommande(input: string, base: BotResult, deliveryEnabled: boolean): BotResult {
  if (input === '1') return { ...base, reply: '', nextState: 'RECAP', sessionUpdates: { order_type: 'takeaway' } }
  if (input === '2' && deliveryEnabled) return { ...base, reply: 'Entrez votre adresse de livraison 📍', nextState: 'ADRESSE_LIVRAISON', sessionUpdates: { order_type: 'delivery' } }
  return unrecognized(base)
}

function handleAdresse(address: string, base: BotResult): BotResult {
  if (!address.trim()) return { ...base, reply: 'Entrez votre adresse de livraison 📍', nextState: 'ADRESSE_LIVRAISON' }
  return { ...base, reply: '', nextState: 'RECAP', sessionUpdates: { delivery_address: address.trim() } }
}

function handleRecap(input: string, base: BotResult, session: Session): BotResult {
  if (!input) {
    const summary = formatCart(session.cart)
    const total = session.cart.reduce((sum, i) => sum + i.price_chf * i.quantity + i.options.reduce((s, o) => s + o.price_chf, 0), 0)
    const type = session.order_type === 'delivery' ? `🛵 Livraison : ${session.delivery_address}` : '🥡 À emporter'
    return {
      ...base,
      reply: `📋 Récapitulatif :\n${summary}\n\n${type}\n\n*Total : CHF ${total.toFixed(2)}*\n\nConfirmer ? (O/N)`,
      nextState: 'RECAP',
    }
  }
  if (input === 'o' || input === 'oui') return { ...base, reply: '', nextState: 'PAIEMENT', shouldCreateOrder: true }
  if (input === 'n' || input === 'non') return { ...base, reply: '', nextState: 'MENU' }
  return unrecognized(base)
}

function formatCart(cart: CartItem[]): string {
  return cart.map((i) => {
    const opts = i.options.length ? ` (${i.options.map((o) => o.name_fr).join(', ')})` : ''
    return `• ${i.name_fr}${opts} — CHF ${i.price_chf.toFixed(2)}`
  }).join('\n')
}

function unrecognized(base: BotResult): BotResult {
  const count = (base.sessionUpdates.unrecognized_count as number | undefined) ?? base.cart.length
  return {
    ...base,
    reply: 'Je n\'ai pas compris. Tapez "aide" pour être mis en relation.',
    sessionUpdates: { unrecognized_count: (base.sessionUpdates.unrecognized_count as number ?? 0) + 1 },
  }
}

function matchesAnyOption(input: string, state: string, flow: import('@/lib/supabase/types').FlowJson): boolean {
  const node = flow.nodes[state]
  if (!node?.options) return false
  return node.options.some((o) => o.key === input)
}

function getCategoryIdFromCart(session: Session): string | null {
  return (session as unknown as Record<string, unknown>).pending_category_id as string ?? null
}

function resolvePlaceholders(message: string, phoneSupport: string): string {
  return message.replace('{phone_support}', phoneSupport)
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
npx vitest run tests/bot/engine.test.ts
```
Expected: all tests PASS

- [ ] **Step 6: Commit**

```bash
git add lib/bot/ tests/bot/
git commit -m "feat: bot engine state machine with TDD — 9 tests passing"
```

---

## Task 4: WhatsApp Cloud API Client

**Files:**
- Create: `lib/whatsapp/client.ts`

- [ ] **Step 1: Create WhatsApp client**

Create `lib/whatsapp/client.ts`:
```typescript
const WHATSAPP_API_URL = 'https://graph.facebook.com/v19.0'

interface WhatsAppMessage {
  from: string       // customer phone
  text: string
  messageId: string
}

interface PhoneNumberEntry {
  value: {
    messaging_product: string
    contacts: { profile: { name: string }; wa_id: string }[]
    messages: { from: string; id: string; text?: { body: string }; type: string }[]
  }
}

export function parseIncomingMessage(body: unknown): WhatsAppMessage | null {
  try {
    const payload = body as { entry?: { changes?: PhoneNumberEntry[] }[] }
    const change = payload.entry?.[0]?.changes?.[0]
    if (!change) return null

    const message = change.value.messages?.[0]
    if (!message || message.type !== 'text') return null

    return {
      from: message.from,
      text: message.text?.body ?? '',
      messageId: message.id,
    }
  } catch {
    return null
  }
}

export async function sendTextMessage(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  text: string
): Promise<void> {
  const res = await fetch(`${WHATSAPP_API_URL}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body: text },
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`WhatsApp API error: ${err}`)
  }
}

export function verifyWebhookSignature(
  payload: string,
  signature: string,
  appSecret: string
): boolean {
  const crypto = require('crypto') as typeof import('crypto')
  const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(payload).digest('hex')
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/whatsapp/
git commit -m "feat: WhatsApp Cloud API client — sendMessage + parseIncoming + verifySignature"
```

---

## Task 5: WhatsApp Webhook Handler

**Files:**
- Create: `app/api/whatsapp/[tenantId]/route.ts`

- [ ] **Step 1: Create webhook route**

Create `app/api/whatsapp/[tenantId]/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { parseIncomingMessage, sendTextMessage, verifyWebhookSignature } from '@/lib/whatsapp/client'
import { processMessage } from '@/lib/bot/engine'
import type { BotContext } from '@/lib/bot/types'
import type { Session, Tenant, FlowJson } from '@/lib/supabase/types'

// GET: Meta webhook verification
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params
  const { searchParams } = req.nextUrl
  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 })
  }
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}

// POST: incoming WhatsApp messages
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params
  const rawBody = await req.text()

  // Verify signature
  const signature = req.headers.get('x-hub-signature-256') ?? ''
  if (
    process.env.WHATSAPP_APP_SECRET &&
    !verifyWebhookSignature(rawBody, signature, process.env.WHATSAPP_APP_SECRET)
  ) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  const body = JSON.parse(rawBody)
  const incoming = parseIncomingMessage(body)

  // Always return 200 to Meta immediately
  if (!incoming) return NextResponse.json({ ok: true })

  // Process async (don't await — Meta requires fast response)
  handleMessage(tenantId, incoming.from, incoming.text).catch(console.error)

  return NextResponse.json({ ok: true })
}

async function handleMessage(tenantId: string, customerPhone: string, message: string) {
  const supabase = createServiceClient()

  // Load tenant
  const { data: tenant } = await supabase
    .from('tenants')
    .select('*')
    .eq('id', tenantId)
    .eq('active', true)
    .single()

  if (!tenant) return

  // Load or create session
  let session: Session | null = null
  const { data: existingSession } = await supabase
    .from('sessions')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('customer_phone', customerPhone)
    .single()

  const now = new Date()
  if (existingSession && new Date(existingSession.expires_at) > now) {
    session = existingSession as Session
  } else {
    // Expired or new — create fresh session
    const { data: newSession } = await supabase
      .from('sessions')
      .upsert({
        tenant_id: tenantId,
        customer_phone: customerPhone,
        state: 'ACCUEIL',
        cart: [],
        unrecognized_count: 0,
        delivery_address: null,
        order_type: null,
        expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      }, { onConflict: 'tenant_id,customer_phone' })
      .select()
      .single()
    session = newSession as Session
  }

  if (!session) return

  // Load flow
  const { data: flowRow } = await supabase
    .from('flows')
    .select('flow_json')
    .eq('tenant_id', tenantId)
    .single()

  const flow = (flowRow?.flow_json ?? { initial: 'ACCUEIL', nodes: {} }) as FlowJson

  // Load menu data
  const [{ data: categories }, { data: items }, { data: options }] = await Promise.all([
    supabase.from('categories').select('id, name_fr').eq('tenant_id', tenantId).eq('active', true).order('position'),
    supabase.from('items').select('id, category_id, name_fr, price_chf, available').eq('tenant_id', tenantId),
    supabase.from('options').select('id, item_id, name_fr, price_chf, available').eq('tenant_id', tenantId),
  ])

  const ctx: BotContext = {
    tenant: tenant as Tenant,
    session,
    flow,
    categories: categories ?? [],
    items: items ?? [],
    options: options ?? [],
  }

  const result = await processMessage(message, ctx)

  // Update session
  await supabase
    .from('sessions')
    .update({
      state: result.nextState,
      cart: result.cart,
      updated_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      ...result.sessionUpdates,
    })
    .eq('id', session.id)

  // Create order if bot says so
  if (result.shouldCreateOrder && result.cart.length > 0) {
    const total = result.cart.reduce(
      (sum, i) => sum + i.price_chf * i.quantity + i.options.reduce((s, o) => s + o.price_chf, 0),
      0
    )
    const { data: order } = await supabase
      .from('orders')
      .insert({
        tenant_id: tenantId,
        session_id: session.id,
        customer_phone: customerPhone,
        items: result.cart,
        total_chf: total,
        type: session.order_type ?? 'takeaway',
        delivery_address: session.delivery_address,
        payment_status: 'pending',
        payment_provider: 'stripe',
      })
      .select()
      .single()

    if (order) {
      // Generate payment link and send to customer
      const { getPaymentProvider } = await import('@/lib/payments/index')
      const provider = getPaymentProvider(tenant as Tenant)
      const paymentLink = await provider.createPaymentLink(order as import('@/lib/supabase/types').Order)
      await sendTextMessage(
        tenant.whatsapp_number,
        process.env.WHATSAPP_ACCESS_TOKEN!,
        customerPhone,
        `💳 Votre lien de paiement sécurisé :\n${paymentLink}\n\nExpire dans 30min.`
      )
      return
    }
  }

  // Send reply if present
  if (result.reply) {
    // If state needs dynamic content (MENU, CATEGORIE, RECAP), re-process with empty input
    const finalReply = result.reply || (await processMessage('', { ...ctx, session: { ...session, state: result.nextState } })).reply
    if (finalReply) {
      await sendTextMessage(
        tenant.whatsapp_number,
        process.env.WHATSAPP_ACCESS_TOKEN!,
        customerPhone,
        finalReply
      )
    }
  }
}
```

- [ ] **Step 2: Add WHATSAPP_ACCESS_TOKEN to .env.local.example**

Edit `.env.local.example`, add:
```
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
```

- [ ] **Step 3: Commit**

```bash
git add app/api/whatsapp/ lib/whatsapp/ .env.local.example
git commit -m "feat: WhatsApp webhook handler — GET verify + POST message processing"
```

---

## Task 6: Payment Provider (Stripe v1)

**Files:**
- Create: `lib/payments/interface.ts`
- Create: `lib/payments/stripe.ts`
- Create: `lib/payments/index.ts`
- Create: `app/api/webhooks/stripe/route.ts`

- [ ] **Step 1: Create payment interface**

Create `lib/payments/interface.ts`:
```typescript
import type { Order, Tenant } from '@/lib/supabase/types'

export interface PaymentResult {
  orderId: string
  status: 'paid' | 'failed'
  providerSessionId: string
}

export interface PaymentProvider {
  createPaymentLink(order: Order): Promise<string>
  handleWebhook(payload: string, signature: string): Promise<PaymentResult | null>
}
```

- [ ] **Step 2: Create Stripe provider**

Create `lib/payments/stripe.ts`:
```typescript
import Stripe from 'stripe'
import type { PaymentProvider, PaymentResult } from './interface'
import type { Order } from '@/lib/supabase/types'

export class StripeProvider implements PaymentProvider {
  private stripe: Stripe

  constructor() {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2024-11-20.acacia' })
  }

  async createPaymentLink(order: Order): Promise<string> {
    const lineItems = order.items.map((item) => ({
      price_data: {
        currency: 'chf',
        product_data: { name: item.name_fr },
        unit_amount: Math.round(
          (item.price_chf + item.options.reduce((s, o) => s + o.price_chf, 0)) * 100
        ),
      },
      quantity: item.quantity,
    }))

    const session = await this.stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: lineItems,
      mode: 'payment',
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/payment/success?order=${order.id}`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/payment/cancel?order=${order.id}`,
      metadata: { order_id: order.id, tenant_id: order.tenant_id },
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60, // 30min
    })

    return session.url!
  }

  async handleWebhook(payload: string, signature: string): Promise<PaymentResult | null> {
    let event: Stripe.Event
    try {
      event = this.stripe.webhooks.constructEvent(
        payload,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET!
      )
    } catch {
      return null
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session
      return {
        orderId: session.metadata?.order_id ?? '',
        status: 'paid',
        providerSessionId: session.id,
      }
    }

    if (event.type === 'checkout.session.expired') {
      const session = event.data.object as Stripe.Checkout.Session
      return {
        orderId: session.metadata?.order_id ?? '',
        status: 'failed',
        providerSessionId: session.id,
      }
    }

    return null
  }
}
```

- [ ] **Step 3: Create payment factory**

Create `lib/payments/index.ts`:
```typescript
import type { Tenant } from '@/lib/supabase/types'
import type { PaymentProvider } from './interface'
import { StripeProvider } from './stripe'

export function getPaymentProvider(_tenant: Tenant): PaymentProvider {
  // v2: check tenant.payment_provider for 'datatrans'
  return new StripeProvider()
}

export type { PaymentProvider, PaymentResult } from './interface'
```

- [ ] **Step 4: Create Stripe webhook route**

Create `app/api/webhooks/stripe/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { StripeProvider } from '@/lib/payments/stripe'
import { sendTextMessage } from '@/lib/whatsapp/client'

export const config = { api: { bodyParser: false } }

export async function POST(req: NextRequest) {
  const payload = await req.text()
  const signature = req.headers.get('stripe-signature') ?? ''

  const provider = new StripeProvider()
  const result = await provider.handleWebhook(payload, signature)

  if (!result || !result.orderId) {
    return NextResponse.json({ ok: true })
  }

  const supabase = createServiceClient()

  const { data: order } = await supabase
    .from('orders')
    .update({
      payment_status: result.status,
      stripe_session_id: result.providerSessionId,
      status: result.status === 'paid' ? 'received' : 'cancelled',
    })
    .eq('id', result.orderId)
    .select('*, tenants(*)')
    .single()

  if (!order || result.status !== 'paid') {
    return NextResponse.json({ ok: true })
  }

  // Send confirmation to customer via WhatsApp
  const tenant = (order as unknown as { tenants: import('@/lib/supabase/types').Tenant }).tenants
  if (tenant) {
    const typeLabel = order.type === 'delivery' ? '🛵 En livraison' : '🥡 À emporter'
    await sendTextMessage(
      tenant.whatsapp_number,
      process.env.WHATSAPP_ACCESS_TOKEN!,
      order.customer_phone,
      `✅ Commande confirmée !\n${typeLabel}\nPrêt dans ~20min. Merci ! 🙏`
    ).catch(console.error)
  }

  return NextResponse.json({ ok: true })
}
```

- [ ] **Step 5: Commit**

```bash
git add lib/payments/ app/api/webhooks/
git commit -m "feat: modular payment layer — StripeProvider + webhook confirmation + WhatsApp receipt"
```

---

## Task 7: Merchant Dashboard — Auth + Layout

**Files:**
- Create: `app/[slug]/login/page.tsx`
- Create: `app/[slug]/layout.tsx`

- [ ] **Step 1: Create merchant login page**

Create `app/[slug]/login/page.tsx`:
```typescript
'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useParams } from 'next/navigation'

export default function MerchantLoginPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const params = useParams()
  const slug = params.slug as string

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const supabase = createClient()
    await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/${slug}` },
    })
    setSent(true)
    setLoading(false)
  }

  if (sent) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center p-8">
          <h1 className="text-2xl font-bold mb-4">Vérifiez votre email</h1>
          <p className="text-gray-600">Lien envoyé à {email}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <form onSubmit={handleSubmit} className="bg-white p-8 rounded-xl shadow-sm w-full max-w-sm">
        <h1 className="text-2xl font-bold mb-6">Connexion</h1>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="votre@email.com"
          required
          className="w-full border rounded-lg px-4 py-2 mb-4 focus:outline-none focus:ring-2 focus:ring-black"
        />
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-black text-white rounded-lg px-4 py-2 font-medium disabled:opacity-50"
        >
          {loading ? 'Envoi...' : 'Recevoir le lien'}
        </button>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Create merchant layout with auth guard**

Create `app/[slug]/layout.tsx`:
```typescript
import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export default async function MerchantLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/${slug}/login`)

  // Verify user belongs to this tenant
  const service = createServiceClient()
  const { data: tenant } = await service
    .from('tenants')
    .select('id, name')
    .eq('slug', slug)
    .single()

  if (!tenant) redirect(`/${slug}/login`)

  const { data: tenantUser } = await service
    .from('tenant_users')
    .select('id')
    .eq('tenant_id', tenant.id)
    .eq('user_id', user.id)
    .single()

  if (!tenantUser) redirect(`/${slug}/login`)

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b px-6 py-3 flex items-center justify-between">
        <span className="font-bold text-lg">{tenant.name}</span>
        <div className="flex gap-4 text-sm">
          <a href={`/${slug}`} className="hover:underline">Commandes</a>
          <a href={`/${slug}/menu`} className="hover:underline">Menu</a>
          <a href={`/${slug}/stats`} className="hover:underline">Stats</a>
        </div>
      </nav>
      <main className="p-6">{children}</main>
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add app/[slug]/
git commit -m "feat: merchant dashboard auth — magic link login + auth guard layout"
```

---

## Task 8: Merchant Dashboard — Orders (Realtime)

**Files:**
- Create: `app/[slug]/page.tsx`

- [ ] **Step 1: Create orders dashboard page**

Create `app/[slug]/page.tsx`:
```typescript
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { OrdersClient } from './orders-client'

export default async function MerchantOrdersPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const service = createServiceClient()

  const { data: tenant } = await service.from('tenants').select('id').eq('slug', slug).single()
  if (!tenant) return null

  const { data: orders } = await service
    .from('orders')
    .select('*')
    .eq('tenant_id', tenant.id)
    .in('status', ['received', 'preparing', 'ready'])
    .order('created_at', { ascending: false })
    .limit(50)

  return <OrdersClient tenantId={tenant.id} initialOrders={orders ?? []} />
}
```

- [ ] **Step 2: Create Realtime orders client component**

Create `app/[slug]/orders-client.tsx`:
```typescript
'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Order } from '@/lib/supabase/types'

const STATUS_LABELS: Record<string, string> = {
  received: 'Reçue',
  preparing: 'En préparation',
  ready: 'Prête',
  delivered: 'Livrée',
  cancelled: 'Annulée',
}

const STATUS_NEXT: Record<string, string> = {
  received: 'preparing',
  preparing: 'ready',
  ready: 'delivered',
}

const STATUS_COLORS: Record<string, string> = {
  received: 'bg-yellow-100 text-yellow-800',
  preparing: 'bg-blue-100 text-blue-800',
  ready: 'bg-green-100 text-green-800',
  delivered: 'bg-gray-100 text-gray-600',
}

export function OrdersClient({ tenantId, initialOrders }: { tenantId: string; initialOrders: Order[] }) {
  const [orders, setOrders] = useState<Order[]>(initialOrders)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('orders')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `tenant_id=eq.${tenantId}` },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setOrders((prev) => [payload.new as Order, ...prev])
          }
          if (payload.eventType === 'UPDATE') {
            setOrders((prev) => prev.map((o) => (o.id === payload.new.id ? (payload.new as Order) : o)))
          }
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [tenantId])

  async function advanceStatus(order: Order) {
    const next = STATUS_NEXT[order.status]
    if (!next) return
    const supabase = createClient()
    await supabase.from('orders').update({ status: next }).eq('id', order.id)
  }

  const active = orders.filter((o) => ['received', 'preparing', 'ready'].includes(o.status))

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Commandes en cours ({active.length})</h1>
      {active.length === 0 && (
        <p className="text-gray-500">Aucune commande en cours.</p>
      )}
      <div className="grid gap-4">
        {active.map((order) => (
          <div key={order.id} className="bg-white rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div>
                <span className={`text-xs font-medium px-2 py-1 rounded-full ${STATUS_COLORS[order.status] ?? ''}`}>
                  {STATUS_LABELS[order.status]}
                </span>
                <span className="ml-3 text-sm text-gray-500">
                  {new Date(order.created_at).toLocaleTimeString('fr-CH', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <span className="font-bold">CHF {Number(order.total_chf).toFixed(2)}</span>
            </div>
            <div className="text-sm text-gray-700 mb-3">
              {(order.items as import('@/lib/supabase/types').CartItem[]).map((item, i) => (
                <div key={i}>• {item.name_fr} × {item.quantity}</div>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-500">
                {order.type === 'delivery' ? `🛵 ${order.delivery_address}` : '🥡 À emporter'}
              </span>
              {STATUS_NEXT[order.status] && (
                <button
                  onClick={() => advanceStatus(order)}
                  className="text-sm bg-black text-white px-4 py-1.5 rounded-lg"
                >
                  → {STATUS_LABELS[STATUS_NEXT[order.status]!]}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add "app/[slug]/"
git commit -m "feat: merchant orders dashboard with Supabase Realtime"
```

---

## Task 9: Merchant Dashboard — Menu Toggle

**Files:**
- Create: `app/[slug]/menu/page.tsx`

- [ ] **Step 1: Create menu toggle page**

Create `app/[slug]/menu/page.tsx`:
```typescript
import { createServiceClient } from '@/lib/supabase/server'
import { MenuToggleClient } from './menu-client'

export default async function MenuPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const service = createServiceClient()

  const { data: tenant } = await service.from('tenants').select('id').eq('slug', slug).single()
  if (!tenant) return null

  const { data: items } = await service
    .from('items')
    .select('id, name_fr, price_chf, available, categories(name_fr)')
    .eq('tenant_id', tenant.id)
    .order('position')

  return <MenuToggleClient items={items ?? []} />
}
```

- [ ] **Step 2: Create menu toggle client**

Create `app/[slug]/menu/menu-client.tsx`:
```typescript
'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

interface ItemWithCategory {
  id: string
  name_fr: string
  price_chf: number
  available: boolean
  categories: { name_fr: string } | null
}

export function MenuToggleClient({ items }: { items: ItemWithCategory[] }) {
  const [availability, setAvailability] = useState<Record<string, boolean>>(
    Object.fromEntries(items.map((i) => [i.id, i.available]))
  )

  async function toggle(id: string) {
    const next = !availability[id]
    setAvailability((prev) => ({ ...prev, [id]: next }))
    const supabase = createClient()
    await supabase.from('items').update({ available: next }).eq('id', id)
  }

  const byCategory = items.reduce<Record<string, ItemWithCategory[]>>((acc, item) => {
    const cat = item.categories?.name_fr ?? 'Autres'
    if (!acc[cat]) acc[cat] = []
    acc[cat]!.push(item)
    return acc
  }, {})

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Disponibilité du menu</h1>
      {Object.entries(byCategory).map(([category, categoryItems]) => (
        <div key={category} className="mb-6">
          <h2 className="text-sm font-semibold text-gray-500 uppercase mb-3">{category}</h2>
          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            {categoryItems.map((item, i) => (
              <div
                key={item.id}
                className={`flex items-center justify-between px-5 py-4 ${i > 0 ? 'border-t' : ''}`}
              >
                <div>
                  <span className={availability[item.id] ? '' : 'line-through text-gray-400'}>
                    {item.name_fr}
                  </span>
                  <span className="ml-2 text-sm text-gray-500">CHF {Number(item.price_chf).toFixed(2)}</span>
                </div>
                <button
                  onClick={() => toggle(item.id)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    availability[item.id] ? 'bg-black' : 'bg-gray-200'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      availability[item.id] ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add "app/[slug]/menu/"
git commit -m "feat: menu availability toggles — realtime disable/enable items"
```

---

## Task 10: Admin Dashboard

**Files:**
- Create: `app/admin/login/page.tsx`
- Create: `app/admin/layout.tsx`
- Create: `app/admin/page.tsx`
- Create: `app/admin/tenants/new/page.tsx`
- Create: `app/admin/tenants/[id]/flow/page.tsx`

- [ ] **Step 1: Create admin login page**

Create `app/admin/login/page.tsx`:
```typescript
'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function AdminLoginPage() {
  const [sent, setSent] = useState(false)
  const adminEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? ''

  async function handleLogin() {
    const supabase = createClient()
    await supabase.auth.signInWithOtp({
      email: adminEmail,
      options: { emailRedirectTo: `${window.location.origin}/admin` },
    })
    setSent(true)
  }

  if (sent) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Lien envoyé à {adminEmail}</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <button onClick={handleLogin} className="bg-black text-white px-6 py-3 rounded-lg font-medium">
        Connexion admin
      </button>
    </div>
  )
}
```

- [ ] **Step 2: Create admin layout with auth guard**

Create `app/admin/layout.tsx`:
```typescript
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/admin/login')
  if (user.email !== process.env.ADMIN_EMAIL) redirect('/admin/login')

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-black text-white px-6 py-3 flex items-center gap-6">
        <span className="font-bold">WaOrder Admin</span>
        <a href="/admin" className="text-sm hover:underline">Tenants</a>
        <a href="/admin/tenants/new" className="text-sm hover:underline">+ Nouveau</a>
      </nav>
      <main className="p-6">{children}</main>
    </div>
  )
}
```

- [ ] **Step 3: Create admin tenant list page**

Create `app/admin/page.tsx`:
```typescript
import { createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function AdminPage() {
  const supabase = createServiceClient()
  const { data: tenants } = await supabase
    .from('tenants')
    .select('*, orders(count)')
    .order('created_at', { ascending: false })

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Clients ({tenants?.length ?? 0})</h1>
        <Link href="/admin/tenants/new" className="bg-black text-white px-4 py-2 rounded-lg text-sm">
          + Nouveau client
        </Link>
      </div>
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        {tenants?.map((tenant, i) => (
          <div key={tenant.id} className={`flex items-center justify-between px-5 py-4 ${i > 0 ? 'border-t' : ''}`}>
            <div>
              <span className="font-medium">{tenant.name}</span>
              <span className="ml-2 text-sm text-gray-500">/{tenant.slug}</span>
              <span className={`ml-3 text-xs px-2 py-0.5 rounded-full ${tenant.active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                {tenant.active ? 'Actif' : 'Inactif'}
              </span>
              <span className="ml-2 text-xs text-gray-400">{tenant.plan}</span>
            </div>
            <div className="flex gap-3">
              <Link href={`/admin/tenants/${tenant.id}/flow`} className="text-sm underline">
                Flow
              </Link>
              <Link href={`/${tenant.slug}`} className="text-sm underline" target="_blank">
                Dashboard
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Create new tenant form**

Create `app/admin/tenants/new/page.tsx`:
```typescript
'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function NewTenantPage() {
  const router = useRouter()
  const [form, setForm] = useState({
    name: '',
    slug: '',
    whatsapp_number: '',
    phone_support: '',
    delivery_enabled: false,
    plan: 'starter',
    merchant_email: '',
  })
  const [loading, setLoading] = useState(false)

  function set(key: string, value: string | boolean) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    const res = await fetch('/api/admin/tenants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })

    if (res.ok) {
      router.push('/admin')
    } else {
      alert('Erreur lors de la création')
      setLoading(false)
    }
  }

  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-bold mb-6">Nouveau client</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-xl p-6 shadow-sm space-y-4">
        {[
          { key: 'name', label: 'Nom du commerce', placeholder: 'Snack Le Liban' },
          { key: 'slug', label: 'Slug URL', placeholder: 'snack-le-liban' },
          { key: 'whatsapp_number', label: 'Numéro WhatsApp', placeholder: '+41791234567' },
          { key: 'phone_support', label: 'Téléphone support', placeholder: '+41791234567' },
          { key: 'merchant_email', label: 'Email commerçant', placeholder: 'contact@snack.ch' },
        ].map(({ key, label, placeholder }) => (
          <div key={key}>
            <label className="block text-sm font-medium mb-1">{label}</label>
            <input
              type={key === 'merchant_email' ? 'email' : 'text'}
              value={form[key as keyof typeof form] as string}
              onChange={(e) => set(key, e.target.value)}
              placeholder={placeholder}
              required
              className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black"
            />
          </div>
        ))}
        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            id="delivery"
            checked={form.delivery_enabled}
            onChange={(e) => set('delivery_enabled', e.target.checked)}
          />
          <label htmlFor="delivery" className="text-sm">Livraison activée</label>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-black text-white rounded-lg py-2 font-medium disabled:opacity-50"
        >
          {loading ? 'Création...' : 'Créer le client'}
        </button>
      </form>
    </div>
  )
}
```

- [ ] **Step 5: Create admin tenant creation API route**

Create `app/api/admin/tenants/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user || user.email !== process.env.ADMIN_EMAIL) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json() as {
    name: string; slug: string; whatsapp_number: string;
    phone_support: string; delivery_enabled: boolean;
    plan: string; merchant_email: string
  }

  const service = createServiceClient()

  // Create tenant
  const { data: tenant, error } = await service
    .from('tenants')
    .insert({
      name: body.name,
      slug: body.slug,
      whatsapp_number: body.whatsapp_number,
      phone_support: body.phone_support,
      delivery_enabled: body.delivery_enabled,
      plan: body.plan,
    })
    .select()
    .single()

  if (error || !tenant) {
    return NextResponse.json({ error: error?.message }, { status: 400 })
  }

  // Create default empty flow
  await service.from('flows').insert({ tenant_id: tenant.id, flow_json: { initial: 'ACCUEIL', nodes: {} } })

  // Invite merchant via Supabase magic link
  await service.auth.admin.inviteUserByEmail(body.merchant_email)

  return NextResponse.json({ tenant })
}
```

- [ ] **Step 6: Create Flow JSON editor**

Create `app/admin/tenants/[id]/flow/page.tsx`:
```typescript
import { createServiceClient } from '@/lib/supabase/server'
import { FlowEditorClient } from './flow-editor-client'

export default async function FlowEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const service = createServiceClient()

  const { data: tenant } = await service.from('tenants').select('id, name').eq('id', id).single()
  const { data: flow } = await service.from('flows').select('flow_json').eq('tenant_id', id).single()

  return (
    <FlowEditorClient
      tenantId={id}
      tenantName={tenant?.name ?? ''}
      initialFlow={JSON.stringify(flow?.flow_json ?? { initial: 'ACCUEIL', nodes: {} }, null, 2)}
    />
  )
}
```

Create `app/admin/tenants/[id]/flow/flow-editor-client.tsx`:
```typescript
'use client'
import { useState } from 'react'

export function FlowEditorClient({
  tenantId,
  tenantName,
  initialFlow,
}: {
  tenantId: string
  tenantName: string
  initialFlow: string
}) {
  const [json, setJson] = useState(initialFlow)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  async function handleSave() {
    try {
      JSON.parse(json)
      setError('')
    } catch {
      setError('JSON invalide')
      return
    }

    const res = await fetch(`/api/admin/tenants/${tenantId}/flow`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flow_json: JSON.parse(json) }),
    })

    if (res.ok) {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Flow — {tenantName}</h1>
        <button
          onClick={handleSave}
          className="bg-black text-white px-4 py-2 rounded-lg text-sm"
        >
          {saved ? '✅ Sauvegardé' : 'Sauvegarder'}
        </button>
      </div>
      {error && <p className="text-red-500 text-sm mb-3">{error}</p>}
      <textarea
        value={json}
        onChange={(e) => setJson(e.target.value)}
        className="w-full h-[70vh] font-mono text-sm border rounded-xl p-4 focus:outline-none focus:ring-2 focus:ring-black"
        spellCheck={false}
      />
    </div>
  )
}
```

- [ ] **Step 7: Create flow update API route**

Create `app/api/admin/tenants/[id]/flow/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user || user.email !== process.env.ADMIN_EMAIL) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { flow_json } = await req.json() as { flow_json: unknown }
  const service = createServiceClient()

  await service
    .from('flows')
    .update({ flow_json, updated_at: new Date().toISOString() })
    .eq('tenant_id', id)

  return NextResponse.json({ ok: true })
}
```

- [ ] **Step 8: Commit**

```bash
git add app/admin/ app/api/admin/
git commit -m "feat: admin dashboard — tenant management, flow JSON editor, merchant invitation"
```

---

## Task 11: Cron — Session Purge

**Files:**
- Create: `app/api/cron/purge/route.ts`

- [ ] **Step 1: Create purge cron route**

Create `app/api/cron/purge/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()

  const { error, count } = await supabase
    .from('sessions')
    .delete({ count: 'exact' })
    .lt('expires_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ purged: count, timestamp: new Date().toISOString() })
}
```

- [ ] **Step 2: Commit**

```bash
git add app/api/cron/
git commit -m "feat: cron purge route — deletes sessions older than 7 days (RGPD/LPD)"
```

---

## Task 12: Final Wiring + Deploy Config

**Files:**
- Create: `app/page.tsx` (redirect)
- Edit: `app/layout.tsx`

- [ ] **Step 1: Create root page redirect**

Create `app/page.tsx`:
```typescript
import { redirect } from 'next/navigation'
export default function RootPage() {
  redirect('/admin/login')
}
```

- [ ] **Step 2: Clean up root layout**

Edit `app/layout.tsx` — keep minimal, add Inter font:
```typescript
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'WaOrder',
  description: 'Commandes WhatsApp pour commerces',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className={inter.className}>{children}</body>
    </html>
  )
}
```

- [ ] **Step 3: Add NEXT_PUBLIC_ADMIN_EMAIL to .env.local.example**

Edit `.env.local.example`, add:
```
NEXT_PUBLIC_ADMIN_EMAIL=milan6368management@gmail.com
```

- [ ] **Step 4: Run full test suite**

```bash
npx vitest run
```
Expected: all tests PASS

- [ ] **Step 5: Build check**

```bash
npm run build
```
Expected: ✓ Compiled successfully, no TypeScript errors

- [ ] **Step 6: Final commit**

```bash
git add -A
git commit -m "feat: WaOrder MVP complete — bot engine, WhatsApp webhook, Stripe, merchant dashboard, admin backoffice"
```

---

## Self-Review — Spec Coverage

| Spec requirement | Task |
|---|---|
| WhatsApp bot arbre de décision | Task 3 (engine) + Task 5 (webhook) |
| Sessions éphémères 7 jours | Task 2 (schema) + Task 11 (cron) |
| Stripe paiement lien dans WhatsApp | Task 6 |
| PaymentProvider interface modulaire (Twint-ready) | Task 6 |
| Dashboard commerçant commandes Realtime | Task 8 |
| Dashboard commerçant menu toggle | Task 9 |
| Admin tenant management | Task 10 |
| Admin flow JSON editor | Task 10 |
| Merchant auth magic link | Task 7 |
| Admin auth guard | Task 10 |
| Multi-tenant RLS Supabase | Task 2 |
| Webhook confirmation WhatsApp | Task 6 |
| Escalade vers appel téléphonique | Task 3 |

---

## V2 Tasks (hors scope MVP)

- **Phase 6** : Uber Direct — `lib/delivery/uber-direct.ts` + activation par tenant
- **Phase 7** : DatatransProvider — implémenter `PaymentProvider` interface, activer via `tenant.payment_provider = 'datatrans'`
- **Phase 8** : QR code génération — `app/api/qr/[slug]/route.ts` avec `qrcode` npm package
- **Stats page** : `app/[slug]/stats/page.tsx` — CA jour/semaine, top articles

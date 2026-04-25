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
  it('responds to ACCUEIL with welcome message on empty input', async () => {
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
  })

  it('shows items when in CATEGORIE state with pending_category_id', async () => {
    const ctx = {
      ...mockCtx,
      session: makeSession({ state: 'CATEGORIE', ...({ pending_category_id: 'cat-1' } as unknown as Partial<Session>) }),
    }
    const result = await processMessage('', ctx)
    expect(result.reply).toContain('Classic Burger')
  })

  it('increments unrecognized_count on unknown input', async () => {
    const result = await processMessage('xyz', mockCtx)
    expect((result.sessionUpdates as Record<string, unknown>).unrecognized_count).toBe(1)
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

  it('replaces {phone_support} placeholder in ESCALADE message', async () => {
    const ctx = { ...mockCtx, session: makeSession({ state: 'ESCALADE' }) }
    const result = await processMessage('', ctx)
    expect(result.reply).toContain('+41791234567')
    expect(result.reply).not.toContain('{phone_support}')
  })
})

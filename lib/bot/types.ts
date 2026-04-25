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

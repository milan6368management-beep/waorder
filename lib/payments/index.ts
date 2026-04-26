import type { Tenant } from '@/lib/supabase/types'
import type { PaymentProvider } from './interface'
import { StripeProvider } from './stripe'

export function getPaymentProvider(_tenant: Tenant): PaymentProvider {
  // v2: check _tenant.payment_provider for 'datatrans' (Twint)
  return new StripeProvider()
}

export type { PaymentProvider, PaymentResult } from './interface'

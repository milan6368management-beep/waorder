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

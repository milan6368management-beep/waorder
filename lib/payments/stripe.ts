import 'server-only'
import Stripe from 'stripe'
import type { PaymentProvider, PaymentResult } from './interface'
import type { Order } from '@/lib/supabase/types'

export class StripeProvider implements PaymentProvider {
  private stripe: Stripe

  constructor() {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2026-04-22.dahlia',
    })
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
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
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

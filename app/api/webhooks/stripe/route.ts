import 'server-only'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { StripeProvider } from '@/lib/payments/stripe'
import { sendTextMessage } from '@/lib/whatsapp/client'
import type { Tenant } from '@/lib/supabase/types'

export const runtime = 'nodejs'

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
    .eq('payment_status', 'pending')  // idempotency: only process once
    .select('*, tenants(*)')
    .single()

  if (!order || result.status !== 'paid') {
    return NextResponse.json({ ok: true })
  }

  const tenant = (order as unknown as { tenants: Tenant }).tenants
  if (tenant) {
    const typeLabel = order.type === 'delivery' ? '🛵 En livraison' : '🥡 À emporter'
    await sendTextMessage(
      process.env.WHATSAPP_PHONE_NUMBER_ID!,
      process.env.WHATSAPP_ACCESS_TOKEN!,
      order.customer_phone,
      `✅ Commande confirmée !\n${typeLabel}\nPrêt dans ~20min. Merci ! 🙏`
    ).catch(console.error)
  }

  return NextResponse.json({ ok: true })
}

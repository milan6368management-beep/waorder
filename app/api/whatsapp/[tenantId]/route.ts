import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { parseIncomingMessage, sendTextMessage, verifyWebhookSignature } from '@/lib/whatsapp/client'
import { processMessage } from '@/lib/bot/engine'
import type { BotContext } from '@/lib/bot/types'
import type { Session, Tenant, FlowJson } from '@/lib/supabase/types'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  await params // params must be awaited in Next.js 15+
  const { searchParams } = req.nextUrl
  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 })
  }
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params
  const rawBody = await req.text()

  const signature = req.headers.get('x-hub-signature-256') ?? ''
  if (process.env.WHATSAPP_APP_SECRET && !verifyWebhookSignature(rawBody, signature, process.env.WHATSAPP_APP_SECRET)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ ok: true })
  }

  const incoming = parseIncomingMessage(body)
  if (!incoming) return NextResponse.json({ ok: true })

  // Fire and forget — Meta requires a fast 200 response
  handleMessage(tenantId, incoming.from, incoming.text).catch(console.error)

  return NextResponse.json({ ok: true })
}

async function handleMessage(tenantId: string, customerPhone: string, message: string) {
  const supabase = createServiceClient()

  const { data: tenant } = await supabase
    .from('tenants')
    .select('*')
    .eq('id', tenantId)
    .eq('active', true)
    .single()

  if (!tenant) return

  const now = new Date()
  const { data: existingSession } = await supabase
    .from('sessions')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('customer_phone', customerPhone)
    .single()

  let session: Session
  if (existingSession && new Date(existingSession.expires_at) > now) {
    session = existingSession as Session
  } else {
    const { data: newSession, error } = await supabase
      .from('sessions')
      .upsert(
        {
          tenant_id: tenantId,
          customer_phone: customerPhone,
          state: 'ACCUEIL',
          cart: [],
          unrecognized_count: 0,
          delivery_address: null,
          order_type: null,
          expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        },
        { onConflict: 'tenant_id,customer_phone' }
      )
      .select()
      .single()
    if (!newSession) {
      console.error('Failed to create session:', error)
      return
    }
    session = newSession as Session
  }

  const { data: flowRow } = await supabase
    .from('flows')
    .select('flow_json')
    .eq('tenant_id', tenantId)
    .single()

  const flow = (flowRow?.flow_json ?? { initial: 'ACCUEIL', nodes: {} }) as FlowJson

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

  // Update session state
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

  // Create order if bot signals it
  if (result.shouldCreateOrder && result.cart.length > 0) {
    const total = result.cart.reduce(
      (sum, i) =>
        sum + i.price_chf * i.quantity + i.options.reduce((s, o) => s + o.price_chf, 0),
      0
    )
    const { data: order } = await supabase
      .from('orders')
      .insert({
        tenant_id: tenantId,
        session_id: session.id,
        customer_phone: customerPhone,
        items: result.cart,
        total_chf: parseFloat(total.toFixed(2)),
        type: session.order_type ?? 'takeaway',
        delivery_address: session.delivery_address,
        payment_status: 'pending',
        payment_provider: 'stripe',
      })
      .select()
      .single()

    if (order) {
      // Dynamically import to avoid circular deps at module load time
      const { getPaymentProvider } = await import('@/lib/payments/index')
      const provider = getPaymentProvider(tenant as Tenant)
      const paymentLink = await provider.createPaymentLink(order as import('@/lib/supabase/types').Order)
      await sendTextMessage(
        process.env.WHATSAPP_PHONE_NUMBER_ID!,
        process.env.WHATSAPP_ACCESS_TOKEN!,
        customerPhone,
        `💳 Votre lien de paiement sécurisé :\n${paymentLink}\n\nExpire dans 30min.`
      )
      return
    }
  }

  // Send reply if present; for dynamic states (MENU, CATEGORIE, RECAP) re-run with empty input to get the display message
  let finalReply = result.reply
  if (!finalReply && ['MENU', 'CATEGORIE', 'RECAP', 'ARTICLE'].includes(result.nextState)) {
    const displayResult = await processMessage('', {
      ...ctx,
      session: { ...session, ...result.sessionUpdates, state: result.nextState, cart: result.cart },
    })
    finalReply = displayResult.reply
  }

  if (finalReply) {
    await sendTextMessage(
      process.env.WHATSAPP_PHONE_NUMBER_ID!,
      process.env.WHATSAPP_ACCESS_TOKEN!,
      customerPhone,
      finalReply
    )
  }
}

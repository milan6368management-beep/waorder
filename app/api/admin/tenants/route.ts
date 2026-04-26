import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

interface TenantBody {
  name: string
  slug: string
  whatsapp_number: string
  phone_support: string
  delivery_enabled: boolean
  plan: string
  merchant_email: string
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user || user.email !== process.env.ADMIN_EMAIL) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json() as TenantBody

  const service = createServiceClient()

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

  if (error ?? !tenant) {
    return NextResponse.json({ error: error?.message ?? 'Insert failed' }, { status: 400 })
  }

  await service.from('flows').insert({
    tenant_id: tenant.id,
    flow_json: { initial: 'ACCUEIL', nodes: {} },
  })

  await service.auth.admin.inviteUserByEmail(body.merchant_email)

  return NextResponse.json({ tenant })
}

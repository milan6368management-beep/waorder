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

  const adminEmail = process.env.ADMIN_EMAIL
  if (!adminEmail || !user || user.email !== adminEmail) {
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

  if (error || !tenant) {
    return NextResponse.json({ error: error?.message ?? 'Insert failed' }, { status: 400 })
  }

  const { error: flowError } = await service
    .from('flows')
    .insert({ tenant_id: tenant.id, flow_json: { initial: 'ACCUEIL', nodes: {} } })

  if (flowError) {
    return NextResponse.json(
      { error: 'Tenant créé mais flow manquant: ' + flowError.message },
      { status: 500 },
    )
  }

  const { error: inviteError } = await service.auth.admin.inviteUserByEmail(body.merchant_email)

  if (inviteError) {
    return NextResponse.json(
      { tenant, warning: 'Invitation échouée: ' + inviteError.message },
      { status: 207 },
    )
  }

  return NextResponse.json({ tenant })
}

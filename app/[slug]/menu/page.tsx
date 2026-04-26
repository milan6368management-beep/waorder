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

import { notFound } from 'next/navigation'
import { createServiceClient } from '@/lib/supabase/server'
import { MenuToggleClient, type ItemWithCategory } from './menu-client'

export default async function MenuPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const service = createServiceClient()

  const { data: tenant } = await service.from('tenants').select('id').eq('slug', slug).single()
  if (!tenant) notFound()

  const { data: rawItems } = await service
    .from('items')
    .select('id, name_fr, price_chf, available, categories(name_fr)')
    .eq('tenant_id', tenant.id)
    .order('position')

  // PostgREST returns the FK join as an array in its inferred types,
  // but a to-one relation actually returns a single object at runtime.
  const items = (rawItems ?? []) as unknown as ItemWithCategory[]

  return <MenuToggleClient items={items} />
}

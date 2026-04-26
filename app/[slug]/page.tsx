import { createServiceClient } from '@/lib/supabase/server'
import { OrdersClient } from './orders-client'

export default async function MerchantOrdersPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const service = createServiceClient()

  const { data: tenant } = await service.from('tenants').select('id').eq('slug', slug).single()
  if (!tenant) return null

  const { data: orders } = await service
    .from('orders')
    .select('*')
    .eq('tenant_id', tenant.id)
    .in('status', ['received', 'preparing', 'ready'])
    .order('created_at', { ascending: false })
    .limit(50)

  return <OrdersClient tenantId={tenant.id} initialOrders={orders ?? []} />
}

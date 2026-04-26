import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export default async function MerchantLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/${slug}/login`)

  // Verify user belongs to this tenant
  const service = createServiceClient()
  const { data: tenant } = await service
    .from('tenants')
    .select('id, name')
    .eq('slug', slug)
    .single()

  if (!tenant) redirect(`/${slug}/login`)

  const { data: tenantUser } = await service
    .from('tenant_users')
    .select('id')
    .eq('tenant_id', tenant.id)
    .eq('user_id', user.id)
    .single()

  if (!tenantUser) redirect(`/${slug}/login`)

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b px-6 py-3 flex items-center justify-between">
        <span className="font-bold text-lg">{tenant.name}</span>
        <div className="flex gap-4 text-sm">
          <a href={`/${slug}`} className="hover:underline">Commandes</a>
          <a href={`/${slug}/menu`} className="hover:underline">Menu</a>
          <a href={`/${slug}/stats`} className="hover:underline">Stats</a>
        </div>
      </nav>
      <main className="p-6">{children}</main>
    </div>
  )
}

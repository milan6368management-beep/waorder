import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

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

  // Use cookie-bound client for both queries — RLS acts as defense-in-depth.
  // merchant_read_own policy on tenants allows reads when user is in tenant_users.
  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name')
    .eq('slug', slug)
    .single()

  if (!tenant) redirect(`/${slug}/login`)

  const { data: tenantUser } = await supabase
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
          <Link href={`/${slug}`} className="hover:underline">Commandes</Link>
          <Link href={`/${slug}/menu`} className="hover:underline">Menu</Link>
          <Link href={`/${slug}/stats`} className="hover:underline">Stats</Link>
        </div>
      </nav>
      <main className="p-6">{children}</main>
    </div>
  )
}

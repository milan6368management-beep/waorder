import { createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function AdminPage() {
  const supabase = createServiceClient()
  const { data: tenants } = await supabase
    .from('tenants')
    .select('id, name, slug, active, plan, created_at')
    .order('created_at', { ascending: false })

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Clients ({tenants?.length ?? 0})</h1>
        <Link href="/admin/tenants/new" className="bg-black text-white px-4 py-2 rounded-lg text-sm">
          + Nouveau client
        </Link>
      </div>
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        {tenants?.map((tenant, i) => (
          <div key={tenant.id} className={`flex items-center justify-between px-5 py-4 ${i > 0 ? 'border-t' : ''}`}>
            <div>
              <span className="font-medium">{tenant.name}</span>
              <span className="ml-2 text-sm text-gray-500">/{tenant.slug}</span>
              <span className={`ml-3 text-xs px-2 py-0.5 rounded-full ${tenant.active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                {tenant.active ? 'Actif' : 'Inactif'}
              </span>
              <span className="ml-2 text-xs text-gray-400">{tenant.plan}</span>
            </div>
            <div className="flex gap-3">
              <Link href={`/admin/tenants/${tenant.id}/flow`} className="text-sm underline">Flow</Link>
              <Link href={`/${tenant.slug}`} className="text-sm underline" target="_blank">Dashboard</Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

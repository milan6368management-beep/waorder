import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const adminEmail = process.env.ADMIN_EMAIL
  if (!user || !adminEmail || user.email !== adminEmail) redirect('/admin/login')

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-black text-white px-6 py-3 flex items-center gap-6">
        <span className="font-bold">WaOrder Admin</span>
        <Link href="/admin" className="text-sm hover:underline">Tenants</Link>
        <Link href="/admin/tenants/new" className="text-sm hover:underline">+ Nouveau</Link>
      </nav>
      <main className="p-6">{children}</main>
    </div>
  )
}

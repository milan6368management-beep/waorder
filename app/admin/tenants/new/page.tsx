'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface FormState {
  name: string
  slug: string
  whatsapp_number: string
  phone_support: string
  merchant_email: string
  delivery_enabled: boolean
  plan: 'starter' | 'pro'
}

const initialState: FormState = {
  name: '',
  slug: '',
  whatsapp_number: '',
  phone_support: '',
  merchant_email: '',
  delivery_enabled: false,
  plan: 'starter',
}

export default function NewTenantPage() {
  const router = useRouter()
  const [form, setForm] = useState<FormState>(initialState)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const target = e.target
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      setForm(prev => ({ ...prev, [target.name]: target.checked }))
    } else {
      setForm(prev => ({ ...prev, [target.name]: target.value }))
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/admin/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })

      if (!res.ok) {
        const data = await res.json() as { error?: string }
        setError(data.error ?? 'Erreur inconnue')
        return
      }

      router.push('/admin')
    } catch {
      setError('Erreur réseau')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold mb-6">Nouveau client</h1>
      <form onSubmit={(e) => void handleSubmit(e)} className="bg-white rounded-xl shadow-sm p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="name">Nom du restaurant</label>
          <input
            id="name"
            name="name"
            type="text"
            required
            value={form.name}
            onChange={handleChange}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black"
            placeholder="Chez Marcel"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="slug">Slug (URL)</label>
          <input
            id="slug"
            name="slug"
            type="text"
            required
            value={form.slug}
            onChange={handleChange}
            pattern="[a-z0-9-]+"
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black"
            placeholder="chez-marcel"
          />
          <p className="text-xs text-gray-400 mt-1">Minuscules, chiffres et tirets uniquement</p>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="whatsapp_number">Numéro WhatsApp Business</label>
          <input
            id="whatsapp_number"
            name="whatsapp_number"
            type="text"
            required
            value={form.whatsapp_number}
            onChange={handleChange}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black"
            placeholder="+41791234567"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="phone_support">Numéro support client</label>
          <input
            id="phone_support"
            name="phone_support"
            type="text"
            required
            value={form.phone_support}
            onChange={handleChange}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black"
            placeholder="+41791234567"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="merchant_email">Email du restaurateur</label>
          <input
            id="merchant_email"
            name="merchant_email"
            type="email"
            required
            value={form.merchant_email}
            onChange={handleChange}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black"
            placeholder="patron@chez-marcel.ch"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="plan">Plan</label>
          <select
            id="plan"
            name="plan"
            value={form.plan}
            onChange={handleChange}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black"
          >
            <option value="starter">Starter</option>
            <option value="pro">Pro</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <input
            id="delivery_enabled"
            name="delivery_enabled"
            type="checkbox"
            checked={form.delivery_enabled}
            onChange={handleChange}
            className="rounded"
          />
          <label className="text-sm font-medium" htmlFor="delivery_enabled">Livraison activée</label>
        </div>

        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
        )}

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={loading}
            className="bg-black text-white px-5 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
          >
            {loading ? 'Création...' : 'Créer le client'}
          </button>
          <button
            type="button"
            onClick={() => router.push('/admin')}
            className="border px-5 py-2 rounded-lg text-sm font-medium hover:bg-gray-50"
          >
            Annuler
          </button>
        </div>
      </form>
    </div>
  )
}

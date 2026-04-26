'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export interface ItemWithCategory {
  id: string
  name_fr: string
  price_chf: number
  available: boolean
  categories: { name_fr: string } | null
}

export function MenuToggleClient({ items }: { items: ItemWithCategory[] }) {
  const [availability, setAvailability] = useState<Record<string, boolean>>(
    Object.fromEntries(items.map((i) => [i.id, i.available]))
  )

  async function toggle(id: string) {
    const current = availability[id] ?? false
    const next = !current
    setAvailability((prev) => ({ ...prev, [id]: next }))
    const supabase = createClient()
    const { error } = await supabase.from('items').update({ available: next }).eq('id', id)
    if (error) {
      setAvailability((prev) => ({ ...prev, [id]: current }))
      console.error('Toggle failed:', error.message)
    }
  }

  const byCategory = items.reduce<Record<string, ItemWithCategory[]>>((acc, item) => {
    const cat = item.categories?.name_fr ?? 'Autres'
    const existing = acc[cat]
    if (existing === undefined) {
      acc[cat] = [item]
    } else {
      existing.push(item)
    }
    return acc
  }, {})

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Disponibilité du menu</h1>
      {Object.entries(byCategory).map(([category, categoryItems]) => (
        <div key={category} className="mb-6">
          <h2 className="text-sm font-semibold text-gray-500 uppercase mb-3">{category}</h2>
          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            {categoryItems.map((item, i) => {
              const isAvailable = availability[item.id] ?? item.available
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between px-5 py-4 ${i > 0 ? 'border-t' : ''}`}
                >
                  <div>
                    <span className={isAvailable ? '' : 'line-through text-gray-400'}>
                      {item.name_fr}
                    </span>
                    <span className="ml-2 text-sm text-gray-500">
                      CHF {Number(item.price_chf).toFixed(2)}
                    </span>
                  </div>
                  <button
                    onClick={() => void toggle(item.id)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      isAvailable ? 'bg-black' : 'bg-gray-200'
                    }`}
                    aria-label={isAvailable ? `Désactiver ${item.name_fr}` : `Activer ${item.name_fr}`}
                    aria-pressed={isAvailable}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        isAvailable ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

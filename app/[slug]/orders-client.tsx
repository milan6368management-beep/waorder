'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Order, CartItem, OrderStatus } from '@/lib/supabase/types'

const STATUS_LABELS: Record<OrderStatus, string> = {
  received: 'Reçue',
  preparing: 'En préparation',
  ready: 'Prête',
  delivered: 'Livrée',
  cancelled: 'Annulée',
}

const STATUS_NEXT: Partial<Record<OrderStatus, OrderStatus>> = {
  received: 'preparing',
  preparing: 'ready',
  ready: 'delivered',
}

const STATUS_COLORS: Record<OrderStatus, string> = {
  received: 'bg-yellow-100 text-yellow-800',
  preparing: 'bg-blue-100 text-blue-800',
  ready: 'bg-green-100 text-green-800',
  delivered: 'bg-gray-100 text-gray-600',
  cancelled: 'bg-red-100 text-red-600',
}

const ACTIVE_STATUSES: OrderStatus[] = ['received', 'preparing', 'ready']

export function OrdersClient({
  tenantId,
  initialOrders,
}: {
  tenantId: string
  initialOrders: Order[]
}) {
  const [orders, setOrders] = useState<Order[]>(initialOrders)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('orders')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `tenant_id=eq.${tenantId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setOrders((prev) => [payload.new as Order, ...prev])
          }
          if (payload.eventType === 'UPDATE') {
            setOrders((prev) =>
              prev.map((o) => (o.id === (payload.new as Order).id ? (payload.new as Order) : o))
            )
          }
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [tenantId])

  async function advanceStatus(order: Order) {
    const next = STATUS_NEXT[order.status]
    if (!next) return
    const supabase = createClient()
    await supabase.from('orders').update({ status: next }).eq('id', order.id)
  }

  const active = orders.filter((o): o is Order => ACTIVE_STATUSES.includes(o.status))

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Commandes en cours ({active.length})</h1>
      {active.length === 0 && (
        <p className="text-gray-500">Aucune commande en cours.</p>
      )}
      <div className="grid gap-4">
        {active.map((order) => {
          const nextStatus = STATUS_NEXT[order.status]
          return (
            <div key={order.id} className="bg-white rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <span
                    className={`text-xs font-medium px-2 py-1 rounded-full ${STATUS_COLORS[order.status]}`}
                  >
                    {STATUS_LABELS[order.status]}
                  </span>
                  <span className="ml-3 text-sm text-gray-500">
                    {new Date(order.created_at).toLocaleTimeString('fr-CH', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <span className="font-bold">CHF {Number(order.total_chf).toFixed(2)}</span>
              </div>
              <div className="text-sm text-gray-700 mb-3">
                {(order.items as CartItem[]).map((item, i) => (
                  <div key={i}>
                    &bull; {item.name_fr} &times; {item.quantity}
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500">
                  {order.type === 'delivery'
                    ? `\u{1F6F5} ${order.delivery_address}`
                    : '\u{1F961} \u{00C0} emporter'}
                </span>
                {nextStatus !== undefined && (
                  <button
                    onClick={() => void advanceStatus(order)}
                    className="text-sm bg-black text-white px-4 py-1.5 rounded-lg"
                  >
                    &rarr; {STATUS_LABELS[nextStatus]}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

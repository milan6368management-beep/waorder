export type OrderStatus = 'received' | 'preparing' | 'ready' | 'delivered' | 'cancelled'
export type PaymentStatus = 'pending' | 'paid' | 'failed'
export type OrderType = 'takeaway' | 'delivery'
export type TenantPlan = 'starter' | 'pro'
export type DeliveryStatus = 'none' | 'pending' | 'in_progress' | 'delivered'

export interface Tenant {
  id: string
  name: string
  slug: string
  whatsapp_number: string
  phone_support: string
  delivery_enabled: boolean
  uber_direct_enabled: boolean
  active: boolean
  plan: TenantPlan
  commission_rate: number
  created_at: string
}

export interface Menu {
  id: string
  tenant_id: string
  name: string
  active: boolean
  valid_hours_start: string | null
  valid_hours_end: string | null
}

export interface Category {
  id: string
  menu_id: string
  tenant_id: string
  name_fr: string
  name_de: string
  position: number
  active: boolean
}

export interface Item {
  id: string
  category_id: string
  tenant_id: string
  name_fr: string
  name_de: string
  description_fr: string
  description_de: string
  price_chf: number
  available: boolean
  position: number
}

export interface ItemOption {
  id: string
  item_id: string
  tenant_id: string
  name_fr: string
  name_de: string
  price_chf: number
  available: boolean
}

export interface Session {
  id: string
  tenant_id: string
  customer_phone: string
  state: string
  cart: CartItem[]
  unrecognized_count: number
  delivery_address: string | null
  order_type: OrderType | null
  created_at: string
  updated_at: string
  expires_at: string
  pending_category_id?: string
  pending_item_id?: string
}

export interface CartItem {
  item_id: string
  name_fr: string
  price_chf: number
  quantity: number
  options: { name_fr: string; price_chf: number }[]
}

export interface Order {
  id: string
  tenant_id: string
  session_id: string | null
  customer_phone: string
  items: CartItem[]
  total_chf: number
  type: OrderType
  delivery_address: string | null
  payment_status: PaymentStatus
  payment_provider: string
  stripe_session_id: string | null
  delivery_status: DeliveryStatus
  uber_tracking_url: string | null
  status: OrderStatus
  created_at: string
}

export interface Flow {
  id: string
  tenant_id: string
  flow_json: FlowJson
  updated_at: string
}

export interface FlowJson {
  initial: string
  nodes: Record<string, FlowNode>
}

export interface FlowNode {
  message: string
  options?: FlowOption[]
  input?: boolean
  next?: string
}

export interface FlowOption {
  key: string
  label: string
  next: string
}

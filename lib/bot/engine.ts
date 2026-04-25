import type { BotContext, BotResult } from '@/lib/bot/types'
import type { CartItem, Session, FlowJson } from '@/lib/supabase/types'

const ESCALATION_KEYWORDS = ['problème', 'probleme', 'aide', 'help', 'erreur', 'annuler']

export async function processMessage(message: string, ctx: BotContext): Promise<BotResult> {
  const { tenant, session, flow, categories, items } = ctx
  const input = message.trim().toLowerCase()

  const base: BotResult = {
    reply: '',
    nextState: session.state,
    cart: session.cart,
    sessionUpdates: {},
    shouldCreateOrder: false,
    shouldEscalate: false,
  }

  // Escalation keywords always win
  if (input && ESCALATION_KEYWORDS.some((k) => input.includes(k))) {
    return escalate(base, tenant.phone_support)
  }

  // Escalate after 2 consecutive unrecognized (unrecognized_count >= 1 means this is the 2nd)
  if (
    session.unrecognized_count >= 1 &&
    input &&
    !matchesKnownInput(input, session.state, flow, categories, items)
  ) {
    return escalate(base, tenant.phone_support)
  }

  switch (session.state) {
    case 'ACCUEIL':
      return handleAccueil(input, base, flow, tenant.phone_support)
    case 'MENU':
      return handleMenu(input, base, categories)
    case 'CATEGORIE':
      return handleCategorie(input, base, session, items)
    case 'ARTICLE':
      return handleArticle(input, base, session, ctx)
    case 'PANIER':
      return handlePanier(input, base, session.cart, tenant.delivery_enabled)
    case 'TYPE_COMMANDE':
      return handleTypeCommande(input, base, tenant.delivery_enabled)
    case 'ADRESSE_LIVRAISON':
      return handleAdresse(message, base)
    case 'RECAP':
      return handleRecap(input, base, session)
    case 'PAIEMENT':
      return { ...base, reply: 'En attente de votre paiement... 💳', nextState: 'PAIEMENT' }
    case 'ESCALADE': {
      const node = flow.nodes['ESCALADE']
      const msg = node
        ? resolvePlaceholders(node.message, tenant.phone_support)
        : `Appelez le ${tenant.phone_support} 📞`
      return { ...base, reply: msg, nextState: 'ESCALADE', shouldEscalate: true }
    }
    default:
      return handleAccueil('', base, flow, tenant.phone_support)
  }
}

function escalate(base: BotResult, phoneSupport: string): BotResult {
  return {
    ...base,
    reply: `Un souci ? Appelez directement le ${phoneSupport} 📞`,
    shouldEscalate: true,
    sessionUpdates: { ...base.sessionUpdates, unrecognized_count: 0 },
  }
}

function handleAccueil(
  input: string,
  base: BotResult,
  flow: FlowJson,
  phone: string,
): BotResult {
  const node = flow.nodes['ACCUEIL']
  if (!node) {
    return { ...base, reply: `Bonjour ! Envoyez "1" pour commander.`, nextState: 'ACCUEIL' }
  }
  if (!input) {
    return { ...base, reply: resolvePlaceholders(node.message, phone), nextState: 'ACCUEIL' }
  }
  const option = node.options?.find((o) => o.key === input)
  if (!option) return unrecognized(base)
  if (option.next === 'ESCALADE') return escalate(base, phone)
  return { ...base, nextState: option.next, sessionUpdates: { unrecognized_count: 0 } }
}

function handleMenu(
  input: string,
  base: BotResult,
  categories: BotContext['categories'],
): BotResult {
  const list = categories.map((c, i) => `${i + 1}. ${c.name_fr}`).join('\n')
  if (!input) {
    return { ...base, reply: `Choisissez une catégorie :\n${list}`, nextState: 'MENU' }
  }
  const idx = parseInt(input, 10) - 1
  if (isNaN(idx) || idx < 0 || idx >= categories.length) return unrecognized(base)
  const category = categories[idx]!
  return {
    ...base,
    nextState: 'CATEGORIE',
    sessionUpdates: {
      unrecognized_count: 0,
      ...({ pending_category_id: category.id } as unknown as Partial<Session>),
    },
  }
}

function handleCategorie(
  input: string,
  base: BotResult,
  session: Session,
  items: BotContext['items'],
): BotResult {
  const categoryId = (session as unknown as Record<string, unknown>).pending_category_id as
    | string
    | undefined
  const categoryItems = categoryId
    ? items.filter((i) => i.category_id === categoryId && i.available)
    : []
  const list = categoryItems
    .map((item, i) => `${i + 1}. ${item.name_fr} — CHF ${item.price_chf.toFixed(2)}`)
    .join('\n')

  if (!input) {
    return { ...base, reply: `${list}\n\n0 = retour au menu`, nextState: 'CATEGORIE' }
  }
  if (input === '0') return { ...base, nextState: 'MENU' }
  const idx = parseInt(input, 10) - 1
  if (isNaN(idx) || idx < 0 || idx >= categoryItems.length) return unrecognized(base)
  const item = categoryItems[idx]!
  return {
    ...base,
    nextState: 'ARTICLE',
    sessionUpdates: {
      unrecognized_count: 0,
      ...({ pending_item_id: item.id } as unknown as Partial<Session>),
    },
  }
}

function handleArticle(
  input: string,
  base: BotResult,
  session: Session,
  ctx: BotContext,
): BotResult {
  const itemId = (session as unknown as Record<string, unknown>).pending_item_id as
    | string
    | undefined
  const item = itemId ? ctx.items.find((i) => i.id === itemId) : undefined
  if (!item) return unrecognized(base)

  const itemOptions = ctx.options.filter((o) => o.item_id === item.id && o.available)
  const optsList = itemOptions.length
    ? '\n\nOptions :\n' +
      itemOptions
        .map((o, i) => `${i + 1}. ${o.name_fr} +CHF ${o.price_chf.toFixed(2)}`)
        .join('\n')
    : ''

  if (!input) {
    return {
      ...base,
      reply: `*${item.name_fr}* — CHF ${item.price_chf.toFixed(2)}${optsList}\n\nAjouter au panier ? (O/N)`,
      nextState: 'ARTICLE',
    }
  }
  if (input === 'o' || input === 'oui') {
    const cartItem: CartItem = {
      item_id: item.id,
      name_fr: item.name_fr,
      price_chf: item.price_chf,
      quantity: 1,
      options: [],
    }
    return {
      ...base,
      reply: `✅ ${item.name_fr} ajouté !\n\nO = continuer | 1 = voir panier | 2 = commander`,
      nextState: 'PANIER',
      cart: [...base.cart, cartItem],
      sessionUpdates: { unrecognized_count: 0 },
    }
  }
  if (input === 'n' || input === 'non') {
    return { ...base, nextState: 'CATEGORIE', sessionUpdates: { unrecognized_count: 0 } }
  }
  return unrecognized(base)
}

function handlePanier(
  input: string,
  base: BotResult,
  cart: CartItem[],
  deliveryEnabled: boolean,
): BotResult {
  if (!input || input === 'o') return { ...base, nextState: 'MENU' }
  if (input === '1') {
    return {
      ...base,
      reply: `🛒 Votre panier :\n${formatCart(cart)}\n\nO = continuer | 2 = commander`,
      nextState: 'PANIER',
    }
  }
  if (input === '2') {
    if (deliveryEnabled) {
      return {
        ...base,
        reply: '1 = À emporter 🥡 | 2 = Livraison 🛵',
        nextState: 'TYPE_COMMANDE',
      }
    }
    return { ...base, nextState: 'RECAP', sessionUpdates: { order_type: 'takeaway' } }
  }
  return unrecognized(base)
}

function handleTypeCommande(
  input: string,
  base: BotResult,
  deliveryEnabled: boolean,
): BotResult {
  if (input === '1') return { ...base, nextState: 'RECAP', sessionUpdates: { order_type: 'takeaway' } }
  if (input === '2' && deliveryEnabled) {
    return {
      ...base,
      reply: 'Entrez votre adresse de livraison 📍',
      nextState: 'ADRESSE_LIVRAISON',
      sessionUpdates: { order_type: 'delivery' },
    }
  }
  return unrecognized(base)
}

function handleAdresse(address: string, base: BotResult): BotResult {
  if (!address.trim()) {
    return { ...base, reply: 'Entrez votre adresse de livraison 📍', nextState: 'ADRESSE_LIVRAISON' }
  }
  return { ...base, nextState: 'RECAP', sessionUpdates: { delivery_address: address.trim() } }
}

function handleRecap(input: string, base: BotResult, session: Session): BotResult {
  if (!input) {
    const summary = formatCart(session.cart)
    const total = session.cart.reduce(
      (sum, i) =>
        sum + i.price_chf * i.quantity + i.options.reduce((s, o) => s + o.price_chf, 0),
      0,
    )
    const type =
      session.order_type === 'delivery'
        ? `🛵 Livraison : ${session.delivery_address}`
        : '🥡 À emporter'
    return {
      ...base,
      reply: `📋 Récapitulatif :\n${summary}\n\n${type}\n\n*Total : CHF ${total.toFixed(2)}*\n\nConfirmer ? (O/N)`,
      nextState: 'RECAP',
    }
  }
  if (input === 'o' || input === 'oui') {
    return { ...base, nextState: 'PAIEMENT', shouldCreateOrder: true }
  }
  if (input === 'n' || input === 'non') return { ...base, nextState: 'MENU' }
  return unrecognized(base)
}

function formatCart(cart: CartItem[]): string {
  if (!cart.length) return '(vide)'
  return cart
    .map((i) => {
      const opts = i.options.length
        ? ` (${i.options.map((o) => o.name_fr).join(', ')})`
        : ''
      return `• ${i.name_fr}${opts} — CHF ${i.price_chf.toFixed(2)}`
    })
    .join('\n')
}

function unrecognized(base: BotResult): BotResult {
  const currentCount =
    ((base.sessionUpdates as Record<string, unknown>).unrecognized_count as number | undefined) ??
    0
  return {
    ...base,
    reply: 'Je n\'ai pas compris. Tapez "aide" pour être mis en relation.',
    sessionUpdates: {
      ...base.sessionUpdates,
      ...({ unrecognized_count: currentCount + 1 } as unknown as Partial<Session>),
    },
  }
}

function matchesKnownInput(
  input: string,
  state: string,
  flow: FlowJson,
  categories: BotContext['categories'],
  items: BotContext['items'],
): boolean {
  const node = flow.nodes[state]
  if (node?.options?.some((o) => o.key === input)) return true
  if (state === 'MENU') return !isNaN(parseInt(input, 10))
  if (state === 'CATEGORIE') return !isNaN(parseInt(input, 10)) || input === '0'
  if (state === 'ARTICLE') return ['o', 'oui', 'n', 'non'].includes(input)
  if (state === 'PANIER') return ['o', '1', '2'].includes(input)
  if (state === 'TYPE_COMMANDE') return ['1', '2'].includes(input)
  if (state === 'RECAP') return ['o', 'oui', 'n', 'non'].includes(input)
  // suppress unused warning
  void categories
  void items
  return false
}

function resolvePlaceholders(message: string, phoneSupport: string): string {
  return message.replace('{phone_support}', phoneSupport)
}


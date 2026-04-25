# WaOrder — Design Spec v1.0
*Date: 2026-04-26 | Author: Milan West*

## Concept

Service SaaS B2B permettant aux commerces (snacks, restaurants, boulangeries) de recevoir des commandes directement via WhatsApp, en take away ou livraison. Milan est l'opérateur : il onboarde les commerçants, crée les menus, configure les bots, et assure la maintenance.

---

## Business Model

- **Abonnement mensuel** : Starter CHF 79/mois / Pro CHF 149/mois
- **Commission transactionnelle** : 1.5% par commande (prélevée mensuellement)
- **Onboarding** : inclut shooting produits + création menu digital + configuration bot
- **Maintenance** : incluse dans l'abonnement (Milan gère)

### Tarifs vs concurrents
| Concurrent | Prix | Type |
|---|---|---|
| OrderInWhats | €25/mois | DIY, pas Twint |
| WhatsApp Food | $19/mois | Menu seulement |
| OlaClick | ~€20/mois | LatAm, pas CH |
| **WaOrder** | **CHF 79-149/mois** | **Managed, Twint, Uber Direct** |

Positionnement premium justifié par le service clé en main (vs DIY concurrents).

---

## Géographie & Stack

- **Lancement** : Suisse (CHF, FR/DE, Twint)
- **Stack** : Next.js 15 + TypeScript strict + Supabase + Vercel + Stripe + Datatrans (Twint) + WhatsApp Cloud API (Meta) + Uber Direct API

---

## Architecture

```
CLIENT WHATSAPP
      ↓
WhatsApp Cloud API (Meta)
      ↓
Webhook Handler (Next.js API route /api/whatsapp/[tenantId])
      ↓
Bot Engine (arbre de décision JSON)
      ↓ ↓ ↓
  Supabase   PaymentProvider   Uber Direct API
  (menus,    (Stripe v1,        (optionnel par
  sessions,   Datatrans v2)      tenant)
  orders)
      ↓
Dashboard Web (Next.js app router)
      ↓
Commerçant (WhatsApp notifications + dashboard)
```

**Isolation** : un tenant = un commerçant = un numéro WhatsApp. RLS Supabase garantit l'isolation des données. Milan (admin) voit tous les tenants.

---

## Base de données (Supabase)

### Tables

**`tenants`**
```
id, name, slug, whatsapp_number, phone_support,
uber_direct_enabled, delivery_enabled, active,
plan (starter|pro), commission_rate, created_at
```

**`menus`**
```
id, tenant_id, name, active, valid_hours_start, valid_hours_end
```

**`categories`**
```
id, menu_id, tenant_id, name_fr, name_de, position, active
```

**`items`**
```
id, category_id, tenant_id, name_fr, name_de,
description_fr, description_de, price_chf, available, position
```

**`options`** (suppléments, tailles)
```
id, item_id, tenant_id, name_fr, name_de, price_chf, available
```

**`sessions`** (conversations actives)
```
id, tenant_id, customer_phone, state, cart (jsonb),
created_at, updated_at, expires_at
```

**`orders`** (commandes validées — conservées pour comptabilité)
```
id, tenant_id, session_id, customer_phone,
items (jsonb), total_chf, type (takeaway|delivery),
delivery_address, payment_status, payment_provider,
delivery_status, uber_tracking_url, created_at
```

**`flows`** (arbre de décision par tenant)
```
id, tenant_id, flow_json (jsonb), updated_at
```

### Purge automatique (RGPD / LPD Suisse)
- **Sessions** : suppression automatique toutes les 7 jours via Vercel Cron
- **Messages logs** : éphémères, jamais persistés
- **Orders** : conservées (obligation légale comptable)
- Cron job : `DELETE FROM sessions WHERE expires_at < NOW() - INTERVAL '7 days'`

---

## Bot Engine

Arbre de décision JSON stocké dans `flows.flow_json`. Chaque message entrant → lecture état courant → exécution nœud → envoi réponse → mise à jour état.

### Flow type (takeaway)

```
ACCUEIL
  "Bonjour 👋 Tapez 1 pour commander, 2 pour nous appeler"
  [1] → MENU
  [2] → ESCALADE

MENU
  Liste numérotée des catégories
  [num] → CATEGORIE

CATEGORIE
  Liste numérotée des articles + prix CHF
  [num] → ARTICLE
  [0] → MENU (retour)

ARTICLE
  Nom + prix + options disponibles numérotées
  "Ajouter au panier ? (O/N)"
  [O] → PANIER_AJOUT
  [N] → CATEGORIE

PANIER_AJOUT
  "Ajouté ✅ Encore quelque chose ?"
  "O=continuer | 1=voir panier | 2=commander"
  [O] → MENU
  [1] → RECAP_PANIER
  [2] → TYPE_COMMANDE

TYPE_COMMANDE (si delivery_enabled)
  "1=À emporter 🥡 | 2=Livraison 🛵"
  [1] → RECAP
  [2] → ADRESSE_LIVRAISON

ADRESSE_LIVRAISON
  "Entrez votre adresse de livraison"
  [text] → RECAP

RECAP
  Récapitulatif complet + total CHF
  "Confirmer ? (O/N)"
  [O] → PAIEMENT
  [N] → MENU

PAIEMENT
  Lien de paiement généré + envoyé dans WhatsApp
  [webhook paiement OK] → CONFIRMATION

CONFIRMATION
  "✅ Commande reçue ! Prêt dans ~20min. Merci !"
  → notification dashboard commerçant
  → session fermée
```

### Escalade
À tout moment, si message non reconnu 2x consécutifs ou mot-clé "problème" / "aide" / "help" :
> "Un souci ? Appelez directement le [phone_support] 📞"

Session reste ouverte, commerçant peut reprendre manuellement si besoin.

### Sessions
- Expire après 30min d'inactivité (`expires_at = NOW() + 30min`)
- Retour après expiration → nouveau flow depuis ACCUEIL

---

## Paiements (Payment Layer modulaire)

Interface commune `PaymentProvider` :
```typescript
interface PaymentProvider {
  createPaymentLink(order: Order): Promise<string>
  handleWebhook(payload: unknown): Promise<PaymentResult>
}
```

**v1 — StripeProvider** (carte + Apple Pay)
- Stripe Checkout Session → lien envoyé dans WhatsApp
- Webhook `/api/webhooks/stripe` → confirme commande

**v2 — DatatransProvider** (Twint + carte)
- Même interface, branché sans toucher au Bot Engine
- Activation par tenant dans `tenants.payment_provider`

---

## Livraison Uber Direct (optionnel)

Activé via `tenants.uber_direct_enabled = true`.

À la confirmation de commande :
1. Appel API Uber Direct → création livraison
2. Récupération lien tracking
3. Envoi client dans WhatsApp : "Votre livreur est en route 🛵 [lien tracking]"

Si désactivé → commerçant livre lui-même, aucune intégration.

---

## Dashboard Web

URL : `app.waorder.ch/[slug]`
Auth : Supabase magic link (email)

### Commerçant
- **Commandes** : liste temps réel (Supabase Realtime), statuts (reçue → en préparation → prête → livrée), bouton "Marquer prête"
- **Menu** : toggle disponible/indispo par article (rupture de stock rapide)
- **Stats** : CA jour/semaine, nb commandes, top articles

### Admin (Milan uniquement)
- Vue tous les tenants
- Éditeur flow JSON par commerçant
- Vue globale commandes + revenus + commissions

---

## Infrastructure & Coûts

| Service | Coût v1 (1 client) | Coût v2 (10 clients) |
|---|---|---|
| Vercel | $0 | $20/mois |
| Supabase | $0 | $25/mois |
| WhatsApp Cloud API | $0 (1000 conv/mois offertes) | ~$40/mois |
| Stripe | 1.5% + CHF 0.30/transaction | idem |
| Datatrans (Twint) | CHF 25 activation one-time | idem |
| Domaine | ~CHF 10 one-time | idem |
| **Total fixe** | **CHF 35** | **~$85/mois** |
| **Revenus** | **CHF 79/mois** | **CHF 790/mois** |

---

## Onboarding d'un nouveau commerçant (Milan)

1. Shooting produits sur place
2. Création du tenant dans admin dashboard
3. Configuration du menu (catégories, articles, options, prix)
4. Création du flow JSON (arbre de décision)
5. Activation numéro WhatsApp Business (compte Meta commerçant)
6. Test end-to-end commande → paiement → confirmation
7. QR code généré + remis au commerçant (Instagram, vitrine, table)
8. Go live

---

## Phases d'implémentation

- **Phase 1** : Scaffold projet + Supabase schema + auth admin
- **Phase 2** : WhatsApp webhook + Bot Engine (arbre de décision)
- **Phase 3** : Dashboard commerçant (commandes temps réel + menu toggle)
- **Phase 4** : Stripe paiement + lien dans WhatsApp
- **Phase 5** : Dashboard admin + éditeur flow JSON
- **Phase 6** : Uber Direct intégration (optionnel par tenant)
- **Phase 7** : Datatrans / Twint (payment provider v2)
- **Phase 8** : QR code génération + page landing par commerçant

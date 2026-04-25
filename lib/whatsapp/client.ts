import 'server-only'
import { createHmac, timingSafeEqual } from 'crypto'

const WHATSAPP_API_URL = 'https://graph.facebook.com/v19.0'

export interface WhatsAppMessage {
  from: string
  text: string
  messageId: string
}

export function parseIncomingMessage(body: unknown): WhatsAppMessage | null {
  try {
    const payload = body as {
      entry?: {
        changes?: {
          value: {
            messages?: { from: string; id: string; text?: { body: string }; type: string }[]
          }
        }[]
      }[]
    }
    const change = payload.entry?.[0]?.changes?.[0]
    if (!change) return null

    const message = change.value.messages?.[0]
    if (!message || message.type !== 'text') return null

    return {
      from: message.from,
      text: message.text?.body ?? '',
      messageId: message.id,
    }
  } catch {
    return null
  }
}

export async function sendTextMessage(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  text: string
): Promise<void> {
  const res = await fetch(`${WHATSAPP_API_URL}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body: text },
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`WhatsApp API error ${res.status}: ${err}`)
  }
}

export function verifyWebhookSignature(
  payload: string,
  signature: string,
  appSecret: string
): boolean {
  try {
    const expected = 'sha256=' + createHmac('sha256', appSecret).update(payload).digest('hex')
    const a = Buffer.from(expected)
    const b = Buffer.from(signature)
    if (a.length !== b.length) return false
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

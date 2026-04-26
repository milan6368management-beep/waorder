'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function AdminLoginPage() {
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const adminEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? ''

  async function handleLogin() {
    setLoading(true)
    try {
      const supabase = createClient()
      await supabase.auth.signInWithOtp({
        email: adminEmail,
        options: { emailRedirectTo: `${window.location.origin}/admin` },
      })
      setSent(true)
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Lien envoyé à {adminEmail}</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <button
        onClick={() => void handleLogin()}
        disabled={loading}
        className="bg-black text-white px-6 py-3 rounded-lg font-medium disabled:opacity-50"
      >
        {loading ? 'Envoi...' : 'Connexion admin'}
      </button>
    </div>
  )
}

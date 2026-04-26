'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function AdminLoginPage() {
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const adminEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? ''

  async function handleLogin() {
    setLoading(true)
    setError('')
    try {
      const supabase = createClient()
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: adminEmail,
        options: { emailRedirectTo: `${window.location.origin}/admin` },
      })
      if (otpError) {
        setError(otpError.message)
        return
      }
      setSent(true)
    } catch {
      setError('Erreur réseau')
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
      <div className="flex flex-col items-center gap-3">
        <button
          onClick={() => void handleLogin()}
          disabled={loading}
          className="bg-black text-white px-6 py-3 rounded-lg font-medium disabled:opacity-50"
        >
          {loading ? 'Envoi...' : 'Connexion admin'}
        </button>
        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
        )}
      </div>
    </div>
  )
}

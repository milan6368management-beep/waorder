'use client'
import { useState, useRef } from 'react'

interface Props {
  tenantId: string
  initialJson: unknown
}

export default function FlowEditorClient({ tenantId, initialJson }: Props) {
  const [value, setValue] = useState(() => JSON.stringify(initialJson, null, 2))
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)
  const [jsonError, setJsonError] = useState<string | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setValue(e.target.value)
    setJsonError(null)
    setSavedMsg(null)
  }

  async function handleSave() {
    setJsonError(null)
    setSavedMsg(null)

    let parsed: unknown
    try {
      parsed = JSON.parse(value) as unknown
    } catch {
      setJsonError('JSON invalide — corrigez avant de sauvegarder.')
      return
    }

    setSaving(true)
    try {
      const res = await fetch(`/api/admin/tenants/${tenantId}/flow`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ flow_json: parsed }),
      })

      if (!res.ok) {
        const data = await res.json() as { error?: string }
        setJsonError(data.error ?? 'Erreur lors de la sauvegarde.')
        return
      }

      setSavedMsg('Sauvegardé')
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      timeoutRef.current = setTimeout(() => setSavedMsg(null), 2000)
    } catch {
      setJsonError('Erreur réseau.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3">
      <textarea
        value={value}
        onChange={handleChange}
        spellCheck={false}
        className="w-full h-[60vh] font-mono text-sm border rounded-xl p-4 focus:outline-none focus:ring-2 focus:ring-black resize-y bg-white"
      />
      {jsonError && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{jsonError}</p>
      )}
      <div className="flex items-center gap-4">
        <button
          onClick={() => void handleSave()}
          disabled={saving}
          className="bg-black text-white px-5 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
        >
          {saving ? 'Sauvegarde...' : 'Sauvegarder'}
        </button>
        {savedMsg && (
          <span className="text-sm text-green-600 font-medium">{savedMsg}</span>
        )}
      </div>
    </div>
  )
}

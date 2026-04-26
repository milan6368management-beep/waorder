import { createServiceClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import FlowEditorClient from './flow-editor-client'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function FlowPage({ params }: PageProps) {
  const { id } = await params
  const supabase = createServiceClient()

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name')
    .eq('id', id)
    .single()

  if (!tenant) notFound()

  const { data: flow } = await supabase
    .from('flows')
    .select('flow_json')
    .eq('tenant_id', id)
    .single()

  const flowJson = flow?.flow_json ?? { initial: 'ACCUEIL', nodes: {} }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">Flow — {tenant.name}</h1>
      <p className="text-sm text-gray-500 mb-6">Éditez le JSON du bot WhatsApp pour ce client.</p>
      <FlowEditorClient tenantId={id} initialJson={flowJson} />
    </div>
  )
}

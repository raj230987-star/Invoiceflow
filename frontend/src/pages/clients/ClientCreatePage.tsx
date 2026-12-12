import { useNavigate } from 'react-router-dom'
import { ClientForm } from '../../components/forms/ClientForm'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { GlassCard } from '../../components/ui/GlassCard'
import { useCreateClient } from '../../hooks/useClients'
import type { ClientCreatePayload } from '../../types'

export function ClientCreatePage() {
  const navigate = useNavigate()
  const createClient = useCreateClient()

  const handleSubmit = async (payload: ClientCreatePayload) => {
    const client = await createClient.mutateAsync(payload)
    navigate(`/clients/${client.id}`, { replace: true })
  }

  return (
    <PageWrapper>
      <PageHeader title="New client" subtitle="Add a client to start invoicing" />
      <GlassCard hoverable={false} className="max-w-3xl">
        <ClientForm onSubmit={handleSubmit} onCancel={() => navigate('/clients')} />
      </GlassCard>
    </PageWrapper>
  )
}

export default ClientCreatePage

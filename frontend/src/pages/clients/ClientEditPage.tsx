import { Link, useNavigate, useParams } from 'react-router-dom'
import { ClientForm } from '../../components/forms/ClientForm'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { GlassCard } from '../../components/ui/GlassCard'
import { Spinner } from '../../components/ui/Spinner'
import { useClient, useUpdateClient } from '../../hooks/useClients'
import { getErrorMessage } from '../../services/api'
import type { ClientCreatePayload } from '../../types'

export function ClientEditPage() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const clientId = Number(id)
  const { data: client, isPending, isError, error } = useClient(clientId)
  const updateClient = useUpdateClient(clientId)

  const handleSubmit = async (payload: ClientCreatePayload) => {
    await updateClient.mutateAsync(payload)
    navigate(`/clients/${clientId}`)
  }

  return (
    <PageWrapper>
      <PageHeader title="Edit client" subtitle={client ? client.name : 'Update client details'} />
      {!Number.isInteger(clientId) || clientId <= 0 || isError ? (
        <GlassCard hoverable={false} className="max-w-3xl">
          <p className="text-red-600">{getErrorMessage(error, 'Client not found')}</p>
          <Link to="/clients" className="mt-4 inline-block text-sm font-medium text-brand-600 hover:underline">
            Back to clients
          </Link>
        </GlassCard>
      ) : isPending ? (
        <div className="flex justify-center py-16 text-brand-600">
          <Spinner size="lg" label="Loading client" />
        </div>
      ) : (
        <GlassCard hoverable={false} className="max-w-3xl">
          <ClientForm
            key={client.id}
            initialClient={client}
            onSubmit={handleSubmit}
            onCancel={() => navigate(`/clients/${clientId}`)}
          />
        </GlassCard>
      )}
    </PageWrapper>
  )
}

export default ClientEditPage

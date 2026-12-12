import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthContext'
import { fetchLegalAcceptances, fetchRequiredLegalDocuments } from './api'
import { missingLegalDocuments } from './helpers'
import {
  LEGAL_ACCEPTANCES_QUERY_KEY,
  LEGAL_DOCUMENTS_QUERY_KEY,
} from './types'

export function useLegalCheck() {
  const { user, isVerified } = useAuth()
  const enabled = Boolean(user?.id && isVerified)

  const documentsQuery = useQuery({
    queryKey: [LEGAL_DOCUMENTS_QUERY_KEY, 'required'],
    queryFn: fetchRequiredLegalDocuments,
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })

  const acceptancesQuery = useQuery({
    queryKey: [LEGAL_ACCEPTANCES_QUERY_KEY, user?.id],
    queryFn: () => fetchLegalAcceptances(user!.id),
    enabled,
    staleTime: 15_000,
  })

  const acceptedIds = new Set(
    (acceptancesQuery.data ?? []).map((acceptance) => acceptance.document_id),
  )
  const missing = documentsQuery.data
    ? missingLegalDocuments(documentsQuery.data, acceptedIds)
    : []

  return {
    missing,
    loading: documentsQuery.isLoading || acceptancesQuery.isLoading,
    error: documentsQuery.error || acceptancesQuery.error,
  }
}

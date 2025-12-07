import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { client } from '@/lib/api/client'
import type { DeskListResponse, DeskStatusResponse } from '@/lib/desks/types'

type UseDesksLiveArgs = {
  organizationId: string | null
  live: boolean
}

export function useDeskStatusQuery(organizationId: string | null) {
  return useQuery<DeskStatusResponse>({
    queryKey: ['deskStatus', organizationId],
    queryFn: async () => {
      const response = await client.api.desks.status.$get()
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load status')
      }
      return result as DeskStatusResponse
    },
    enabled: !!organizationId,
    // Keep status reasonably fresh to drive desk polling interval + last sync display.
    refetchInterval: 10_000,
  })
}

export function useDesksLive({ organizationId, live }: UseDesksLiveArgs) {
  const statusQuery = useDeskStatusQuery(organizationId)
  const [burstUntil, setBurstUntil] = useState<number | null>(null)

  const refetchInterval = useMemo(() => {
    if (!organizationId || !live) return false
    const pollSeconds = statusQuery.data?.pollIntervalSeconds ?? 5
    const baseMs = Math.max(pollSeconds, 1) * 1000
    const now = Date.now()
    const inBurst = burstUntil !== null && now < burstUntil
    return inBurst ? 1000 : baseMs
  }, [organizationId, live, statusQuery.data?.pollIntervalSeconds, burstUntil])

  const desksQuery = useQuery<DeskListResponse>({
    queryKey: ['desks', organizationId],
    queryFn: async () => {
      const response = await client.api.desks.$get()
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load desks')
      }
      return result as DeskListResponse
    },
    enabled: !!organizationId,
    refetchInterval,
  })

  const startBurst = useCallback((ms = 20_000) => {
    setBurstUntil(Date.now() + ms)
  }, [])

  return { desksQuery, statusQuery, startBurst }
}

import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState } from 'react'
import { useAuth } from './auth-provider'
import { client } from '../api/client'
import type { Desk } from '../../../backend/src/db/schema'
import { View } from 'tamagui'
import { ActivityIndicator } from 'react-native'
import { Redirect, usePathname } from 'expo-router'
import type { DeskTwinResponse } from '@desk-manager/shared'

interface DesksContextType {
  desk: (Desk & DeskTwinResponse) | undefined
  desks: Desk[]
  selectedDeskId: string | null
  setSelectedDeskId: (deskId: string | null) => void
}

const DesksContext = createContext<DesksContextType>({
  desk: undefined,
  desks: [],
  selectedDeskId: null,
  setSelectedDeskId: () => {
    /* no-op */
  },
})

export default function DesksProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const pathname = usePathname()

  const { data: desks, isLoading: isDesksLoading } = useQuery<Desk[]>({
    queryKey: ['desks', user?.id],
    queryFn: async () => {
      const response = await client.api.me.desks.$get()
      const result = await response.json()
      return result.desks ?? []
    },
    enabled: !!user?.id,
  })

  const [selectedDeskId, setSelectedDeskId] = useState<string | null>(null)
  useEffect(() => {
    if (desks && desks.length > 0) {
      setSelectedDeskId(desks[0].id)
    }
  }, [desks])

  const { data: deskDetails, isLoading: isDeskDetailsLoading } = useQuery<DeskTwinResponse>({
    queryKey: ['deskDetails', selectedDeskId],
    queryFn: async () => {
      const response = await client.api.desks[':deskId'].$get({
        param: { deskId: selectedDeskId ?? '' },
      })
      const result = await response.json()
      return result as DeskTwinResponse
    },
    enabled: !!selectedDeskId,
  })

  if (isDesksLoading || isDeskDetailsLoading) {
    return (
      <View flex={1} justifyContent="center" alignItems="center">
        <ActivityIndicator />
      </View>
    )
  }

  if (user.organization?.id && (!desks || (desks.length === 0 && pathname !== '/no-desk'))) {
    return <Redirect href="/no-desk" />
  }

  const currentDesk = {
    id: selectedDeskId ?? '',
    ...(desks?.find((desk) => desk.id === selectedDeskId) ?? null),
    ...(deskDetails ?? null),
  } as Desk & DeskTwinResponse

  return (
    <DesksContext.Provider
      value={{ desk: currentDesk, desks: desks ?? [], selectedDeskId, setSelectedDeskId }}
    >
      {children}
    </DesksContext.Provider>
  )
}

export const useDesks = () => {
  const context = useContext(DesksContext)
  if (!context) {
    throw new Error('useDesks must be used within a DesksProvider')
  }
  return context
}

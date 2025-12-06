import { useQuery } from '@tanstack/react-query'
import { createContext, useState } from 'react'
import { useAuth } from './auth-provider'
import { client } from '../api/client'
import type { Desk } from '../../../backend/src/db/schema'
import { View } from 'tamagui'
import { ActivityIndicator } from 'react-native'
import { Redirect, usePathname } from 'expo-router'

interface DesksContextType {
  desks: Desk[]
  selectedDeskId: string | null
  setSelectedDeskId: (deskId: string | null) => void
}

export const DesksContext = createContext<DesksContextType>({
  desks: [],
  selectedDeskId: null,
  setSelectedDeskId: () => {
    /* no-op */
  },
})

export default function DesksProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const pathname = usePathname()
  const [selectedDeskId, setSelectedDeskId] = useState<string | null>(null)

  const { data: desks, isLoading } = useQuery<Desk[]>({
    queryKey: ['desks', user?.id],
    queryFn: async () => {
      const response = await client.api.me.desks.$get()
      const result = await response.json()
      return result.desks
    },
    enabled: !!user?.id,
  })

  if (isLoading) {
    return (
      <View flex={1} justifyContent="center" alignItems="center">
        <ActivityIndicator />
      </View>
    )
  }

  if (!desks || (desks.length === 0 && pathname !== '/no-desk')) {
    return <Redirect href="/no-desk" />
  }

  return (
    <DesksContext.Provider value={{ desks: desks ?? [], selectedDeskId, setSelectedDeskId }}>
      {children}
    </DesksContext.Provider>
  )
}

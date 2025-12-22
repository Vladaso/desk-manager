import { createContext, useContext, useState } from 'react'

interface DesksContextType {
  selectedDeskId: string | null
  setSelectedDeskId: (deskId: string | null) => void
  playback: {
    active: boolean
    deskId: string | null
    heightMm?: number
    timeLabel?: string
  }
  setPlayback: (payload: {
    active: boolean
    deskId: string | null
    heightMm?: number
    timeLabel?: string
  }) => void
}

const DesksContext = createContext<DesksContextType>({
  selectedDeskId: null,
  setSelectedDeskId: () => {
    /* no-op */
  },
  playback: { active: false, deskId: null },
  setPlayback: () => {
    /* no-op */
  },
})

export default function DesksProvider({ children }: { children: React.ReactNode }) {
  const [selectedDeskId, setSelectedDeskId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    try {
      const params = new URLSearchParams(window.location.search)
      return params.get('deskId')
    } catch {
      return null
    }
  })
  const [playback, setPlayback] = useState<DesksContextType['playback']>({
    active: false,
    deskId: null,
  })

  return (
    <DesksContext.Provider value={{ selectedDeskId, setSelectedDeskId, playback, setPlayback }}>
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

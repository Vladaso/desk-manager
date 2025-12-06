import { createContext, useState } from 'react'

interface DesksContextType {
  selectedDeskId: string | null
  setSelectedDeskId: (deskId: string | null) => void
}

export const DesksContext = createContext<DesksContextType>({
  selectedDeskId: null,
  setSelectedDeskId: () => {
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

  return (
    <DesksContext.Provider value={{ selectedDeskId, setSelectedDeskId }}>
      {children}
    </DesksContext.Provider>
  )
}

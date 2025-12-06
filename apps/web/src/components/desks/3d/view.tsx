import { useQuery } from '@tanstack/react-query'
import { Canvas } from '@react-three/fiber'
import { useContext, useEffect, useMemo } from 'react'
import { client } from '@/lib/api/client'
import { DesksContext } from '@/providers/desks-provider'
import { SimpleOrbitControls } from './orbit-controls'
import { DeskMesh } from './mesh'

type DeskCommandSummary = {
  id: string
  deskId: string
  status: string
  payload?: Record<string, unknown>
  errorCode?: string | null
  errorMessage?: string | null
  updatedAt?: string
  createdAt: string
}

type DeskTwinSnapshot = {
  deskId: string
  reported: {
    positionMm: number
    status: string
    online: boolean
  }
  updatedAt?: string
  latestCommand?: DeskCommandSummary | null
}

type DeskListResponse = {
  desks: DeskTwinSnapshot[]
}

export function Desks3DView() {
  const mode = 'live'

  const { selectedDeskId, setSelectedDeskId } = useContext(DesksContext)
  const desksQuery = useQuery<DeskListResponse>({
    queryKey: ['desks-3d'],
    queryFn: async () => {
      const response = await client.api.desks.$get()
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load desks')
      }
      const payload = result as { desks: DeskTwinSnapshot[] }
      const desks: DeskTwinSnapshot[] = (payload.desks ?? []).map((d) => ({
        deskId: d.deskId as string,
        reported: {
          positionMm: Number(d.reported?.positionMm ?? 0),
          status: String(d.reported?.status ?? 'Unknown'),
          online: Boolean(d.reported?.online),
        },
        updatedAt: d.updatedAt as string | undefined,
        latestCommand: (d.latestCommand ?? null) as DeskCommandSummary | null,
      }))
      return { desks }
    },
    refetchInterval: mode === 'live' ? 5000 : false,
  })

  const grid = useMemo(() => {
    const desks = desksQuery.data?.desks ?? []
    const spacing = 2
    const perRow = 5
    const positions: Record<string, { x: number; z: number }> = {}

    if (desks.length === 0) {
      return { positions, planeWidth: 20, planeDepth: 20 }
    }

    let maxRow = 0
    desks.forEach((_, index) => {
      const row = Math.floor(index / perRow)
      if (row > maxRow) {
        maxRow = row
      }
    })

    const rows = maxRow + 1
    const centerRow = maxRow / 2

    desks.forEach((desk, index) => {
      const row = Math.floor(index / perRow)
      const col = index % perRow
      positions[desk.deskId] = {
        x: (col - (perRow - 1) / 2) * spacing,
        z: (row - centerRow) * spacing,
      }
    })

    const planeWidth = (perRow + 2) * spacing
    const planeDepth = (rows + 2) * spacing

    return { positions, planeWidth, planeDepth }
  }, [desksQuery.data])

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedDeskId(null)
      }
    }
    window.addEventListener('keydown', handleEscape)
  }, [setSelectedDeskId])

  const desks = desksQuery.data?.desks ?? []

  return (
    <div className="w-full h-full">
      <Canvas camera={{ position: [0, 6, 10], fov: 70 }} shadows>
        <color attach="background" args={['#f5f5f5']} />
        <ambientLight intensity={0.5} />
        <directionalLight
          position={[10, 20, 10]}
          intensity={0.9}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-left={-40}
          shadow-camera-right={40}
          shadow-camera-top={40}
          shadow-camera-bottom={-40}
        />
        <mesh rotation={[0, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
          <boxGeometry args={[grid.planeWidth, 0.1, grid.planeDepth]} />
          <meshStandardMaterial color="#e5e7eb" />
        </mesh>
        <SimpleOrbitControls />
        {desks.map((desk) => {
          const layout = grid.positions[desk.deskId] ?? { x: 0, z: 0 }
          const heightMm = desk.reported.positionMm
          const collisionNow = false

          const latestCmd = desk.latestCommand
          const errorCode = (latestCmd?.errorCode ?? '').toLowerCase()
          const hasConflict =
            latestCmd?.status === 'failed' &&
            (errorCode === 'superseded' || errorCode === 'overridden_by_local')

          return (
            <DeskMesh
              key={desk.deskId}
              layoutX={layout.x}
              layoutZ={layout.z}
              heightMm={heightMm}
              status={desk.reported.status}
              online={desk.reported.online}
              collision={collisionNow}
              hasConflict={hasConflict}
              isSelected={desk.deskId === selectedDeskId}
              onClick={() => setSelectedDeskId(desk.deskId)}
            />
          )
        })}
      </Canvas>
    </div>
  )
}

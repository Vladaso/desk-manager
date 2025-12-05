import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Canvas } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { client } from '@/lib/api/client'
import { UserProfileMenu } from '@/components/home/user-profile-menu'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

type DeskTwinSnapshot = {
  deskId: string
  reported: {
    positionMm: number
    status: string
    online: boolean
  }
}

type DeskListResponse = {
  desks: DeskTwinSnapshot[]
}

type DeskSeriesPoint = {
  occurredAt: string
  positionMm: number
  status: string
  isCollision: boolean
}

type Timeline = {
  frameTimes: number[]
  heightsByDesk: Record<string, number[]>
  collisionsByDesk: Record<string, boolean[]>
}

export const Route = createFileRoute('/desks-3d')({
  component: Desks3DPage,
})

const MIN_HEIGHT_MM = 680
const MAX_HEIGHT_MM = 1320

function Desks3DPage() {
  const [mode, setMode] = useState<'live' | 'playback'>('live')
  const [timeline, setTimeline] = useState<Timeline | null>(null)
  const [currentFrame, setCurrentFrame] = useState(0)
  const [playing, setPlaying] = useState(false)

  const desksQuery = useQuery<DeskListResponse>({
    queryKey: ['desks-3d'],
    queryFn: async () => {
      const response = await client.api.desks.$get()
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load desks')
      }
      const desks = (result as DeskListResponse).desks.map((d) => ({
        deskId: d.deskId,
        reported: {
          positionMm: d.reported.positionMm,
          status: d.reported.status,
          online: d.reported.online,
        },
      }))
      return { desks }
    },
    refetchInterval: mode === 'live' ? 5000 : false,
  })

  const layouts = useMemo(() => {
    const desks = desksQuery.data?.desks ?? []
    const spacing = 2
    const perRow = 5
    const layout: Record<string, { x: number; z: number }> = {}
    desks.forEach((desk, index) => {
      const row = Math.floor(index / perRow)
      const col = index % perRow
      layout[desk.deskId] = {
        x: (col - (perRow - 1) / 2) * spacing,
        z: (row - 1) * spacing,
      }
    })
    return layout
  }, [desksQuery.data])

  const buildTimeline = async () => {
    const desks = desksQuery.data?.desks ?? []
    if (!desks.length) return

    const limitedDesks = desks.slice(0, 20)

    const seriesEntries = await Promise.all(
      limitedDesks.map(async (d) => {
        const res = await fetch(
          `${import.meta.env.VITE_BACKEND_URL as string}/api/desks/${encodeURIComponent(
            d.deskId
          )}/series?limit=120`,
          { credentials: 'include' }
        )
        const payload = (await res.json()) as { series?: DeskSeriesPoint[] }
        if (!res.ok) {
          return [d.deskId, [] as DeskSeriesPoint[]] as const
        }
        const series = payload.series ?? []
        return [d.deskId, series] as const
      })
    )

    const seriesByDesk: Record<string, DeskSeriesPoint[]> = {}
    const allTimes = new Set<number>()

    for (const [deskId, series] of seriesEntries) {
      const sorted = [...series].sort(
        (a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
      )
      if (!sorted.length) continue
      seriesByDesk[deskId] = sorted
      sorted.forEach((p) => allTimes.add(new Date(p.occurredAt).getTime()))
    }

    const frameTimes = Array.from(allTimes).sort((a, b) => a - b)
    if (!frameTimes.length) return

    const heightsByDesk: Record<string, number[]> = {}
    const collisionsByDesk: Record<string, boolean[]> = {}

    for (const [deskId, series] of Object.entries(seriesByDesk)) {
      let idx = 0
      let lastHeight = series[0]?.positionMm ?? MIN_HEIGHT_MM
      let lastCollision = series[0]?.isCollision ?? false
      const heights: number[] = []
      const collisions: boolean[] = []

      for (const t of frameTimes) {
        while (idx < series.length && new Date(series[idx].occurredAt).getTime() <= t) {
          lastHeight = series[idx].positionMm
          lastCollision = series[idx].isCollision
          idx++
        }
        heights.push(lastHeight)
        collisions.push(lastCollision)
      }

      heightsByDesk[deskId] = heights
      collisionsByDesk[deskId] = collisions
    }

    setTimeline({ frameTimes, heightsByDesk, collisionsByDesk })
    setCurrentFrame(0)
    setMode('playback')
    setPlaying(true)
  }

  useEffect(() => {
    if (!timeline || !playing) return
    const totalFrames = timeline.frameTimes.length
    if (!totalFrames) return
    const interval = window.setInterval(() => {
      setCurrentFrame((prev) => (prev + 1) % totalFrames)
    }, 400)
    return () => window.clearInterval(interval)
  }, [timeline, playing])

  const desks = desksQuery.data?.desks ?? []
  const label = mode === 'live' ? 'Live' : 'Playback'

  return (
    <div className="relative min-h-screen bg-muted/30">
      <div className="absolute top-4 right-4 z-10">
        <UserProfileMenu />
      </div>
      <div className="max-w-6xl mx-auto py-6 px-4 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-foreground">3D Desk View</h1>
            <p className="text-sm text-muted-foreground">
              Visualize desk heights and motion in 3D.
            </p>
          </div>
          <Link to="/desks" className="text-sm text-primary hover:underline">
            ← Back to Desk Telemetry
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Card className="px-3 py-2">
            <CardContent className="flex items-center gap-2 px-0 py-0 text-sm">
              <span className="text-muted-foreground">Mode:</span>
              <span className="font-medium">{label}</span>
            </CardContent>
          </Card>

          <Button
            size="sm"
            variant="outline"
            disabled={desksQuery.isLoading}
            onClick={() => setMode('live')}
          >
            Live
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={desksQuery.isLoading}
            onClick={buildTimeline}
          >
            Load playback
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!timeline}
            onClick={() => setPlaying((prev) => !prev)}
          >
            {playing ? 'Pause' : 'Play'}
          </Button>
        </div>

        {desksQuery.isError && (
          <Card>
            <CardContent className="py-2 text-sm text-destructive">
              {(desksQuery.error as Error)?.message ?? 'Failed to load desks.'}
            </CardContent>
          </Card>
        )}

        <div className="h-[540px] rounded-lg border border-border bg-background overflow-hidden">
          <Canvas camera={{ position: [0, 6, 10], fov: 55 }} shadows>
            <color attach="background" args={['#f5f5f5']} />
            <ambientLight intensity={0.4} />
            <directionalLight position={[5, 10, 5]} intensity={0.8} castShadow />
            {desks.map((desk) => {
              const layout = layouts[desk.deskId] ?? { x: 0, z: 0 }
              let heightMm = desk.reported.positionMm
              let collisionNow = false
              if (mode === 'playback' && timeline) {
                const heights = timeline.heightsByDesk[desk.deskId]
                const collisions = timeline.collisionsByDesk[desk.deskId]
                if (heights && heights.length) {
                  const idx = Math.min(currentFrame, heights.length - 1)
                  heightMm = heights[idx]
                  collisionNow = collisions?.[idx] ?? false
                }
              }
              return (
                <DeskMesh
                  key={desk.deskId}
                  layoutX={layout.x}
                  layoutZ={layout.z}
                  heightMm={heightMm}
                  status={desk.reported.status}
                  online={desk.reported.online}
                  collision={collisionNow}
                />
              )
            })}
          </Canvas>
        </div>
      </div>
    </div>
  )
}

type DeskMeshProps = {
  layoutX: number
  layoutZ: number
  heightMm: number
  status: string
  online: boolean
  collision: boolean
}

function DeskMesh({ layoutX, layoutZ, heightMm, status, online, collision }: DeskMeshProps) {
  const groupRef = useRef<any>(null)

  const normalized = (() => {
    const clamped = Math.min(Math.max(heightMm, MIN_HEIGHT_MM), MAX_HEIGHT_MM)
    return (clamped - MIN_HEIGHT_MM) / (MAX_HEIGHT_MM - MIN_HEIGHT_MM)
  })()

  const tableLift = 0.3 + normalized * 1.0
  const legHeight = tableLift

  const color = !online
    ? '#9ca3af'
    : collision
    ? '#dc2626'
    : status === 'Collision'
    ? '#f97316'
    : '#9ca3af'

  return (
    <group ref={groupRef} position={[layoutX, 0, layoutZ]}>
      <mesh position={[0, tableLift, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.4, 0.08, 0.8]} />
        <meshStandardMaterial color={color} metalness={0.1} roughness={0.5} />
      </mesh>
      <mesh position={[-0.5, legHeight / 2, -0.3]} receiveShadow>
        <boxGeometry args={[0.06, legHeight, 0.06]} />
        <meshStandardMaterial color="#4b5563" />
      </mesh>
      <mesh position={[0.5, legHeight / 2, -0.3]} receiveShadow>
        <boxGeometry args={[0.06, legHeight, 0.06]} />
        <meshStandardMaterial color="#4b5563" />
      </mesh>
    </group>
  )
}


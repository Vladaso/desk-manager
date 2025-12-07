import { createFileRoute, Link } from '@tanstack/react-router'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { client } from '@/lib/api/client'
import { useDesksLive } from '@/lib/hooks/useDesksLive'
import { authClient } from '@/lib/auth/client'
import { UserProfileMenu } from '@/components/home/user-profile-menu'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'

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
const ACTIVE_COMMAND_WINDOW_MS = 30_000
const CLEANING_HEIGHT_MM = 680

function getCommandDisplayStatus(cmd?: DeskCommandSummary | null) {
  if (!cmd) return 'idle'
  let status = cmd.status ?? 'idle'
  const timestamp = cmd.updatedAt ?? cmd.createdAt
  if (status === 'running' && timestamp) {
    const age = Date.now() - new Date(timestamp).getTime()
    const isRecent = age <= ACTIVE_COMMAND_WINDOW_MS
    if (!isRecent) {
      status = 'idle'
    }
  }
  return status
}

function isRecentCommandConflict(cmd?: DeskCommandSummary | null) {
  if (!cmd) return false
  if (cmd.status !== 'failed') return false
  const timestamp = cmd.updatedAt ?? cmd.createdAt
  if (!timestamp) return false
  const age = Date.now() - new Date(timestamp).getTime()
  if (age > ACTIVE_COMMAND_WINDOW_MS) return false
  const code = (cmd.errorCode ?? '').toLowerCase()
  return (
    code === 'superseded' ||
    code === 'overridden_by_local' ||
    code === 'collision' ||
    code === 'timeout' ||
    code === 'higher_priority_active'
  )
}

function Desks3DPage() {
  const { data: session } = authClient.useSession()
  const organizationId = session?.user.organization?.id ?? null
  const role = session?.user.role
  const isAdmin = role === 'admin'

  const [mode, setMode] = useState<'live' | 'playback'>('live')
  const [timeline, setTimeline] = useState<Timeline | null>(null)
  const [currentFrame, setCurrentFrame] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [search, setSearch] = useState('')
  const [cameraTarget, setCameraTarget] = useState({ x: 0, z: 0 })
  const [selectedDeskId, setSelectedDeskId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    try {
      const params = new URLSearchParams(window.location.search)
      return params.get('deskId')
    } catch {
      return null
    }
  })

  const { desksQuery, statusQuery, startBurst } = useDesksLive({
    organizationId,
    live: mode === 'live',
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
    desks.forEach((desk, index) => {
      const row = Math.floor(index / perRow)
      const col = index % perRow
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
  const status = statusQuery.data
  const lastSyncedText = status?.lastSyncedAt
    ? new Date(status.lastSyncedAt).toLocaleTimeString()
    : 'Never'

  const currentTime =
    mode === 'playback' && timeline && timeline.frameTimes.length
      ? new Date(
          timeline.frameTimes[Math.min(currentFrame, timeline.frameTimes.length - 1)]
        ).toLocaleTimeString()
      : null

  const selectedDesk = selectedDeskId
    ? (desks.find((d) => d.deskId === selectedDeskId) ?? null)
    : null

  const selectedPlaybackHeightMm =
    mode === 'playback' && timeline && selectedDesk
      ? (() => {
          const heights = timeline.heightsByDesk[selectedDesk.deskId]
          if (!heights || !heights.length) return null
          const idx = Math.min(currentFrame, heights.length - 1)
          return heights[idx]
        })()
      : null

  const selectedDisplayStatus = selectedDesk
    ? getCommandDisplayStatus(selectedDesk.latestCommand)
    : 'idle'

  const focusTarget = cameraTarget

  const handleSearchSubmit = () => {
    const term = search.trim().toLowerCase()
    if (!term) return
    const match = desks.find((d) => d.deskId.toLowerCase().includes(term))
    if (match) {
      setSelectedDeskId(match.deskId)
    }
  }

  const moveSelectedDesk = async (heightMm: number) => {
    if (!selectedDeskId) return
    try {
      const response = await client.api.desks[':deskId'].move.$post({
        param: { deskId: selectedDeskId },
        json: { positionMm: heightMm },
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error((body as { message?: string }).message ?? 'Failed to send move command')
      }
      startBurst()
      toast.success(`Command sent to move desk to ${heightMm} mm`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to send move command')
    }
  }

  return (
    <div className="relative min-h-screen bg-muted/30">
      <div className="absolute top-4 right-4 z-10">
        <UserProfileMenu />
      </div>
      <div className="max-w-screen-2xl mx-auto py-6 px-4 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-foreground">3D Desk View</h1>
            <p className="text-sm text-muted-foreground">
              Visualize desk heights and motion in 3D. Drag to rotate, right-drag or scroll to zoom.
            </p>
          </div>
          <Link to="/desks" className="text-sm text-primary hover:underline">
            ← Back to Desk Telemetry
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Card className="px-3 py-2">
            <CardContent className="flex flex-col gap-1 px-0 py-0 text-xs">
              <span>
                <span className="text-muted-foreground">Mode:</span>{' '}
                <span className="font-medium">{label}</span>
              </span>
              {currentTime && (
                <span className="text-muted-foreground">
                  Time: <span className="font-mono">{currentTime}</span>
                </span>
              )}
            </CardContent>
          </Card>

          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              handleSearchSubmit()
            }}
          >
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search desk ID"
              className="h-8 w-44 rounded border border-input bg-background px-2 text-xs"
            />
            <Button type="submit" size="sm" variant="outline">
              Find
            </Button>
          </form>

          {status && (
            <Card className="px-3 py-2">
              <CardContent className="flex flex-col gap-1 px-0 py-0 text-xs">
                <span>
                  <span className="text-muted-foreground">WiFi2BLE:</span>{' '}
                  <span className="font-medium">{status.status ?? 'unknown'}</span>
                </span>
                <span className="text-muted-foreground">
                  Last sync <span className="font-mono">{lastSyncedText}</span> · Poll{' '}
                  {status.pollIntervalSeconds ?? 5}s · Desks {status.deskCount ?? 0}
                </span>
              </CardContent>
            </Card>
          )}

          <Button
            size="sm"
            variant="outline"
            disabled={statusQuery.isLoading}
            onClick={async () => {
              try {
                const response = await client.api.desks.sync.$post()
                const body = await response.json().catch(() => ({}))
                if (!response.ok) {
                  throw new Error((body as { message?: string }).message ?? 'Failed to sync desks')
                }
                startBurst()
                toast.success('Desk sync triggered')
              } catch (error) {
                toast.error(
                  error instanceof Error ? error.message : 'Failed to sync desks from 3D view'
                )
              }
            }}
          >
            Sync now
          </Button>

          <Button
            size="sm"
            variant="outline"
            disabled={desksQuery.isLoading}
            onClick={() => {
              setMode('live')
              setPlaying(false)
              setTimeline(null)
              setCurrentFrame(0)
            }}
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

          {timeline && (
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={Math.max(timeline.frameTimes.length - 1, 0)}
                value={currentFrame}
                onChange={(event) => {
                  setCurrentFrame(Number(event.target.value))
                  setPlaying(false)
                }}
              />
            </div>
          )}
        </div>

        {desksQuery.isError && (
          <Card>
            <CardContent className="py-2 text-sm text-destructive">
              {(desksQuery.error as Error)?.message ?? 'Failed to load desks.'}
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,3fr)_minmax(0,1fr)] gap-4">
          <div className="h-[80vh] min-h-[540px] rounded-lg border border-border bg-background overflow-hidden">
            <Canvas camera={{ position: [0, 6, 10], fov: 55 }} shadows>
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
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
                <planeGeometry args={[grid.planeWidth || 20, grid.planeDepth || 20]} />
                <meshStandardMaterial color="#e5e7eb" />
              </mesh>
              <SimpleOrbitControls targetX={cameraTarget.x} targetZ={cameraTarget.z} />
              {desks.map((desk) => {
                const layout = grid.positions[desk.deskId] ?? { x: 0, z: 0 }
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

                const latestCmd = desk.latestCommand
                const hasConflict = isRecentCommandConflict(latestCmd)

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

          <div className="space-y-3">
            <Card>
              <div className="flex items-center justify-between border-b px-4 py-3">
                <p className="text-sm font-semibold">Desk details</p>
                {mode === 'playback' && currentTime && (
                  <span className="text-xs text-muted-foreground font-mono">{currentTime}</span>
                )}
              </div>
              <CardContent className="text-sm space-y-1">
                {selectedDesk ? (
                  <>
                    <div>
                      <span className="font-medium">Desk ID:</span>{' '}
                      <span className="font-mono break-all">{selectedDesk.deskId}</span>
                    </div>
                    <div>
                      <span className="font-medium">Status:</span>{' '}
                      <span className="font-mono">{selectedDisplayStatus}</span>
                    </div>
                    <div>
                      <span className="font-medium">Online:</span>{' '}
                      <span>{selectedDesk.reported.online ? 'Yes' : 'No'}</span>
                    </div>
                    <div>
                      <span className="font-medium">Height:</span>{' '}
                      <span>{selectedPlaybackHeightMm ?? selectedDesk.reported.positionMm} mm</span>
                    </div>
                    {selectedDesk.latestCommand && (
                      <div className="pt-2 mt-1 border-t text-xs space-y-0.5">
                        <p className="font-semibold">Latest command</p>
                        <p>
                          Status:{' '}
                          <span className="font-mono">
                            {getCommandDisplayStatus(selectedDesk.latestCommand)}
                          </span>
                        </p>
                        {selectedDesk.latestCommand.errorCode && (
                          <p className="text-destructive">
                            Error: {selectedDesk.latestCommand.errorCode}
                            {selectedDesk.latestCommand.errorMessage
                              ? ` \u2013 ${selectedDesk.latestCommand.errorMessage}`
                              : ''}
                          </p>
                        )}
                        {isRecentCommandConflict(selectedDesk.latestCommand) && (
                          <p className="text-destructive font-semibold">Conflict detected</p>
                        )}
                      </div>
                    )}
                    {mode === 'playback' && currentTime && (
                      <div className="text-xs text-muted-foreground">
                        Playback time: {currentTime}
                      </div>
                    )}
                    {selectedDesk.updatedAt && (
                      <div className="text-xs text-muted-foreground">
                        Twin updated: {new Date(selectedDesk.updatedAt).toLocaleTimeString()}
                      </div>
                    )}
                    <div className="pt-2 flex flex-wrap gap-2 text-xs">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const pos = grid.positions[selectedDesk.deskId]
                          if (pos) setCameraTarget(pos)
                        }}
                      >
                        Focus camera
                      </Button>
                      {isAdmin && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => moveSelectedDesk(CLEANING_HEIGHT_MM)}
                        >
                          Move to cleaning height
                        </Button>
                      )}
                      <a
                        href={`/desks?deskId=${encodeURIComponent(selectedDesk.deskId)}`}
                        className="text-xs text-primary hover:underline self-center"
                      >
                        Open in Desk Telemetry
                      </a>
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    Click a desk in the 3D view to see its details.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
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
  hasConflict: boolean
  isSelected: boolean
  onClick: () => void
}

function DeskMesh({
  layoutX,
  layoutZ,
  heightMm,
  status,
  online,
  collision,
  hasConflict,
  isSelected,
  onClick,
}: DeskMeshProps) {
  const groupRef = useRef<any>(null)

  const [smoothedHeight, setSmoothedHeight] = useState(heightMm)
  const previousHeightRef = useRef(heightMm)

  useEffect(() => {
    const from = previousHeightRef.current
    const to = heightMm
    if (from === to) return

    const durationMs = 300
    const start = performance.now()
    let frameId: number

    const animate = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      const next = from + (to - from) * t
      setSmoothedHeight(next)
      if (t < 1) {
        frameId = window.requestAnimationFrame(animate)
      } else {
        previousHeightRef.current = to
      }
    }

    frameId = window.requestAnimationFrame(animate)
    return () => window.cancelAnimationFrame(frameId)
  }, [heightMm])

  const normalized = (() => {
    const clamped = Math.min(Math.max(smoothedHeight, MIN_HEIGHT_MM), MAX_HEIGHT_MM)
    return (clamped - MIN_HEIGHT_MM) / (MAX_HEIGHT_MM - MIN_HEIGHT_MM)
  })()

  // Map height to world units so low desks are clearly above ground,
  // but the visual difference between min and max is not exaggerated.
  const minWorldHeight = 0.7
  const maxWorldHeight = 1.1
  const tableLift = minWorldHeight + normalized * (maxWorldHeight - minWorldHeight)
  const legHeight = tableLift

  // Height-based color gradient for normal desks, with overrides for status.
  const heightHue = 210 - 90 * normalized // 210≈blue, 120≈green, 120‑ish at max
  const heightColor = `hsl(${heightHue}, 55%, 55%)`

  // State-driven colors: grey (offline), red (collision), purple (command conflict), blue (normal)
  const color = !online
    ? '#9ca3af'
    : collision || status === 'Collision'
      ? '#dc2626'
      : hasConflict
        ? '#7c3aed'
        : heightColor

  const outlineColor = isSelected ? '#10b981' : undefined

  return (
    <group ref={groupRef} position={[layoutX, 0, layoutZ]} onClick={onClick}>
      <mesh position={[0, tableLift, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.4, 0.08, 0.8]} />
        <meshStandardMaterial
          color={color}
          metalness={0.1}
          roughness={0.5}
          emissive={outlineColor}
          emissiveIntensity={outlineColor ? 0.3 : 0}
        />
      </mesh>
      <mesh position={[-0.5, legHeight / 2, -0.3]} receiveShadow>
        <boxGeometry args={[0.06, legHeight, 0.06]} />
        <meshStandardMaterial color="#4b5563" />
      </mesh>
      <mesh position={[0.5, legHeight / 2, -0.3]} receiveShadow>
        <boxGeometry args={[0.06, legHeight, 0.06]} />
        <meshStandardMaterial color="#4b5563" />
      </mesh>
      <mesh position={[-0.5, legHeight / 2, 0.3]} receiveShadow>
        <boxGeometry args={[0.06, legHeight, 0.06]} />
        <meshStandardMaterial color="#4b5563" />
      </mesh>
      <mesh position={[0.5, legHeight / 2, 0.3]} receiveShadow>
        <boxGeometry args={[0.06, legHeight, 0.06]} />
        <meshStandardMaterial color="#4b5563" />
      </mesh>
    </group>
  )
}

type SimpleOrbitControlsProps = {
  targetX: number
  targetZ: number
}

function SimpleOrbitControls({ targetX, targetZ }: SimpleOrbitControlsProps) {
  const { camera, gl } = useThree()
  const state = useRef({
    rotating: false,
    zooming: false,
    lastX: 0,
    lastY: 0,
    theta: 0,
    phi: Math.PI / 3,
    radius: 10,
  })

  useEffect(() => {
    const handleDown = (event: MouseEvent) => {
      if (event.button === 0) {
        state.current.rotating = true
        state.current.zooming = false
      } else if (event.button === 2) {
        state.current.zooming = true
        state.current.rotating = false
      }
      state.current.lastX = event.clientX
      state.current.lastY = event.clientY
    }

    const handleUp = () => {
      state.current.rotating = false
      state.current.zooming = false
    }

    const handleMove = (event: MouseEvent) => {
      const dx = event.clientX - state.current.lastX
      const dy = event.clientY - state.current.lastY
      state.current.lastX = event.clientX
      state.current.lastY = event.clientY
      if (state.current.rotating) {
        state.current.theta -= dx * 0.005
        state.current.phi -= dy * 0.005
        const minPhi = 0.1
        const maxPhi = Math.PI - 0.1
        if (state.current.phi < minPhi) state.current.phi = minPhi
        if (state.current.phi > maxPhi) state.current.phi = maxPhi
      } else if (state.current.zooming) {
        const nextRadius = state.current.radius + dy * 0.02
        state.current.radius = Math.min(30, Math.max(4, nextRadius))
      }
    }

    const handleWheel = (event: WheelEvent) => {
      const nextRadius = state.current.radius + event.deltaY * 0.01
      state.current.radius = Math.min(30, Math.max(4, nextRadius))
    }

    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault()
    }

    const element = gl.domElement
    element.addEventListener('mousedown', handleDown)
    element.addEventListener('contextmenu', handleContextMenu)
    window.addEventListener('mouseup', handleUp)
    window.addEventListener('mousemove', handleMove)
    element.addEventListener('wheel', handleWheel)

    return () => {
      element.removeEventListener('mousedown', handleDown)
      element.removeEventListener('contextmenu', handleContextMenu)
      window.removeEventListener('mouseup', handleUp)
      window.removeEventListener('mousemove', handleMove)
      element.removeEventListener('wheel', handleWheel)
    }
  }, [gl])

  useFrame(() => {
    const { theta, phi, radius } = state.current
    const x = targetX + radius * Math.sin(phi) * Math.cos(theta)
    const z = targetZ + radius * Math.sin(phi) * Math.sin(theta)
    const y = radius * Math.cos(phi)
    camera.position.set(x, y, z)
    camera.lookAt(targetX, 0, targetZ)
  })

  return null
}

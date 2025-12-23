import { useMutation, useQuery } from '@tanstack/react-query'
import { Canvas } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { client } from '@/lib/api/client'
import { useDesks } from '@/providers/desks-provider'
import { SimpleOrbitControls } from './orbit-controls'
import { DeskMesh } from './mesh'
import { authClient } from '@/lib/auth/client'
import { RefreshCw, Cloud, Play, Pause } from 'lucide-react'

type DeskSeriesPointRaw = {
  occurredAt: string
  positionMm: number
  speedMms?: number
  isMoving?: boolean
  status: string
  isCollision: boolean
}

type DeskSeriesPoint = DeskSeriesPointRaw & {
  timeMs: number
}

type Timeline = {
  minTime: number
  maxTime: number
  seriesByDesk: Record<string, DeskSeriesPoint[]>
}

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
  desired?: {
    positionMm?: number
    holdUntil?: string | Date | null
  }
  metadata?: {
    nominalSpeedMms?: number | null
  }
  reported: {
    positionMm: number
    speedMms?: number
    status: string
    online: boolean
    flags?: {
      isPositionLost?: boolean
      isOverloadProtectionUp?: boolean
      isOverloadProtectionDown?: boolean
      isAntiCollision?: boolean
    }
    capturedAt?: string
  }
  updatedAt?: string
  latestCommand?: DeskCommandSummary | null
}

type DeskListResponse = {
  desks: DeskTwinSnapshot[]
}

type DeskStatusResponse = {
  configured: boolean
  wifiBleBoxUrl?: string | null
  lastSyncedAt?: string | null
  status?: string | null
  polling?: boolean
  deskCount?: number
  pollIntervalSeconds?: number
}

const ACTIVE_COMMAND_WINDOW_MS = 30_000
const PLAYBACK_MAX_GAP_MS = 30 * 60 * 1000
const PLAYBACK_UPDATE_INTERVAL_MS = 33
const PLAYBACK_SERIES_LIMIT = 600
const PLAYBACK_WINDOW_HOURS = 6
const PLAYBACK_BASE_RATE = 2.2
const PLAYBACK_PLAY_MULTIPLIER = 1.4
const PLAYBACK_MAX_RATE = 6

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

export function Desks3DView() {
  const { selectedDeskId, setSelectedDeskId, setPlayback } = useDesks()
  const { data: session } = authClient.useSession()
  const organizationId = session?.user.organization?.id ?? null
  const isAdmin = session?.user.role === 'admin'
  const [mode, setMode] = useState<'live' | 'playback'>('live')
  const [timeline, setTimeline] = useState<Timeline | null>(null)
  const [playing, setPlaying] = useState(false)
  const [playbackTimeMs, setPlaybackTimeMs] = useState<number | null>(null)
  const playbackTimeRef = useRef<number | null>(null)
  const [search, setSearch] = useState('')
  const [hoveredDeskId, setHoveredDeskId] = useState<string | null>(null)
  const [speedScale, setSpeedScale] = useState(() => {
    if (typeof window === 'undefined') return 1
    const stored = window.localStorage.getItem('deskAnimSpeed')
    const parsed = stored ? Number(stored) : 1
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
  })

  useEffect(() => {
    if (typeof window === 'undefined') return
    window.localStorage.setItem('deskAnimSpeed', String(speedScale))
  }, [speedScale])

  const playbackRate = useMemo(() => {
    const base = PLAYBACK_BASE_RATE * speedScale
    const boosted = mode === 'playback' && playing ? base * PLAYBACK_PLAY_MULTIPLIER : base
    return Math.min(PLAYBACK_MAX_RATE, boosted)
  }, [speedScale, mode, playing])

  useEffect(() => {
    if (mode === 'live' && speedScale > 1.6) {
      setSpeedScale(1.6)
    }
  }, [mode, speedScale])

  const statusQuery = useQuery<DeskStatusResponse>({
    queryKey: ['deskStatus', organizationId, '3d'],
    queryFn: async () => {
      const response = await client.api.desks.status.$get()
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load status')
      }
      return result as DeskStatusResponse
    },
    enabled: !!organizationId,
    refetchInterval: 10000,
  })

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
        desired: {
          positionMm:
            typeof (d as DeskTwinSnapshot).desired?.positionMm === 'number'
              ? Number((d as DeskTwinSnapshot).desired?.positionMm)
              : undefined,
          holdUntil: (d as DeskTwinSnapshot).desired?.holdUntil ?? null,
        },
        metadata: {
          nominalSpeedMms:
            typeof (d as DeskTwinSnapshot).metadata?.nominalSpeedMms === 'number'
              ? Number((d as DeskTwinSnapshot).metadata?.nominalSpeedMms)
              : null,
        },
        reported: {
          positionMm: Number(d.reported?.positionMm ?? 0),
          speedMms:
            typeof (d as DeskTwinSnapshot).reported?.speedMms === 'number'
              ? Number((d as DeskTwinSnapshot).reported?.speedMms)
              : undefined,
          status: String(d.reported?.status ?? 'Unknown'),
          online: Boolean(d.reported?.online),
          flags: (d as DeskTwinSnapshot).reported?.flags ?? undefined,
          capturedAt: (d as DeskTwinSnapshot).reported?.capturedAt ?? undefined,
        },
        updatedAt: d.updatedAt as string | undefined,
        latestCommand: (d.latestCommand ?? null) as DeskCommandSummary | null,
      }))
      return { desks }
    },
    refetchInterval: mode === 'live' ? 3000 : false,
  })

  const manualSyncMutation = useMutation({
    mutationFn: async () => {
      const response = await client.api.desks.sync.$post()
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to sync desks')
      }
      return result
    },
    onSuccess: () => {
      desksQuery.refetch()
      statusQuery.refetch()
    },
  })

  const sortedDesks = useMemo(() => {
    return (desksQuery.data?.desks ?? []).slice().sort((a, b) => a.deskId.localeCompare(b.deskId))
  }, [desksQuery.data])

  const grid = useMemo(() => {
    const desks = sortedDesks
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
  }, [sortedDesks])

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedDeskId(null)
      }
    }
    window.addEventListener('keydown', handleEscape)
  }, [setSelectedDeskId])

  const desks = sortedDesks

  const buildTimeline = async () => {
    if (!desks.length) return

    const limitedDesks = desks.slice(0, 20)
    const baseUrl = import.meta.env.VITE_BACKEND_URL as string
    const to = new Date()
    const from = new Date(to.getTime() - PLAYBACK_WINDOW_HOURS * 60 * 60 * 1000)

    const seriesEntries = await Promise.all(
      limitedDesks.map(async (d) => {
        try {
          const params = new URLSearchParams()
          params.set('limit', String(PLAYBACK_SERIES_LIMIT))
          params.set('from', from.toISOString())
          params.set('to', to.toISOString())
          const res = await fetch(
            `${baseUrl}/api/desks/${encodeURIComponent(d.deskId)}/series?${params.toString()}`,
            { credentials: 'include' }
          )
          const payload = (await res.json().catch(() => ({}))) as {
            series?: DeskSeriesPointRaw[]
          }
          if (!res.ok) {
            return [d.deskId, [] as DeskSeriesPointRaw[]] as const
          }
          return [d.deskId, (payload.series ?? []) as DeskSeriesPointRaw[]] as const
        } catch {
          return [d.deskId, [] as DeskSeriesPointRaw[]] as const
        }
      })
    )

    const seriesByDesk: Record<string, DeskSeriesPoint[]> = {}
    let minTime = Number.POSITIVE_INFINITY
    let maxTime = 0

    for (const [deskId, series] of seriesEntries) {
      const normalized = series
        .map((point) => ({
          ...point,
          timeMs: new Date(point.occurredAt).getTime(),
        }))
        .filter((point) => Number.isFinite(point.timeMs))
        .sort((a, b) => a.timeMs - b.timeMs)
      if (!normalized.length) continue
      seriesByDesk[deskId] = normalized
      minTime = Math.min(minTime, normalized[0].timeMs)
      maxTime = Math.max(maxTime, normalized[normalized.length - 1].timeMs)
    }

    if (!Number.isFinite(minTime) || maxTime <= 0) return

    setTimeline({ minTime, maxTime, seriesByDesk })
    playbackTimeRef.current = minTime
    setPlaybackTimeMs(minTime)
    setMode('playback')
    setPlaying(true)
  }

  useEffect(() => {
    if (!timeline) return
    playbackTimeRef.current = timeline.minTime
    setPlaybackTimeMs(timeline.minTime)
  }, [timeline])

  useEffect(() => {
    if (!timeline || !playing) return

    let rafId = 0
    let lastTs = performance.now()
    let lastUpdateTs = lastTs

    const tick = (ts: number) => {
      const delta = ts - lastTs
      lastTs = ts

      const current = playbackTimeRef.current ?? timeline.minTime
      let next = current + delta * playbackRate
      if (next > timeline.maxTime) {
        next = timeline.minTime
      }
      playbackTimeRef.current = next

      if (ts - lastUpdateTs >= PLAYBACK_UPDATE_INTERVAL_MS) {
        lastUpdateTs = ts
        setPlaybackTimeMs(next)
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [playing, timeline, playbackRate])

  const playbackTimeLabel =
    mode === 'playback' && timeline && playbackTimeMs !== null
      ? new Date(playbackTimeMs).toLocaleTimeString()
      : null
  const playbackDurationMs = timeline ? Math.max(0, timeline.maxTime - timeline.minTime) : 0

  const handleSearchSubmit = () => {
    const term = search.trim().toLowerCase()
    if (!term) return
    const match = desks.find((d) => d.deskId.toLowerCase().includes(term))
    if (match) {
      setSelectedDeskId(match.deskId)
    }
  }

  const getPlaybackSample = useCallback(
    (deskId: string) => {
      if (!timeline || playbackTimeMs === null) return null
      const series = timeline.seriesByDesk[deskId]
      if (!series || series.length === 0) return null

      const t = playbackTimeMs
      if (t <= series[0].timeMs) {
        return {
          height: series[0].positionMm,
          collision: series[0].isCollision,
          status: series[0].status,
        }
      }
      if (t >= series[series.length - 1].timeMs) {
        const last = series[series.length - 1]
        return { height: last.positionMm, collision: last.isCollision, status: last.status }
      }

      let lo = 0
      let hi = series.length - 1
      while (lo < hi - 1) {
        const mid = Math.floor((lo + hi) / 2)
        if (series[mid].timeMs <= t) {
          lo = mid
        } else {
          hi = mid
        }
      }

      const a = series[lo]
      const b = series[lo + 1]
      const gap = b.timeMs - a.timeMs
      const speedA = Math.abs(a.speedMms ?? 0)
      const speedB = Math.abs(b.speedMms ?? 0)
      const allowInterpolation = gap > 0 && (gap <= PLAYBACK_MAX_GAP_MS || speedA > 0 || speedB > 0)
      if (!allowInterpolation) {
        return { height: a.positionMm, collision: a.isCollision, status: a.status }
      }

      const ratio = Math.min(1, Math.max(0, (t - a.timeMs) / gap))
      const height = a.positionMm + (b.positionMm - a.positionMm) * ratio
      const collision = ratio < 0.5 ? a.isCollision : b.isCollision
      const status = ratio < 0.5 ? a.status : b.status
      return { height, collision, status }
    },
    [timeline, playbackTimeMs]
  )

  const handlePlaybackScrubStart = useCallback(() => {
    setPlaying(false)
  }, [])

  useEffect(() => {
    if (mode !== 'playback' || !timeline || !selectedDeskId || playbackTimeMs === null) {
      setPlayback({ active: false, deskId: null })
      return
    }
    const sample = getPlaybackSample(selectedDeskId)
    setPlayback({
      active: true,
      deskId: selectedDeskId,
      heightMm: typeof sample?.height === 'number' ? sample.height : undefined,
      timeLabel: playbackTimeLabel ?? undefined,
    })
  }, [
    mode,
    timeline,
    selectedDeskId,
    playbackTimeMs,
    playbackTimeLabel,
    setPlayback,
    getPlaybackSample,
  ])

  return (
    <div className="w-full h-full relative">
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 w-[min(760px,94vw)]">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border/60 bg-background/90 px-2 py-1.5 shadow-lg backdrop-blur">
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
              className="h-7 w-32 sm:w-40 rounded border border-input bg-background px-2 text-[11px]"
            />
            <button type="submit" className="h-7 rounded border px-2 text-[11px] hover:bg-muted">
              Find
            </button>
          </form>

          {statusQuery.data && (
            <div className="flex items-center gap-2 rounded border border-border px-2 py-1 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground">
                WiFi2BLE: {statusQuery.data.status ?? 'unknown'}
              </span>
              {statusQuery.data.lastSyncedAt && (
                <span>{new Date(statusQuery.data.lastSyncedAt).toLocaleTimeString()}</span>
              )}
              {typeof statusQuery.data.deskCount === 'number' && (
                <span>Desks: {statusQuery.data.deskCount}</span>
              )}
            </div>
          )}

          <button
            type="button"
            className="h-7 rounded border px-2 text-[11px] hover:bg-muted flex items-center gap-1"
            onClick={() => desksQuery.refetch()}
            disabled={desksQuery.isFetching}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>

          {isAdmin && (
            <button
              type="button"
              className="h-7 rounded border px-2 text-[11px] hover:bg-muted flex items-center gap-1"
              onClick={() => manualSyncMutation.mutateAsync().catch(() => undefined)}
              disabled={!statusQuery.data?.configured || manualSyncMutation.isPending}
            >
              <Cloud className="h-3.5 w-3.5" />
              Sync now
            </button>
          )}

          {mode === 'live' ? (
            <button
              type="button"
              className="h-7 rounded border px-2 text-[11px] hover:bg-muted flex items-center gap-1"
              onClick={() => buildTimeline().catch(() => undefined)}
              disabled={desksQuery.isFetching || desks.length === 0}
              title="Build a playback timeline from recent desk samples"
            >
              <Play className="h-3.5 w-3.5" />
              Playback
            </button>
          ) : (
            <>
              <button
                type="button"
                className="h-7 rounded border px-2 text-[11px] hover:bg-muted flex items-center gap-1"
                onClick={() => setPlaying((p) => !p)}
                disabled={!timeline}
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                className="h-7 rounded border px-2 text-[11px] hover:bg-muted"
                onClick={() => {
                  setMode('live')
                  setPlaying(false)
                  setTimeline(null)
                  setPlaybackTimeMs(null)
                  playbackTimeRef.current = null
                }}
              >
                Live
              </button>
            </>
          )}

          <div className="flex items-center gap-2 rounded border border-border px-2 py-1 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground">Anim</span>
            <input
              type="range"
              min={0.6}
              max={mode === 'playback' ? 2.5 : 1.6}
              step={0.1}
              value={speedScale}
              onChange={(event) => setSpeedScale(Number(event.target.value))}
              className="w-16"
            />
            <span className="w-8 text-right">{speedScale.toFixed(1)}x</span>
          </div>
        </div>

        {mode === 'playback' && timeline && (
          <div className="mt-2 flex items-center gap-2 rounded-xl border border-border/60 bg-background/90 px-2.5 py-1.5 text-[11px] text-muted-foreground shadow-lg backdrop-blur">
            <span className="font-medium text-foreground">Playback</span>
            {playbackTimeLabel && <span className="font-mono">{playbackTimeLabel}</span>}
            <input
              type="range"
              min={0}
              max={playbackDurationMs}
              value={playbackTimeMs !== null ? Math.max(0, playbackTimeMs - timeline.minTime) : 0}
              onChange={(e) => {
                if (!timeline) return
                const next = timeline.minTime + Number(e.target.value)
                playbackTimeRef.current = next
                setPlaybackTimeMs(next)
              }}
              onPointerDown={handlePlaybackScrubStart}
              onTouchStart={handlePlaybackScrubStart}
              onKeyDown={handlePlaybackScrubStart}
              className="w-56"
            />
          </div>
        )}
      </div>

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

          const targetHeightMm = desk.desired?.positionMm
          const holdUntil = desk.desired?.holdUntil
          const holdActive =
            holdUntil && !Number.isNaN(new Date(holdUntil).getTime())
              ? new Date(holdUntil).getTime() > Date.now()
              : false
          const hasActiveCommand = holdActive && typeof targetHeightMm === 'number'

          const playbackSample = mode === 'playback' ? getPlaybackSample(desk.deskId) : null
          const reportedHeightMm = playbackSample?.height ?? desk.reported.positionMm
          const commandActive = mode !== 'playback' && hasActiveCommand

          const collisionNow = mode === 'playback' ? (playbackSample?.collision ?? false) : false
          const statusNow =
            mode === 'playback'
              ? (playbackSample?.status ?? desk.reported.status)
              : desk.reported.status

          const hasConflict = isRecentCommandConflict(desk.latestCommand)
          const reportedFlags = desk.reported.flags ?? {}
          const movingUp =
            typeof targetHeightMm === 'number' && targetHeightMm > desk.reported.positionMm
          const movingDown =
            typeof targetHeightMm === 'number' && targetHeightMm < desk.reported.positionMm
          const blocked =
            reportedFlags.isPositionLost ||
            reportedFlags.isAntiCollision ||
            (reportedFlags.isOverloadProtectionUp && movingUp) ||
            (reportedFlags.isOverloadProtectionDown && movingDown)

          return (
            <DeskMesh
              key={desk.deskId}
              deskId={desk.deskId}
              layoutX={layout.x}
              layoutZ={layout.z}
              reportedHeightMm={reportedHeightMm}
              reportedSpeedMms={mode === 'playback' ? 0 : desk.reported.speedMms}
              reportedAt={
                mode === 'playback' ? undefined : (desk.reported.capturedAt ?? desk.updatedAt)
              }
              targetHeightMm={commandActive ? targetHeightMm : undefined}
              commandActive={commandActive}
              nominalSpeedMms={desk.metadata?.nominalSpeedMms ?? undefined}
              status={statusNow}
              online={desk.reported.online}
              collision={collisionNow}
              blocked={Boolean(blocked)}
              hasConflict={hasConflict}
              isSelected={desk.deskId === selectedDeskId}
              isHovered={desk.deskId === hoveredDeskId}
              showTarget={desk.deskId === selectedDeskId}
              speedScale={speedScale}
              playbackActive={mode === 'playback'}
              playbackPaused={mode === 'playback' && !playing}
              playbackRate={playbackRate}
              onHover={setHoveredDeskId}
              onClick={() => setSelectedDeskId(desk.deskId)}
            />
          )
        })}
      </Canvas>
    </div>
  )
}

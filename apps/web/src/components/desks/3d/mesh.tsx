import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group, Mesh } from 'three'
import { MIN_HEIGHT_DEFAULT, MAX_HEIGHT_DEFAULT } from '@desk-manager/shared'

type DeskMeshProps = {
  deskId: string
  layoutX: number
  layoutZ: number
  reportedHeightMm: number
  reportedSpeedMms?: number
  reportedAt?: string
  targetHeightMm?: number
  commandActive: boolean
  nominalSpeedMms?: number
  status: string
  online: boolean
  collision: boolean
  blocked: boolean
  hasConflict: boolean
  isSelected: boolean
  isHovered: boolean
  showTarget: boolean
  speedScale: number
  playbackActive: boolean
  playbackPaused: boolean
  playbackRate: number
  onHover: (deskId: string | null) => void
  onClick: () => void
}

const MIN_WORLD_HEIGHT = 0.65
const MAX_WORLD_HEIGHT = 1.2
const REPORT_STALE_MS = 4000
const BACKWARD_CORRECTION_THRESHOLD_MM = 30
const TARGET_VISIBLE_THRESHOLD_MM = 8
const SNAP_TO_REPORTED_THRESHOLD_MM = 6
const SPEED_SCALE = 0.9
const MAX_ANIM_SPEED_MMS = 120
const PLAYBACK_MAX_ANIM_SPEED_MMS = 200
const PLAYBACK_SPEED_BOOST = 1.3

const moveTowards = (current: number, target: number, maxStep: number) => {
  const diff = target - current
  if (Math.abs(diff) <= maxStep) return target
  return current + Math.sign(diff) * maxStep
}

export function DeskMesh({
  deskId,
  layoutX,
  layoutZ,
  reportedHeightMm,
  reportedSpeedMms,
  reportedAt,
  targetHeightMm,
  commandActive,
  nominalSpeedMms,
  status,
  online,
  collision,
  blocked,
  hasConflict,
  isSelected,
  isHovered,
  showTarget,
  speedScale,
  playbackActive,
  playbackPaused,
  playbackRate,
  onHover,
  onClick,
}: DeskMeshProps) {
  const groupRef = useRef<Group>(null)
  const tableRef = useRef<Mesh>(null)
  const hitboxRef = useRef<Mesh>(null)
  const targetRef = useRef<Mesh>(null)
  const legFLRef = useRef<Mesh>(null)
  const legFRRef = useRef<Mesh>(null)
  const legBLRef = useRef<Mesh>(null)
  const legBRRef = useRef<Mesh>(null)

  const currentHeightRef = useRef(reportedHeightMm)
  const reportedHeightRef = useRef(reportedHeightMm)
  const lastReportedHeightRef = useRef(reportedHeightMm)
  const lastReportedEpochRef = useRef<number | null>(null)
  const reportedVelocityRef = useRef(0)
  const targetHeightRef = useRef<number | null>(null)
  const lastReportedAtRef = useRef(performance.now())
  const speedRef = useRef(nominalSpeedMms ?? 32)

  const heightToLift = (heightMm: number) => {
    const clamped = Math.min(Math.max(heightMm, MIN_HEIGHT_DEFAULT), MAX_HEIGHT_DEFAULT)
    const normalized = (clamped - MIN_HEIGHT_DEFAULT) / (MAX_HEIGHT_DEFAULT - MIN_HEIGHT_DEFAULT)
    return MIN_WORLD_HEIGHT + normalized * (MAX_WORLD_HEIGHT - MIN_WORLD_HEIGHT)
  }

  useEffect(() => {
    const fallback = nominalSpeedMms ?? 32
    const reportedSpeed =
      typeof reportedSpeedMms === 'number' && reportedSpeedMms > 0 ? reportedSpeedMms : null
    speedRef.current = reportedSpeed ?? fallback
  }, [nominalSpeedMms, reportedSpeedMms])

  useEffect(() => {
    reportedHeightRef.current = reportedHeightMm
    const reportedAtMs =
      reportedAt && !Number.isNaN(new Date(reportedAt).getTime())
        ? new Date(reportedAt).getTime()
        : null
    const previousEpoch = lastReportedEpochRef.current
    if (reportedAtMs === null) {
      reportedVelocityRef.current = 0
      lastReportedEpochRef.current = null
    } else {
      if (previousEpoch !== null) {
        const deltaMs = Math.max(0, reportedAtMs - previousEpoch)
        const deltaHeight = reportedHeightMm - lastReportedHeightRef.current
        if (deltaMs > 0 && Math.abs(deltaHeight) > 0.5) {
          reportedVelocityRef.current = (deltaHeight / deltaMs) * 1000
        }
      }
      lastReportedEpochRef.current = reportedAtMs
    }

    if (typeof reportedSpeedMms === 'number' && reportedSpeedMms > 0) {
      const inferredDirection =
        Math.sign(reportedVelocityRef.current) ||
        Math.sign(reportedHeightMm - lastReportedHeightRef.current) ||
        1
      if (Math.abs(reportedVelocityRef.current) < 1) {
        reportedVelocityRef.current = reportedSpeedMms * inferredDirection
      }
    }

    const ageMs = reportedAtMs ? Math.max(0, Date.now() - reportedAtMs) : 0
    lastReportedAtRef.current = performance.now() - ageMs
    lastReportedHeightRef.current = reportedHeightMm
    if (!commandActive) {
      const delta = Math.abs(reportedHeightMm - currentHeightRef.current)
      if (delta <= SNAP_TO_REPORTED_THRESHOLD_MM) {
        currentHeightRef.current = reportedHeightMm
      }
    }
  }, [reportedHeightMm, commandActive, reportedAt, reportedSpeedMms])

  useEffect(() => {
    targetHeightRef.current =
      commandActive && typeof targetHeightMm === 'number' ? targetHeightMm : null
  }, [commandActive, targetHeightMm])

  useEffect(() => {
    if (playbackActive && playbackPaused) {
      currentHeightRef.current = reportedHeightMm
    }
  }, [playbackActive, playbackPaused, reportedHeightMm])

  useFrame((_, delta) => {
    const tableMesh = tableRef.current
    if (!tableMesh) return

    const reported = reportedHeightRef.current
    const target = targetHeightRef.current
    const now = performance.now()
    const staleReported = now - lastReportedAtRef.current > REPORT_STALE_MS
    const velocity = reportedVelocityRef.current
    const speedCap = playbackActive ? PLAYBACK_MAX_ANIM_SPEED_MMS : MAX_ANIM_SPEED_MMS
    const velocitySpeed = Math.min(speedCap, Math.abs(velocity))
    const baseSpeed = Math.max(speedRef.current, velocitySpeed)
    const speedFactor = playbackActive ? playbackRate * PLAYBACK_SPEED_BOOST : speedScale
    const speed = Math.max(8, baseSpeed * SPEED_SCALE * speedFactor)
    const maxStep = speed * delta
    const predictedHeight =
      !staleReported && Math.abs(velocity) > 1
        ? reported + (velocity * (now - lastReportedAtRef.current)) / 1000
        : reported
    const clampedPredicted = Math.min(
      Math.max(predictedHeight, MIN_HEIGHT_DEFAULT),
      MAX_HEIGHT_DEFAULT
    )

    let nextHeight = currentHeightRef.current

    if (target !== null) {
      nextHeight = moveTowards(nextHeight, target, maxStep)

      if (reported > nextHeight) {
        nextHeight = moveTowards(nextHeight, reported, maxStep * 1.5)
      } else if (
        staleReported &&
        Math.abs(reported - nextHeight) > BACKWARD_CORRECTION_THRESHOLD_MM
      ) {
        nextHeight = moveTowards(nextHeight, reported, maxStep * 0.5)
      }
    } else {
      nextHeight = moveTowards(nextHeight, clampedPredicted, maxStep)
    }

    currentHeightRef.current = nextHeight

    const tableLift = heightToLift(nextHeight)
    tableMesh.position.y = tableLift

    const legHeight = tableLift
    const updateLeg = (mesh: Mesh | null, x: number, z: number) => {
      if (!mesh) return
      mesh.position.set(x, legHeight / 2, z)
      mesh.scale.set(1, legHeight, 1)
    }

    updateLeg(legFLRef.current, -0.5, -0.3)
    updateLeg(legFRRef.current, 0.5, -0.3)
    updateLeg(legBLRef.current, -0.5, 0.3)
    updateLeg(legBRRef.current, 0.5, 0.3)

    const targetMesh = targetRef.current
    if (targetMesh) {
      if (target !== null && showTarget) {
        const targetLift = heightToLift(target)
        targetMesh.visible =
          Math.abs(target - nextHeight) >= TARGET_VISIBLE_THRESHOLD_MM &&
          Math.abs(targetLift - tableLift) > 0.01
        targetMesh.position.y = targetLift
      } else {
        targetMesh.visible = false
      }
    }

    const hitbox = hitboxRef.current
    if (hitbox) {
      hitbox.position.y = tableLift + 0.06
    }
  })

  // Height-based color gradient for normal desks, with overrides for status.
  // 210 = blue, 120 = green.
  const normalizedForColor = (() => {
    const clamped = Math.min(Math.max(reportedHeightMm, MIN_HEIGHT_DEFAULT), MAX_HEIGHT_DEFAULT)
    return (clamped - MIN_HEIGHT_DEFAULT) / (MAX_HEIGHT_DEFAULT - MIN_HEIGHT_DEFAULT)
  })()
  const heightHue = 210 - 90 * normalizedForColor
  const heightColor = `hsl(${heightHue}, 55%, 55%)`

  const isOffline = !online || status === 'PowerOff'
  const isCollision = collision || status === 'Collision'
  const isBlocked = blocked && !isCollision
  const useStatusColor = !playbackActive

  // State-driven colors: grey (offline), red (collision), amber (blocked), purple (command conflict), blue/green (height gradient)
  const baseColor = isOffline ? '#9ca3af' : heightColor
  const color = useStatusColor
    ? isOffline
      ? '#9ca3af'
      : isCollision
        ? '#dc2626'
        : isBlocked
          ? '#f59e0b'
          : hasConflict
            ? '#7c3aed'
            : heightColor
    : baseColor

  const outlineColor = isSelected ? '#10b981' : isHovered ? '#38bdf8' : undefined
  const emissiveColor = isCollision
    ? '#ef4444'
    : isBlocked
      ? '#f59e0b'
      : hasConflict
        ? '#a855f7'
        : (outlineColor ?? '#000000')
  const emissiveIntensity = useStatusColor
    ? isCollision || isBlocked
      ? 0.35
      : hasConflict || outlineColor
        ? 0.3
        : 0
    : isCollision || isBlocked
      ? 0.25
      : hasConflict || outlineColor
        ? 0.25
        : 0

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Click handler is attached to the group
    <group ref={groupRef} position={[layoutX, 0, layoutZ]} onClick={onClick}>
      <mesh
        ref={hitboxRef}
        position={[0, 0.06, 0]}
        onPointerOver={(event) => {
          event.stopPropagation()
          onHover(deskId)
        }}
        onPointerOut={(event) => {
          event.stopPropagation()
          onHover(null)
        }}
        onClick={(event) => {
          event.stopPropagation()
          onClick()
        }}
      >
        <boxGeometry args={[1.8, 0.2, 1.1]} />
        <meshStandardMaterial transparent opacity={0} />
      </mesh>
      <mesh position={[0, 0.01, 0]} visible={isSelected || isHovered}>
        <boxGeometry args={[1.7, 0.02, 1]} />
        <meshStandardMaterial
          color={isSelected ? '#10b981' : '#38bdf8'}
          transparent
          opacity={isSelected ? 0.25 : 0.18}
        />
      </mesh>
      <mesh ref={targetRef} position={[0, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.45, 0.02, 0.85]} />
        <meshStandardMaterial
          color="#0ea5e9"
          emissive="#0ea5e9"
          emissiveIntensity={0.2}
          opacity={0.18}
          transparent
        />
      </mesh>
      <mesh ref={tableRef} position={[0, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.4, 0.08, 0.8]} />
        <meshStandardMaterial
          color={color}
          metalness={0.1}
          roughness={0.5}
          emissive={emissiveColor}
          emissiveIntensity={emissiveIntensity}
          transparent={isOffline}
          opacity={isOffline ? 0.55 : 1}
        />
      </mesh>
      <mesh ref={legFLRef} position={[-0.5, 0.35, -0.3]} receiveShadow>
        <boxGeometry args={[0.06, 1, 0.06]} />
        <meshStandardMaterial color={isOffline ? '#6b7280' : '#4b5563'} />
      </mesh>
      <mesh ref={legFRRef} position={[0.5, 0.35, -0.3]} receiveShadow>
        <boxGeometry args={[0.06, 1, 0.06]} />
        <meshStandardMaterial color={isOffline ? '#6b7280' : '#4b5563'} />
      </mesh>
      <mesh ref={legBLRef} position={[-0.5, 0.35, 0.3]} receiveShadow>
        <boxGeometry args={[0.06, 1, 0.06]} />
        <meshStandardMaterial color={isOffline ? '#6b7280' : '#4b5563'} />
      </mesh>
      <mesh ref={legBRRef} position={[0.5, 0.35, 0.3]} receiveShadow>
        <boxGeometry args={[0.06, 1, 0.06]} />
        <meshStandardMaterial color={isOffline ? '#6b7280' : '#4b5563'} />
      </mesh>
    </group>
  )
}

import { useEffect, useRef, useState } from 'react'
import { MIN_HEIGHT_DEFAULT, MAX_HEIGHT_DEFAULT } from '@desk-manager/shared'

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

export function DeskMesh({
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
  const groupRef = useRef<React.ReactNode>(null)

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
    const clamped = Math.min(Math.max(smoothedHeight, MIN_HEIGHT_DEFAULT), MAX_HEIGHT_DEFAULT)
    return (clamped - MIN_HEIGHT_DEFAULT) / (MAX_HEIGHT_DEFAULT - MIN_HEIGHT_DEFAULT)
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
    // biome-ignore lint/a11y/noStaticElementInteractions: Click handler is attached to the group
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

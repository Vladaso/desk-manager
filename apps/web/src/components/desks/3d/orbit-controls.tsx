import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'

export function SimpleOrbitControls() {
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
    const x = radius * Math.sin(phi) * Math.cos(theta)
    const z = radius * Math.sin(phi) * Math.sin(theta)
    const y = radius * Math.cos(phi)
    camera.position.set(x, y, z)
    camera.lookAt(0, 0, 0)
  })

  return null
}

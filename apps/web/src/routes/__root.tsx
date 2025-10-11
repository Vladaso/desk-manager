import { createRootRoute, Outlet } from '@tanstack/react-router'
import '../globals.css'

const RootLayout = () => <Outlet />

export const Route = createRootRoute({ component: RootLayout })

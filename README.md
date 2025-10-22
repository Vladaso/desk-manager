# Desk Manager

Smart desk management system with a web and mobile app. Hardware integration and a centralized backend service.

## Tech Stack

- **Backend**: Node.js, Hono, PostgreSQL, Drizzle ORM, Better Auth
- **Mobile**: React Native, Expo, Tamagui, Apple Watch integration
- **Web**: React 19, Vite, TanStack Router, Radix UI, Three.js
- **Shared**: TypeScript, Zod validation schemas
- **Infra**: Docker, Python hardware simulator

## Features

- Smart desk height control and monitoring
- Real-time status tracking
- Multi-platform support (web, mobile)
- User authentication and organization management
- Hardware integration via WiFi-2-BLE bridge

## Prerequisites

- Relatively new Node.js version
- pnpm - [installation](https://pnpm.io/installation)
- Docker
- Python 3.10+
- Building for Android:
    - [Android Studio](https://developer.android.com/studio) - download from Android website
    - Android SDK
    - Virtual android device [setup](https://developer.android.com/studio/run/managing-avds)
- Building for iOS:
    - Xcode - download from App Store
    - Xcode Command Line Tools
    - iOS simulator (optionally watchOS)

## Quick Start

```bash
# Install dependencies
pnpm install

# Start infrastructure (PostgreSQL and WiFi-2-BLE simulator)
pnpm infra:up

# Copy the .env.example files in 
# 
# apps/backend 
# apps/mobile 
# apps/web
# 
# to .env in each folder and fill in the values.

# Migrate the database
pnpm db:push

# Run the backend
pnpm dev:backend

# (optional) Run the web app
pnpm dev:web

# (optional) First run, iOS app
cd apps/mobile && npx expo run:ios

# (optional) First run, Android app
cd apps/mobile && npx expo run:android

# (optional) Mobile app, subsequent runs
pnpm dev:mobile
```

## Scripts

- `pnpm dev:web` - Start web app
- `pnpm dev:mobile` - Start mobile app
- `pnpm dev:backend` - Start backend
- `pnpm infra:up` - Start infrastructure
- `pnpm infra:down` - Stop infrastructure

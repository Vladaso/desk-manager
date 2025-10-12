import { defaultConfig } from '@tamagui/config/v4'
import { shorthands } from '@tamagui/shorthands'
import { themes, tokens } from '@tamagui/themes'
import { createTamagui } from 'tamagui'

const appConfig = createTamagui({
  ...defaultConfig,
  defaultTheme: 'light',
  settings: {
    themeClassNameOnRoot: true,
  },
  shorthands,
  themes,
  tokens,
  components: {
    Button: {
      pressStyle: {
        backgroundColor: '$color',
      },
    },
  },
})

export type AppConfig = typeof appConfig

declare module 'tamagui' {
  interface TamaguiCustomConfig extends AppConfig {}
}

export const config = appConfig

import { createInterFont } from '@tamagui/font-inter'
import { createMedia } from '@tamagui/react-native-media-driver'
import { shorthands } from '@tamagui/shorthands'
import { themes, tokens } from '@tamagui/themes'
import { createTamagui } from 'tamagui'

const headingFont = createInterFont()
const bodyFont = createInterFont()

const appConfig = createTamagui({
  defaultTheme: 'light',
  shouldAddPrefersColorThemes: false,
  themeClassNameOnRoot: true,
  shorthands,
  fonts: {
    heading: headingFont,
    body: bodyFont,
    newYork: {
      family: 'NewYork',
      size: {
        1: 12,
        2: 14,
        3: 16,
        4: 18,
        5: 20,
        6: 24,
        7: 28,
        8: 32,
        9: 36,
        10: 40,
      },
      weight: {
        4: '400',
        5: '500',
        6: '600',
        7: '700',
      },
      letterSpacing: {
        4: 0,
        5: -1,
        6: -2,
        7: -3,
        8: -4,
        9: -5,
      },
      face: {
        700: { normal: 'NewYork-Bold' },
      },
    },
  },
  themes: {
    light: {
      ...themes.light,
      background: '#FFFFFF',
      backgroundHover: '#F5F5F5',
      backgroundPress: '#E5E5E5',
      backgroundFocus: '#F5F5F5',
      color: '#000000',
      borderColor: '#E5E5E5',
      placeholderColor: '#666666',
      gray1: '#F8F9FA',
      gray2: '#F1F3F4',
      gray3: '#E8EAED',
      gray4: '#DADCE0',
      gray5: '#BDC1C6',
      gray6: '#9AA0A6',
      gray7: '#80868B',
      gray8: '#5F6368',
      gray9: '#3C4043',
      gray10: '#202124',
      gray11: '#1A1A1A',
      gray12: '#000000',
      cardBackground: '#FFFFFF',
      cardBorder: '#E5E5E5',
      accentBackground: '#F8F9FA',
    },
    dark: {
      ...themes.dark,
      background: '#0A0A0A',
      backgroundHover: '#1F1F1F',
      backgroundPress: '#2F2F2F',
      backgroundFocus: '#1F1F1F',
      color: '#FFFFFF',
      borderColor: '#474747',
      placeholderColor: '#707070',
      gray1: '#1A1A1A',
      gray2: '#2F2F2F',
      gray3: '#404040',
      gray4: '#525252',
      gray5: '#666666',
      gray6: '#808080',
      gray7: '#999999',
      gray8: '#B3B3B3',
      gray9: '#CCCCCC',
      gray10: '#E6E6E6',
      gray11: '#F0F0F0',
      gray12: '#FFFFFF',
      cardBackground: '#1A1A1A',
      cardBorder: '#474747',
      accentBackground: '#2F2F2F',
    },
  },
  tokens,
  media: createMedia({
    xs: { maxWidth: 660 },
    sm: { maxWidth: 800 },
    md: { maxWidth: 1020 },
    lg: { maxWidth: 1280 },
    xl: { maxWidth: 1420 },
    xxl: { maxWidth: 1600 },
    gtXs: { minWidth: 660 + 1 },
    gtSm: { minWidth: 800 + 1 },
    gtMd: { minWidth: 1020 + 1 },
    gtLg: { minWidth: 1280 + 1 },
    short: { maxHeight: 820 },
    tall: { minHeight: 820 },
    hoverNone: { hover: 'none' },
    pointerCoarse: { pointer: 'coarse' },
  }),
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

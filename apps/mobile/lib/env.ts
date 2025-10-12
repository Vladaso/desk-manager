import { Platform } from 'react-native'

const backendUrl =
  Platform.OS === 'android'
    ? process.env.EXPO_PUBLIC_BACKEND_URL.replace('localhost', '10.0.2.2')
    : process.env.EXPO_PUBLIC_BACKEND_URL

export const Env = {
  backendUrl,
}

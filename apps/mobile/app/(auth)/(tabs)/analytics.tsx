import Navbar from '@/components/common/navbar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { View } from 'tamagui'

export default function Analytics() {
  const insets = useSafeAreaInsets()

  return (
    <View flex={1} paddingTop={insets.top}>
      <Navbar title="Analytics" />
    </View>
  )
}

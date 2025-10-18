import { View } from 'tamagui'
import Navbar from '@/components/common/navbar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

export default function ConfigureRoutinePage() {
  const insets = useSafeAreaInsets()

  return (
    <View flex={1} paddingTop={insets.top} paddingBottom={'$4'}>
      <Navbar title="Configure Routine" showBackButton />
    </View>
  )
}

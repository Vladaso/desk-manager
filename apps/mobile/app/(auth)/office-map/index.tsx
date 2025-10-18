import { X } from '@tamagui/lucide-icons'
import { TouchableOpacity } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { View } from 'tamagui'
import { router } from 'expo-router'
import Navbar from '@/components/common/navbar'

export default function OfficeMapPage() {
  const insets = useSafeAreaInsets()

  return (
    <View flex={1} paddingTop={insets.top} paddingBottom={'$4'}>
      <View
        flexDirection="row"
        justifyContent="space-between"
        alignItems="center"
        paddingRight={'$4'}
      >
        <Navbar title="Office Map" />
        <TouchableOpacity activeOpacity={0.7} onPress={() => router.back()}>
          <X size={24} color="black" />
        </TouchableOpacity>
      </View>
    </View>
  )
}

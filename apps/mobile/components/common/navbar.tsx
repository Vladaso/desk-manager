import { ArrowLeft } from '@tamagui/lucide-icons'
import { router } from 'expo-router'
import { TouchableOpacity } from 'react-native'
import { View, Text } from 'tamagui'

interface NavbarProps {
  title: string
  showBackButton?: boolean
  trailingComponent?: React.ReactNode
}

export default function Navbar({ title, showBackButton = false, trailingComponent }: NavbarProps) {
  return (
    <View
      paddingHorizontal={'$4'}
      paddingTop={'$2'}
      paddingBottom={'$2'}
      flexDirection="row"
      justifyContent="space-between"
      alignItems="center"
    >
      <View flexDirection="row" alignItems="center" gap={'$3'}>
        {showBackButton && (
          <TouchableOpacity activeOpacity={0.7} onPress={() => router.back()}>
            <ArrowLeft strokeWidth={1.5} size={24} />
          </TouchableOpacity>
        )}
        <Text fontSize={26} fontWeight="bold">
          {title}
        </Text>
      </View>

      {trailingComponent && trailingComponent}
    </View>
  )
}

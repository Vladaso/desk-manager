import { ArrowLeft } from '@tamagui/lucide-icons'
import { router } from 'expo-router'
import { TouchableOpacity } from 'react-native'
import { useTheme } from 'tamagui'
import { View, Text } from 'tamagui'

interface NavbarProps {
  title: string
  showBackButton?: boolean
  trailingButtonText?: string
  trailingButtonOnPress?: () => void
}

export default function Navbar({
  title,
  showBackButton = false,
  trailingButtonText,
  trailingButtonOnPress,
}: NavbarProps) {
  const theme = useTheme()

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

      {trailingButtonText && (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={trailingButtonOnPress}
          style={{
            position: 'absolute',
            right: 12,
            backgroundColor: theme['default-green'].get(),
            width: 126,
            height: 40,
            borderRadius: 100,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text fontSize={12} fontWeight={'500'} color={'white'}>
            {trailingButtonText}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  )
}

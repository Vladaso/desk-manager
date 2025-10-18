import { ChevronRight } from '@tamagui/lucide-icons'
import { View, Text } from 'tamagui'
import React from 'react'
import { TouchableOpacity } from 'react-native'

interface SettingsTileProps {
  title: string
  icon: React.ReactNode
  variant?: 'default' | 'destructive'
  onPress: () => void
}

export default function SettingsTile({
  title,
  icon,
  variant = 'default',
  onPress,
}: SettingsTileProps) {
  const iconWithColor = React.isValidElement(icon)
    ? React.cloneElement(icon, {
        color: variant === 'default' ? '$gray11' : '$red11',
        size: 22,
        strokeWidth: 1.5,
      } as Partial<Record<string, unknown>>)
    : icon

  return (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress}>
      <View
        flexDirection="row"
        justifyContent="space-between"
        alignItems="center"
        backgroundColor={'white'}
        paddingVertical={'$3'}
        paddingHorizontal={'$3.5'}
        borderRadius={'$4'}
      >
        <View flexDirection="row" alignItems="center" gap={'$2'}>
          <View>{iconWithColor}</View>
          <Text
            fontSize={'$3.5'}
            color={variant === 'default' ? '$gray11' : '$red11'}
            fontWeight="500"
          >
            {title}
          </Text>
        </View>

        <ChevronRight size={20} color={variant === 'default' ? '$gray11' : '$red11'} />
      </View>
    </TouchableOpacity>
  )
}

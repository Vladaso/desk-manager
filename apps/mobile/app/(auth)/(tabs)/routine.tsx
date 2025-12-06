import Navbar from '@/components/common/navbar'
import { View, Text, ScrollView, useTheme } from 'tamagui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CircleAlert } from '@tamagui/lucide-icons'
import { TouchableOpacity } from 'react-native'
import { ArrowRightToLine } from '@tamagui/lucide-icons'
import { router } from 'expo-router'

const mockData = [
  {
    id: 1,
    title: 'Stand up',
    description: '23 minutes',
  },
  {
    id: 2,
    title: 'Sit down',
    description: '1 hour and 3 minutes',
  },
  {
    id: 3,
    title: 'Stand up',
    description: '1 hour and 23 minutes',
  },
  {
    id: 4,
    title: 'Sit down',
    description: '2 hours and 7 minutes',
  },
  {
    id: 5,
    title: 'End of day',
    description: 'Your routine for the day is finished',
  },
]

export default function Routine() {
  const insets = useSafeAreaInsets()
  const theme = useTheme()

  return (
    <View flex={1} paddingTop={insets.top}>
      <Navbar
        title="Routine"
        trailingComponent={
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => router.push('/configure-routine')}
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
              Configure
            </Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: '$3.5', paddingBottom: 100 }}
      >
        <View flexDirection={'row'} alignItems={'center'} gap={'$2'} marginTop={'$2'}>
          <CircleAlert strokeWidth={1.5} size={24} color={'$default-green'} />
          <Text fontSize={18} fontWeight={'600'} color={'$default-green'}>
            Upcoming change
          </Text>
        </View>

        <View>
          <View backgroundColor="white" padding={'$3.5'} borderRadius={'$4'} marginTop={'$4'}>
            <Text fontSize={18} fontWeight={'600'}>
              Stand up
            </Text>
            <Text fontSize={14} marginTop={'$1.5'}>
              Your desk will be raised to <Text fontWeight="bold">90 cm</Text> in{' '}
              <Text fontWeight="bold">23 minutes</Text>.
            </Text>

            <View marginTop={'$6'} flexDirection={'row'} justifyContent={'space-between'}>
              <TouchableOpacity activeOpacity={0.7} onPress={() => {}}>
                <Text fontSize={16} fontWeight={'bold'}>
                  Skip
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {}}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Text fontSize={16} fontWeight={'bold'} color={'$default-green'}>
                  Fast forward
                </Text>
                <ArrowRightToLine strokeWidth={1.5} size={20} color={'$default-green'} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View marginTop={'$4'} paddingHorizontal={'$3'}>
          {mockData.map((item, index) => (
            <View key={item.id} flexDirection={'row'} alignItems={'flex-start'} gap={'$2.5'}>
              <View flexDirection={'row'} alignItems={'center'} gap={'$2'}>
                <View flexDirection={'column'} alignItems={'center'}>
                  <View
                    backgroundColor={`${theme['default-green'].get()}33`}
                    width={22}
                    height={22}
                    borderRadius={'100%'}
                    alignItems={'center'}
                    justifyContent={'center'}
                  >
                    <View
                      backgroundColor={'$default-green'}
                      width={16}
                      height={16}
                      borderRadius={'100%'}
                    />
                  </View>

                  {index !== mockData.length - 1 && (
                    <View width={4} height={80} backgroundColor={'$default-green'} />
                  )}
                </View>
              </View>

              <View flexDirection={'column'} gap={'$1'}>
                <Text fontSize={20} fontWeight={'600'}>
                  {item.title}
                </Text>
                <Text marginTop={'$1'}>{item.description}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  )
}

import { Text, View, ScrollView, Image } from 'tamagui'
import Navbar from '@/components/common/navbar'
import {
  Button as SwiftUIButton,
  ContextMenu as SwiftUIContextMenu,
  Host as SwiftUIHost,
} from '@expo/ui/swift-ui'
import {
  ArrowRightToLine,
  BrushCleaning,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  GalleryHorizontalEnd,
  Map as MapIcon,
  MoreVertical,
  Pin,
  Play,
  Radio,
} from '@tamagui/lucide-icons'
import { Alert, Dimensions, Platform, TouchableOpacity } from 'react-native'
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
// import { AppState } from 'react-native'
// import {
//   startListening,
//   addChangeListener,
//   removeListener,
//   disableListening,
//   sendToWatch,
// } from '@/modules/watch-module'
import DeskSelector from '@/components/desks/desk-selector'
import { useDesks } from '@/lib/providers/desks-provider'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { client } from '@/lib/api/client'
import type { DeskPreset } from '../../../../backend/src/db/schema'
import { toast } from 'sonner-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '@/lib/providers/auth-provider'
import { MAX_HEIGHT_DEFAULT } from '@desk-manager/shared'

export default function Index() {
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const { desk, desks, selectedDeskId, setSelectedDeskId } = useDesks()
  const { user } = useAuth()

  const [heightUpdateMode, setHeightUpdateMode] = useState<'up' | 'down' | null>(null)
  const [height, setHeight] = useState(0)
  const isLongPressActive = useRef(false)

  const { mutate: moveDesk } = useMutation({
    mutationFn: async (positionMm: number) => {
      const response = await client.api.desks[':deskId'].move.$post({
        param: { deskId: selectedDeskId ?? '' },
        json: { positionMm },
      })
      const result = await response.json()
      if (!response.ok) {
        toast.error((result as { message?: string }).message ?? 'Failed to move desk')
        throw new Error((result as { message?: string }).message ?? 'Failed to move desk')
      }
      return result
    },
  })

  useEffect(() => {
    if (desk) {
      setHeight(desk.reported?.positionMm ?? 0)
    }
  }, [desk])

  // const sendHeightToWatch = async (finalHeight: number) => {
  //   try {
  //     await sendToWatch({ height: finalHeight })
  //   } catch (error) {
  //     console.error('Error sending height to watch:', error)
  //   }
  // }

  const handlePresetSelect = (preset: DeskPreset) => {
    setHeight(preset.heightMm)
    moveDesk(preset.heightMm)
    // sendHeightToWatch(preset.heightMm)
  }

  const handleAndroidMoreMenu = (preset: DeskPreset) => {
    Alert.alert('Delete preset', 'Are you sure you want to delete this preset?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => await deletePreset(preset.id) },
    ])
  }

  // const appState = useRef(AppState.currentState)
  // useEffect(() => {
  //   startListening()

  //   addChangeListener((val) => {
  //     setHeight(val.height)
  //   })

  //   return () => {
  //     removeListener()
  //   }
  // }, [])

  // useEffect(() => {
  //   const subscription = AppState.addEventListener('change', (nextAppState) => {
  //     if (nextAppState === 'inactive') {
  //       disableListening()
  //       removeListener()
  //     }

  //     if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
  //       startListening()

  //       addChangeListener((val) => {
  //         setHeight(val.height)
  //       })
  //     }

  //     appState.current = nextAppState
  //   })

  //   return () => {
  //     subscription.remove()
  //   }
  // }, [])

  useEffect(() => {
    if (!heightUpdateMode) return

    const interval = setInterval(() => {
      if (heightUpdateMode === 'up') {
        setHeight((prev) => prev + 1)
      } else if (heightUpdateMode === 'down') {
        setHeight((prev) => {
          const newHeight = prev - 1
          if (newHeight < 0) return prev
          return newHeight
        })
      }
    }, 200)

    return () => clearInterval(interval)
  }, [heightUpdateMode])

  const handleUpPress = () => {
    if (!isLongPressActive.current) {
      const newHeight = height + 1
      setHeight(newHeight)
      // sendHeightToWatch(newHeight)
    }
  }

  const handleUpLongPress = () => {
    isLongPressActive.current = true
    setHeightUpdateMode('up')
  }

  const handleUpPressOut = () => {
    if (isLongPressActive.current) {
      setHeightUpdateMode(null)
      moveDesk(height)
      // sendHeightToWatch(height)
      setTimeout(() => {
        isLongPressActive.current = false
      }, 100)
    }
  }

  const handleDownPress = () => {
    if (!isLongPressActive.current) {
      if (height <= 0) return
      const newHeight = height - 1
      setHeight(newHeight)
      // sendHeightToWatch(newHeight)
    }
  }

  const handleDownLongPress = () => {
    isLongPressActive.current = true
    setHeightUpdateMode('down')
  }

  const handleDownPressOut = () => {
    if (isLongPressActive.current) {
      setHeightUpdateMode(null)
      moveDesk(height)
      // sendHeightToWatch(height)
      setTimeout(() => {
        isLongPressActive.current = false
      }, 100)
    }
  }

  const { data: deskPresets } = useQuery<DeskPreset[]>({
    queryKey: ['deskPresets', desk?.id],
    queryFn: async () => {
      const response = await client.api.desks[':deskId'].presets.$get({
        param: { deskId: selectedDeskId ?? '' },
      })
      const result = await response.json()
      return result.presets
    },
    enabled: !!selectedDeskId,
  })

  const { mutateAsync: createPreset } = useMutation({
    mutationFn: async () => {
      const response = await client.api.desks[':deskId'].presets.$post({
        param: { deskId: selectedDeskId ?? '' },
        json: {
          heightMm: height,
        },
      })
      const result = await response.json()
      if (!response.ok) {
        toast.error((result as { message?: string }).message ?? 'Failed to create preset')
        return
      }
      return result
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deskPresets', selectedDeskId] })
    },
  })

  const { mutateAsync: deletePreset } = useMutation({
    mutationFn: async (presetId: string) => {
      console.log('deletePreset', presetId, selectedDeskId)
      if (!selectedDeskId) return
      const response = await client.api.desks[':deskId'].presets[':presetId'].$delete({
        param: { deskId: selectedDeskId, presetId },
      })
      const result = await response.json()
      if (!response.ok) {
        toast.error((result as { message?: string }).message ?? 'Failed to delete preset')
        return
      }
      return result
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deskPresets', selectedDeskId] })
      toast.success('Preset deleted')
    },
  })

  const { mutateAsync: cleanDesk } = useMutation({
    mutationFn: async () => {
      const response = await client.api.desks.cleaning['move-all'].$post({
        json: { positionMm: MAX_HEIGHT_DEFAULT },
      })
      const result = await response.json()
      if (!response.ok) {
        toast.error((result as { message?: string }).message ?? 'Failed to clean desk')
        return
      }
      return result
    },
    onSuccess: () => {
      toast.success('Cleaning mode dispatched')
    },
  })

  if (!desk) {
    return null
  }

  return (
    <View flex={1} paddingTop={insets.top}>
      <Navbar
        title="Your Desk"
        trailingComponent={
          <DeskSelector
            desks={desks}
            selectedDeskId={selectedDeskId}
            onDeskSelect={setSelectedDeskId}
          />
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        marginTop={'$2'}
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        <Image
          source={require('../../../assets/images/hero-desk.png')}
          style={{ width: '100%', height: Dimensions.get('window').height * 0.3 }}
        />

        <View
          width={'100%'}
          flexDirection={'row'}
          justifyContent={'space-between'}
          alignItems={'center'}
          paddingHorizontal={'$3.5'}
        >
          <View flexDirection={'column'} gap={'$1'}>
            <Text textTransform={'uppercase'} fontSize={'$3'} fontWeight={'bold'}>
              {desk?.name}
            </Text>

            <View flexDirection={'row'} alignItems={'center'} gap={'$2'}>
              {desk?.reported?.status?.toLowerCase() === 'normal' ? (
                <Radio strokeWidth={1.5} size={20} color={'$default-green'} />
              ) : (
                <CircleAlert strokeWidth={1.5} size={20} color={'red'} />
              )}
              {desk?.reported?.status?.toLowerCase() === 'normal' ? (
                <Text
                  fontSize={'$2.5'}
                  textTransform="uppercase"
                  fontWeight={'500'}
                  color={'$default-green'}
                >
                  Connected
                </Text>
              ) : (
                <Text fontSize={'$2.5'} textTransform="uppercase" fontWeight={'500'} color={'red'}>
                  Error
                </Text>
              )}
            </View>
          </View>

          <View flexDirection={'row'} alignItems={'center'} gap={'$3'}>
            {user.role === 'cleaner' && (
              <TouchableOpacity activeOpacity={0.7} onPress={async () => await cleanDesk()}>
                <View
                  backgroundColor={'white'}
                  width={50}
                  height={50}
                  borderRadius={'100%'}
                  alignItems={'center'}
                  justifyContent={'center'}
                  shadowColor={'gray'}
                  shadowOffset={{ width: 0, height: 2 }}
                  shadowOpacity={0.25}
                  shadowRadius={3.84}
                  elevationAndroid={5}
                >
                  <BrushCleaning strokeWidth={1.5} size={24} />
                </View>
              </TouchableOpacity>
            )}

            <TouchableOpacity activeOpacity={0.7} onPress={() => router.push('/office-map')}>
              <View
                backgroundColor={'white'}
                width={50}
                height={50}
                borderRadius={'100%'}
                alignItems={'center'}
                justifyContent={'center'}
                shadowColor={'gray'}
                shadowOffset={{ width: 0, height: 2 }}
                shadowOpacity={0.25}
                shadowRadius={3.84}
                elevationAndroid={5}
              >
                <MapIcon strokeWidth={1.5} size={24} />
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <Text fontSize={22} fontWeight={'600'} marginTop={'$1'} paddingHorizontal={'$3.5'}>
          {desk?.reported?.status?.toLowerCase() === 'normal'
            ? 'Ready for operation'
            : 'Collision detected'}
        </Text>

        <View
          flexDirection={'row'}
          justifyContent={'space-between'}
          alignItems={'center'}
          paddingHorizontal={'$3.5'}
        >
          <Text fontFamily={'16Segments-Basic'} fontSize={36} color="black" marginVertical={'$4'}>
            {height / 10} cm
          </Text>

          <TouchableOpacity activeOpacity={0.7} onPress={async () => await createPreset()}>
            <Pin strokeWidth={1.5} size={24} />
          </TouchableOpacity>
        </View>

        <View flexDirection={'row'} gap={'$2'} marginTop={'$1'} paddingHorizontal={'$3.5'}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPressIn={handleUpPress}
            onLongPress={handleUpLongPress}
            onPressOut={handleUpPressOut}
            style={{
              flex: 1,
              backgroundColor: 'white',
              paddingVertical: 10,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ChevronUp strokeWidth={1.5} size={32} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            onPressIn={handleDownPress}
            onLongPress={handleDownLongPress}
            onPressOut={handleDownPressOut}
            style={{
              flex: 1,
              backgroundColor: 'white',
              paddingVertical: 10,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ChevronDown strokeWidth={1.5} size={32} />
          </TouchableOpacity>
        </View>

        <View
          flexDirection={'row'}
          alignItems={'center'}
          gap={'$2'}
          marginTop={'$4'}
          paddingHorizontal={'$3.5'}
        >
          <GalleryHorizontalEnd strokeWidth={1.5} size={24} />
          <Text fontSize={18} fontWeight={'600'}>
            Presets
          </Text>
        </View>

        {deskPresets && deskPresets.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            marginTop={'$4'}
            paddingHorizontal={'$3.5'}
            contentContainerStyle={{ gap: '$2', paddingRight: '$3.5' }}
          >
            {deskPresets?.map((preset) =>
              Platform.OS === 'android' ? (
                <TouchableOpacity
                  key={preset.id}
                  activeOpacity={0.7}
                  onPress={() => handlePresetSelect(preset)}
                >
                  <View
                    width={'$12'}
                    height={'$10'}
                    flexDirection={'column'}
                    justifyContent={'space-between'}
                    backgroundColor={'white'}
                    borderRadius={'$4'}
                    padding={'$3'}
                  >
                    <View
                      flexDirection={'row'}
                      alignItems={'center'}
                      justifyContent={'space-between'}
                    >
                      <Play strokeWidth={1.5} size={24} />
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleAndroidMoreMenu(preset)}
                      >
                        <MoreVertical strokeWidth={1.5} size={20} />
                      </TouchableOpacity>
                    </View>
                    <Text fontSize={18} fontWeight={'600'}>
                      {preset.heightMm / 10} cm
                    </Text>
                  </View>
                </TouchableOpacity>
              ) : (
                <SwiftUIHost key={preset.id}>
                  <SwiftUIContextMenu activationMethod="longPress">
                    <SwiftUIContextMenu.Items>
                      <SwiftUIButton
                        systemImage="trash"
                        color="red"
                        onPress={async () => await deletePreset(preset.id)}
                      >
                        Delete
                      </SwiftUIButton>
                    </SwiftUIContextMenu.Items>
                    <SwiftUIContextMenu.Trigger>
                      <TouchableOpacity
                        key={preset.id}
                        activeOpacity={0.7}
                        onPress={() => handlePresetSelect(preset)}
                      >
                        <View
                          width={'$12'}
                          height={'$10'}
                          flexDirection={'column'}
                          justifyContent={'space-between'}
                          backgroundColor={'white'}
                          borderRadius={'$4'}
                          padding={'$3'}
                        >
                          <View
                            flexDirection={'row'}
                            alignItems={'center'}
                            justifyContent={'space-between'}
                          >
                            <Play strokeWidth={1.5} size={24} />
                          </View>
                          <Text fontSize={18} fontWeight={'600'}>
                            {preset.heightMm / 10} cm
                          </Text>
                        </View>
                      </TouchableOpacity>
                    </SwiftUIContextMenu.Trigger>
                  </SwiftUIContextMenu>
                </SwiftUIHost>
              )
            )}
          </ScrollView>
        ) : (
          <View
            paddingHorizontal={'$3.5'}
            flexDirection={'row'}
            alignItems={'center'}
            justifyContent={'center'}
          >
            <Text color={'$gray11'} marginTop={'$4'}>
              No presets found{' '}
            </Text>
          </View>
        )}

        <View
          flexDirection={'row'}
          alignItems={'center'}
          gap={'$2'}
          marginTop={'$4'}
          paddingHorizontal={'$3.5'}
        >
          <CircleAlert strokeWidth={1.5} size={24} color={'$default-green'} />
          <Text fontSize={18} fontWeight={'600'} color={'$default-green'}>
            Upcoming change
          </Text>
        </View>

        <View paddingHorizontal={'$3.5'}>
          <View backgroundColor="white" padding={'$3.5'} borderRadius={'$4'} marginTop={'$4'}>
            <Text fontSize={18} fontWeight={'600'}>
              Stand up
            </Text>
            <Text fontSize={14} marginTop={'$1.5'}>
              Your desk will be raised to <Text fontWeight="bold">90 cm</Text> in{' '}
              <Text fontWeight="bold">23 minutes</Text>.
            </Text>

            <View marginTop={'$6'} flexDirection={'row'} justifyContent={'space-between'}>
              <TouchableOpacity activeOpacity={0.7}>
                <Text fontSize={16} fontWeight={'bold'}>
                  Skip
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.7}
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
      </ScrollView>
    </View>
  )
}

import Navbar from '@/components/common/navbar'
import { View } from 'tamagui'
import SettingsTile from '../../../components/common/settings-tile'
import { LogOut, MessageCircleQuestion, UserCircle } from '@tamagui/lucide-icons'
import { useAuth } from '@/lib/providers/auth-provider'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Alert } from 'react-native'

export default function Settings() {
  const insets = useSafeAreaInsets()
  const { signOut } = useAuth()

  const handleLogout = async () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => await signOut() },
    ])
  }

  return (
    <View flex={1} paddingTop={insets.top} paddingBottom={'$4'}>
      <Navbar title="Settings" />

      <View
        marginTop={'$4'}
        paddingHorizontal={'$4'}
        gap={'$2.5'}
        flex={1}
        flexDirection="column"
        justifyContent="space-between"
      >
        <SettingsTile
          title="Account"
          icon={<UserCircle />}
          onPress={() => router.push('/account')}
        />

        <View gap={'$2.5'}>
          <SettingsTile title="Support" icon={<MessageCircleQuestion />} onPress={() => {}} />
          <SettingsTile
            title="Log out"
            icon={<LogOut />}
            variant="destructive"
            onPress={handleLogout}
          />
        </View>
      </View>
    </View>
  )
}

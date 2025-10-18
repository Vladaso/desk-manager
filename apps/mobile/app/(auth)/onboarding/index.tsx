import { View, Text, YStack, ScrollView } from 'tamagui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Building2, Mail, Globe, LogOut } from '@tamagui/lucide-icons'
import { TouchableOpacity, Alert } from 'react-native'
import { useAuth } from '@/lib/providers/auth-provider'

export default function OnboardingPage() {
  const insets = useSafeAreaInsets()
  const { signOut, user } = useAuth()

  const handleLogout = async () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => await signOut() },
    ])
  }

  return (
    <View flex={1} paddingTop={insets.top} backgroundColor="$gray2">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: '$4',
          paddingTop: '$3',
          paddingBottom: insets.bottom + 20,
        }}
      >
        <YStack gap="$4">
          {/* Header */}
          <View alignItems="center" marginTop="$4">
            <View
              width={80}
              height={80}
              borderRadius="$12"
              backgroundColor="$default-green"
              alignItems="center"
              justifyContent="center"
              marginBottom="$4"
            >
              <Building2 size={40} color="white" strokeWidth={1.5} />
            </View>
            <Text fontSize={28} fontWeight="700" color="black" textAlign="center">
              Join your organization
            </Text>
            <Text
              fontSize={16}
              color="$gray11"
              marginTop="$2"
              textAlign="center"
              paddingHorizontal="$4"
            >
              You're almost ready to start managing your desk
            </Text>
          </View>

          {/* Info Card */}
          <View
            backgroundColor="white"
            borderRadius="$5"
            padding="$4"
            marginTop="$4"
            shadowColor="gray"
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.1}
            shadowRadius={8}
            elevationAndroid={3}
          >
            <Text fontSize={20} fontWeight="600" color="black" marginBottom="$3">
              Organization Required
            </Text>
            <Text fontSize={15} color="$gray11" lineHeight={22}>
              To use Desky, you need to be part of an organization. Organizations are workspaces
              where your team manages desks together.
            </Text>
          </View>

          {/* Steps Card */}
          <View
            backgroundColor="white"
            borderRadius="$5"
            padding="$4"
            shadowColor="gray"
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.1}
            shadowRadius={8}
            elevationAndroid={3}
          >
            <Text fontSize={18} fontWeight="600" color="black" marginBottom="$4">
              How to get started:
            </Text>

            <YStack gap="$4">
              {/* Step 1 */}
              <View flexDirection="row" gap="$3">
                <View
                  width={40}
                  height={40}
                  borderRadius="$10"
                  backgroundColor="$gray3"
                  alignItems="center"
                  justifyContent="center"
                  flexShrink={0}
                >
                  <Mail size={20} color="$default-green" strokeWidth={1.5} />
                </View>
                <View flex={1} justifyContent="center">
                  <Text fontSize={15} fontWeight="600" color="black" marginBottom="$1">
                    Wait to be added
                  </Text>
                  <Text fontSize={14} color="$gray11" lineHeight={20}>
                    Ask your admin to add you to your organization using your email
                  </Text>
                </View>
              </View>

              {/* Step 2 */}
              <View flexDirection="row" gap="$3">
                <View
                  width={40}
                  height={40}
                  borderRadius="$10"
                  backgroundColor="$gray3"
                  alignItems="center"
                  justifyContent="center"
                  flexShrink={0}
                >
                  <Globe size={20} color="$default-green" strokeWidth={1.5} />
                </View>
                <View flex={1} justifyContent="center">
                  <Text fontSize={15} fontWeight="600" color="black" marginBottom="$1">
                    Use the web app
                  </Text>
                  <Text fontSize={14} color="$gray11" lineHeight={20}>
                    Create a new organization through our web platform
                  </Text>
                </View>
              </View>
            </YStack>
          </View>

          {/* Info Notice */}
          <View
            backgroundColor="$gray3"
            borderRadius="$4"
            padding="$3.5"
            borderLeftWidth={4}
            borderLeftColor="$default-green"
          >
            <Text fontSize={13} color="$gray11" lineHeight={19}>
              <Text fontWeight="600" color="black">
                Note:{' '}
              </Text>
              Organizations can only be created through the web app. Mobile users can join existing
              organizations when added by an admin.
            </Text>
          </View>

          {/* User Info */}
          {user?.email && (
            <View
              backgroundColor="white"
              borderRadius="$4"
              padding="$3.5"
              flexDirection="row"
              alignItems="center"
              justifyContent="space-between"
            >
              <View>
                <Text fontSize={12} color="$gray10" marginBottom="$1">
                  Signed in as
                </Text>
                <Text fontSize={14} fontWeight="500" color="black">
                  {user.email}
                </Text>
              </View>
              <TouchableOpacity activeOpacity={0.7} onPress={handleLogout}>
                <View flexDirection="row" alignItems="center" gap="$2">
                  <Text fontSize={14} fontWeight="600" color="$red10">
                    Log out
                  </Text>
                  <LogOut size={16} color="$red10" strokeWidth={1.5} />
                </View>
              </TouchableOpacity>
            </View>
          )}
        </YStack>
      </ScrollView>
    </View>
  )
}

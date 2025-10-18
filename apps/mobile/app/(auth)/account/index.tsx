import { View, Text, ScrollView, YStack, XStack, Separator } from 'tamagui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Navbar from '@/components/common/navbar'
import { useAuth } from '@/lib/providers/auth-provider'
import {
  Mail,
  Shield,
  Calendar,
  Building2,
  Hash,
  CheckCircle,
  XCircle,
} from '@tamagui/lucide-icons'

export default function AccountPage() {
  const insets = useSafeAreaInsets()
  const { user } = useAuth()

  const formatDate = (date: Date | undefined) => {
    if (!date) return 'N/A'
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  return (
    <View flex={1} paddingTop={insets.top} paddingBottom={'$4'} backgroundColor="$gray2">
      <Navbar title="Account" showBackButton />

      <ScrollView>
        <YStack padding="$4" gap="$5">
          {/* Profile Header */}
          <YStack backgroundColor="white" borderRadius="$4" padding="$4.5">
            <YStack gap="$2">
              <Text fontSize="$5" fontWeight="bold" color="$gray12">
                {user?.name || 'Unknown User'}
              </Text>
              <Text fontSize="$3.5" color="$gray10">
                {user?.email || 'No email'}
              </Text>
            </YStack>
          </YStack>

          {/* Account Information */}
          <YStack gap="$3">
            <Text fontSize="$4.5" fontWeight="bold" color="$gray12" paddingHorizontal="$1">
              Account Information
            </Text>
            <YStack backgroundColor="white" borderRadius="$4" padding="$4" gap="$3.5">
              <AccountInfoTile
                icon={<Mail size={20} color="$gray11" />}
                label="Email"
                value={user?.email || 'N/A'}
              />

              <Separator />

              <AccountInfoTile
                icon={
                  user?.emailVerified ? (
                    <CheckCircle size={20} color="$green10" />
                  ) : (
                    <XCircle size={20} color="$red10" />
                  )
                }
                label="Email Verified"
                value={user?.emailVerified ? 'Verified' : 'Not Verified'}
                valueColor={user?.emailVerified ? '$green10' : '$red10'}
              />

              <Separator />

              <AccountInfoTile
                icon={<Hash size={20} color="$gray11" />}
                label="User ID"
                value={user?.id || 'N/A'}
                mono
              />

              {user?.role && (
                <>
                  <Separator />
                  <AccountInfoTile
                    icon={<Shield size={20} color="$gray11" />}
                    label="Role"
                    value={user.role}
                  />
                </>
              )}
            </YStack>
          </YStack>

          {/* Organization Information */}
          {user?.organization && (
            <YStack gap="$3">
              <Text fontSize="$4.5" fontWeight="bold" color="$gray12" paddingHorizontal="$1">
                Organization
              </Text>
              <YStack backgroundColor="white" borderRadius="$4" padding="$4" gap="$3.5">
                <AccountInfoTile
                  icon={<Building2 size={20} color="$gray11" />}
                  label="Name"
                  value={user.organization.name}
                />

                <Separator />

                <AccountInfoTile
                  icon={<Hash size={20} color="$gray11" />}
                  label="Slug"
                  value={user.organization.slug}
                  mono
                />

                <Separator />

                <AccountInfoTile
                  icon={<Hash size={20} color="$gray11" />}
                  label="Organization ID"
                  value={user.organization.id}
                  mono
                />

                <Separator />

                <AccountInfoTile
                  icon={<Calendar size={20} color="$gray11" />}
                  label="Created"
                  value={formatDate(user.organization.createdAt)}
                />
              </YStack>
            </YStack>
          )}

          {/* Account Dates */}
          <YStack gap="$3">
            <Text fontSize="$4.5" fontWeight="bold" color="$gray12" paddingHorizontal="$1">
              Account Activity
            </Text>
            <YStack backgroundColor="white" borderRadius="$4" padding="$4" gap="$3.5">
              <AccountInfoTile
                icon={<Calendar size={20} color="$gray11" />}
                label="Created"
                value={formatDate(user?.createdAt)}
              />

              <Separator />

              <AccountInfoTile
                icon={<Calendar size={20} color="$gray11" />}
                label="Last Updated"
                value={formatDate(user?.updatedAt)}
              />
            </YStack>
          </YStack>
        </YStack>
      </ScrollView>
    </View>
  )
}

interface AccountInfoTileProps {
  icon: React.ReactNode
  label: string
  value: string
  valueColor?: string
  mono?: boolean
}

function AccountInfoTile({ icon, label, value, valueColor, mono }: AccountInfoTileProps) {
  return (
    <XStack alignItems="center" gap="$3">
      <View minWidth={20}>{icon}</View>
      <YStack flex={1} gap="$1.5">
        <Text
          fontSize="$2.5"
          color="$gray9"
          fontWeight="600"
          textTransform="uppercase"
          letterSpacing={0.5}
        >
          {label}
        </Text>
        <Text
          fontSize="$3"
          color={valueColor || '$gray12'}
          fontFamily={mono ? 'monospace' : undefined}
          numberOfLines={1}
        >
          {value}
        </Text>
      </YStack>
    </XStack>
  )
}

import { View, Text } from 'tamagui'
import { useAuth } from '../../../lib/providers/auth-provider'
import { format } from 'date-fns'

export default function Index() {
  const { user } = useAuth()

  return (
    <View flex={1} justifyContent="center" alignItems="center">
      <Text>Id: {user?.id}</Text>
      <Text>Name: {user?.name}</Text>
      <Text>Email: {user?.email}</Text>
      <Text>Role: {user?.role}</Text>
      <Text>Organization: {user?.organization?.name}</Text>
      <Text>Created At: {format(new Date(user?.createdAt ?? ''), 'dd/MM/yyyy')}</Text>
    </View>
  )
}

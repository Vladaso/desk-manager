import { View, Text, Button } from 'tamagui'
import { authClient } from '../../../lib/auth/client'

export default function Settings() {
  return (
    <View flex={1} justifyContent="center" alignItems="center">
      <Text>Settings</Text>

      <Button
        backgroundColor="$blue10"
        color="white"
        marginTop={16}
        onPress={async () => await authClient.signOut()}
      >
        Sign Out
      </Button>
    </View>
  )
}

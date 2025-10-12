import { View, Text, Form, YStack, Input, Button } from 'tamagui'
import { useForm, Controller } from 'react-hook-form'
import type { z } from 'zod'
import { signupValidationSchema } from '@desk-manager/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { authClient } from '../../lib/auth/client'
import { router } from 'expo-router'
import { useAuth } from '../../lib/providers/auth-provider'
import { useEffect } from 'react'

export default function Signup() {
  const { user } = useAuth()

  const form = useForm<z.infer<typeof signupValidationSchema>>({
    resolver: zodResolver(signupValidationSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  })

  const onSubmit = async (data: z.infer<typeof signupValidationSchema>) => {
    await authClient.signUp.email({
      name: data.name,
      email: data.email,
      password: data.password,
    })
  }

  useEffect(() => {
    if (user) {
      router.replace('/')
    }
  }, [user])

  return (
    <View flex={1} justifyContent="center" alignItems="center" paddingHorizontal={'$4'}>
      <Form width="100%" onSubmit={form.handleSubmit(onSubmit)}>
        <YStack gap={6}>
          <Text fontSize={14} color="$colorFocus">
            Name
          </Text>
          <Controller
            control={form.control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                placeholder="Name"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                size="$4"
                backgroundColor="$backgroundHover"
                autoCorrect={false}
                autoCapitalize="none"
              />
            )}
          />
          <Text color="$red10" fontSize={12} marginTop={4} marginBottom={12}>
            {form.formState.errors.name?.message}
          </Text>
        </YStack>

        <YStack gap={6}>
          <Text fontSize={14} color="$colorFocus">
            Email
          </Text>
          <Controller
            control={form.control}
            name="email"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                placeholder="email@example.com"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                size="$4"
                backgroundColor="$backgroundHover"
                autoCorrect={false}
                autoCapitalize="none"
              />
            )}
          />
          <Text color="$red10" fontSize={12} marginTop={4} marginBottom={12}>
            {form.formState.errors.email?.message}
          </Text>
        </YStack>

        <YStack gap={6}>
          <Text fontSize={14} color="$colorFocus">
            Password
          </Text>
          <Controller
            control={form.control}
            name="password"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                placeholder="Password"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                size="$4"
                backgroundColor="$backgroundHover"
                autoCorrect={false}
                autoCapitalize="none"
                secureTextEntry
              />
            )}
          />
          <Text color="$red10" fontSize={12} marginTop={4} marginBottom={12}>
            {form.formState.errors.password?.message}
          </Text>
        </YStack>

        <Form.Trigger asChild>
          <Button backgroundColor="$blue10" color="white">
            Signup
          </Button>
        </Form.Trigger>
      </Form>

      <Button marginTop={12} onPress={() => router.back()}>
        Login
      </Button>
    </View>
  )
}

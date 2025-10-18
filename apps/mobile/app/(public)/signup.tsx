import { View, Text, Form, YStack, Input, Button } from 'tamagui'
import { useForm, Controller } from 'react-hook-form'
import type { z } from 'zod'
import { signupValidationSchema } from '@desk-manager/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { authClient } from '@/lib/auth/client'
import { router } from 'expo-router'
import { useAuth } from '@/lib/providers/auth-provider'
import { useEffect, useState } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ActivityIndicator, TouchableOpacity } from 'react-native'
import { ChevronLeft } from '@tamagui/lucide-icons'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

export default function Signup() {
  const { user } = useAuth()
  const insets = useSafeAreaInsets()

  const [isLoading, setIsLoading] = useState(false)

  const form = useForm<z.infer<typeof signupValidationSchema>>({
    resolver: zodResolver(signupValidationSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  })

  const onSubmit = async (data: z.infer<typeof signupValidationSchema>) => {
    setIsLoading(true)
    try {
      await authClient.signUp.email({
        name: data.name,
        email: data.email,
        password: data.password,
      })
    } catch (error) {
      console.error(error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (user) {
      router.replace('/')
    }
  }, [user])

  return (
    <KeyboardAwareScrollView
      style={{ flex: 1, backgroundColor: '#f9fafb' }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top + 20,
        paddingBottom: insets.bottom + 20,
      }}
      showsVerticalScrollIndicator={false}
      bottomOffset={20}
    >
      <View flex={1} flexDirection="column" justifyContent="space-between" paddingHorizontal={'$4'}>
        <View>
          {/* Back Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => router.back()}
            style={{ marginBottom: 20 }}
          >
            <View flexDirection="row" alignItems="center" gap={'$2'}>
              <ChevronLeft size={24} color="$gray11" />
              <Text fontSize={16} color="$gray11">
                Back
              </Text>
            </View>
          </TouchableOpacity>

          {/* Header */}
          <View alignItems="center" marginBottom={'$5'}>
            <Text fontSize={40} fontWeight="700" color="black" letterSpacing={-1}>
              Desky
            </Text>
            <Text fontSize={16} color="$gray11" marginTop={'$2'} textAlign="center">
              Join thousands of teams managing their workspace
            </Text>
          </View>
        </View>

        <View>
          {/* Signup Card */}
          <View
            backgroundColor="white"
            borderRadius={'$5'}
            padding={'$4'}
            shadowColor={'gray'}
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.1}
            shadowRadius={8}
            elevationAndroid={3}
          >
            <Text fontSize={24} fontWeight="600" marginBottom={'$4'} color="black">
              Create account
            </Text>

            <Form width="100%" onSubmit={form.handleSubmit(onSubmit)}>
              <YStack gap={'$3'}>
                <YStack gap={'$2'}>
                  <Text fontSize={14} fontWeight="500" color="$gray11">
                    Full Name
                  </Text>
                  <Controller
                    control={form.control}
                    name="name"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <Input
                        placeholder="John Doe"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        size="$4"
                        backgroundColor="$gray2"
                        borderWidth={1}
                        borderColor={form.formState.errors.name ? '$red8' : '$gray5'}
                        focusStyle={{
                          borderColor: '$default-green',
                          backgroundColor: 'white',
                        }}
                        autoCorrect={false}
                        autoCapitalize="words"
                      />
                    )}
                  />
                  {form.formState.errors.name && (
                    <Text color="$red10" fontSize={12}>
                      {form.formState.errors.name?.message}
                    </Text>
                  )}
                </YStack>

                <YStack gap={'$2'}>
                  <Text fontSize={14} fontWeight="500" color="$gray11">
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
                        backgroundColor="$gray2"
                        borderWidth={1}
                        borderColor={form.formState.errors.email ? '$red8' : '$gray5'}
                        focusStyle={{
                          borderColor: '$default-green',
                          backgroundColor: 'white',
                        }}
                        autoCorrect={false}
                        autoCapitalize="none"
                        keyboardType="email-address"
                      />
                    )}
                  />
                  {form.formState.errors.email && (
                    <Text color="$red10" fontSize={12}>
                      {form.formState.errors.email?.message}
                    </Text>
                  )}
                </YStack>

                <YStack gap={'$2'}>
                  <Text fontSize={14} fontWeight="500" color="$gray11">
                    Password
                  </Text>
                  <Controller
                    control={form.control}
                    name="password"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <Input
                        placeholder="Create a strong password"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        size="$4"
                        backgroundColor="$gray2"
                        borderWidth={1}
                        borderColor={form.formState.errors.password ? '$red8' : '$gray5'}
                        focusStyle={{
                          borderColor: '$default-green',
                          backgroundColor: 'white',
                        }}
                        autoCorrect={false}
                        autoCapitalize="none"
                        secureTextEntry
                      />
                    )}
                  />
                  {form.formState.errors.password && (
                    <Text color="$red10" fontSize={12}>
                      {form.formState.errors.password?.message}
                    </Text>
                  )}
                </YStack>

                <Form.Trigger asChild>
                  <Button
                    backgroundColor="$default-green"
                    color="white"
                    size="$5"
                    marginTop={'$3'}
                    fontWeight="600"
                    borderRadius={'$3'}
                    pressStyle={{
                      backgroundColor: '#008a3a',
                      opacity: 0.9,
                    }}
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <ActivityIndicator size="small" color="white" />
                    ) : (
                      'Create Account'
                    )}
                  </Button>
                </Form.Trigger>
              </YStack>
            </Form>
          </View>

          {/* Login Link */}
          <View
            flexDirection="row"
            justifyContent="center"
            alignItems="center"
            marginTop={'$5'}
            gap={'$2'}
          >
            <Text fontSize={15} color="$gray11">
              Already have an account?
            </Text>
            <TouchableOpacity activeOpacity={0.7} onPress={() => router.back()}>
              <Text fontSize={15} fontWeight="600" color="$default-green">
                Sign In
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </KeyboardAwareScrollView>
  )
}

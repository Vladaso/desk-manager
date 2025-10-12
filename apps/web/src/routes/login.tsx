import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { loginValidationSchema } from '@desk-manager/shared'
import { authClient } from '@/lib/auth/client'

export const Route = createFileRoute('/login')({
  component: Login,
})

function Login() {
  const navigate = useNavigate()
  const form = useForm<z.infer<typeof loginValidationSchema>>({
    resolver: zodResolver(loginValidationSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  })

  const onSubmit = async (data: z.infer<typeof loginValidationSchema>) => {
    await authClient.signIn.email(
      {
        email: data.email,
        password: data.password,
      },
      {
        onSuccess: () => {
          navigate({ to: '/', replace: true })
        },
        onError: () => {
          form.reset()
          form.setError('email', { message: 'Invalid email or password' })
          form.setError('password', { message: 'Invalid email or password' })
        },
      }
    )
  }

  return (
    <div className="reset-tw">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          form.handleSubmit(onSubmit)()
        }}
      >
        <div>
          <input type="text" placeholder="Email" {...form.register('email')} />
          <span>{form.formState.errors.email?.message}</span>
        </div>
        <div>
          <input type="password" placeholder="Password" {...form.register('password')} />
          <span>{form.formState.errors.password?.message}</span>
        </div>
        <button type="submit">Login</button>
      </form>
    </div>
  )
}

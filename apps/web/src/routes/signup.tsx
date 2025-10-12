import { authClient } from '@/lib/auth/client'
import { signupValidationSchema } from '@desk-manager/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'

export const Route = createFileRoute('/signup')({
  component: Signup,
})

function Signup() {
  const navigate = useNavigate()
  const form = useForm<z.infer<typeof signupValidationSchema>>({
    resolver: zodResolver(signupValidationSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  })

  const onSubmit = async (data: z.infer<typeof signupValidationSchema>) => {
    await authClient.signUp.email(
      {
        name: '',
        email: data.email,
        password: data.password,
      },
      {
        onSuccess: () => {
          navigate({ to: '/', replace: true })
        },
        onError: () => {
          console.log('error')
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
          <input type="text" placeholder="Name" {...form.register('name')} />
          <span>{form.formState.errors.name?.message}</span>
        </div>
        <div>
          <input type="text" placeholder="Email" {...form.register('email')} />
          <span>{form.formState.errors.email?.message}</span>
        </div>
        <div>
          <input type="password" placeholder="Password" {...form.register('password')} />
          <span>{form.formState.errors.password?.message}</span>
        </div>
        <button type="submit">Signup</button>
      </form>
    </div>
  )
}

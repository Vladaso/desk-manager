import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { createOrganizationSchema } from '@desk-manager/shared'
import { authClient } from '@/lib/auth/client'
import { client } from '@/lib/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Separator } from '@/components/ui/separator'
import { Sparkles } from 'lucide-react'
import { toast } from 'sonner'

export const Route = createFileRoute('/onboarding')({
  component: OnboardingPage,
})

function OnboardingPage() {
  const navigate = useNavigate()
  const form = useForm<z.infer<typeof createOrganizationSchema>>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: {
      name: '',
    },
  })

  const onSubmit = async (data: z.infer<typeof createOrganizationSchema>) => {
    try {
      const response = await client.api.organizations.$post({
        json: data,
      })

      if (response.ok) {
        await response.json()

        toast.success('Organization created successfully!')
        // Refresh the page to update session with new organization data
        window.location.href = '/'
      } else {
        const error = await response.json()
        toast.error(
          (error && 'message' in error && typeof error.message === 'string'
            ? error.message
            : null) || 'Failed to create organization'
        )
      }
    } catch (error) {
      console.error('Failed to create organization:', error)
      toast.error('Failed to create organization. Please try again.')
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-neutral-50 to-neutral-100 dark:from-neutral-950 dark:to-neutral-900 p-4">
      <div className="w-full max-w-6xl">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold tracking-tight mb-2">Welcome to Desky</h1>
          <p className="text-muted-foreground text-lg">
            To get started, you need to be part of an organization
          </p>
        </div>

        {/* Two Column Layout */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Left Column - Join Existing Organization */}
          <Card className="shadow-none">
            <CardHeader className="space-y-3">
              <CardTitle className="text-2xl">Join Your Office</CardTitle>
              <CardDescription className="text-base">
                Are you a team member? Get added by your admin.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div className="rounded-lg bg-muted p-4">
                  <h3 className="font-semibold mb-2 flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm">
                      1
                    </span>
                    Contact Your Admin
                  </h3>
                  <p className="text-sm text-muted-foreground ml-8">
                    Reach out to your office manager or IT administrator and provide them with your
                    email address.
                  </p>
                </div>

                <div className="rounded-lg bg-muted p-4">
                  <h3 className="font-semibold mb-2 flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm">
                      2
                    </span>
                    Wait to be added
                  </h3>
                  <p className="text-sm text-muted-foreground ml-8">
                    Your admin will add you to the organization and you'll be able to start using
                    the desk management system.
                  </p>
                </div>

                <div className="rounded-lg bg-muted p-4">
                  <h3 className="font-semibold mb-2 flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm">
                      3
                    </span>
                    Get Started
                  </h3>
                  <p className="text-sm text-muted-foreground ml-8">
                    Once added, you'll automatically gain access to your organization and can start
                    managing desks.
                  </p>
                </div>
              </div>

              <div className="pt-4">
                <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4">
                  <p className="text-sm text-blue-900 dark:text-blue-100">
                    <strong className="font-semibold">Note:</strong> Once your admin adds you to the
                    organization, simply refresh this page or log out and back in to see your
                    organization.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Right Column - Create New Organization */}
          <Card className="shadow-none">
            <CardHeader className="space-y-3">
              <CardTitle className="text-2xl">Create Organization</CardTitle>
              <CardDescription className="text-base">
                Are you the office manager? Set up your workspace.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/30 p-4 mb-4">
                <div className="flex items-start gap-2">
                  <Sparkles className="h-5 w-5 text-purple-600 dark:text-purple-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <h3 className="font-semibold text-purple-900 dark:text-purple-100 mb-1">
                      When to create an organization
                    </h3>
                    <p className="text-sm text-purple-800 dark:text-purple-200">
                      Only create a new organization if you're the office manager or IT
                      administrator setting up desk management for your company for the first time.
                      If your organization already exists, ask your admin to add you instead.
                    </p>
                  </div>
                </div>
              </div>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Organization Name</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="e.g., Acme Corporation"
                            data-testid="organization-name"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                        <p className="text-sm text-muted-foreground">
                          This is typically your company or office name.
                        </p>
                      </FormItem>
                    )}
                  />

                  <Button
                    type="submit"
                    className="w-full cursor-pointer"
                    size="lg"
                    disabled={form.formState.isSubmitting}
                    data-testid="create-organization"
                  >
                    {form.formState.isSubmitting ? 'Creating...' : 'Create Organization'}
                  </Button>
                </form>
              </Form>

              <Separator className="my-4" />

              <div className="space-y-2">
                <h4 className="font-semibold text-sm">What happens next?</h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <span className="text-primary mt-0.5">•</span>
                    <span>
                      You'll become the organization owner with full administrative privileges
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary mt-0.5">•</span>
                    <span>You can add team members to your organization</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary mt-0.5">•</span>
                    <span>Configure desk hardware and start managing your office space</span>
                  </li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center">
          <Button
            className="hover:underline cursor-pointer"
            variant="ghost"
            onClick={async () => {
              await authClient.signOut()
              navigate({ to: '/login', replace: true })
            }}
          >
            Use a different account
          </Button>
        </div>
      </div>
    </div>
  )
}

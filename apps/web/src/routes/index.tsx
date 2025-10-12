import { authClient } from '@/lib/auth/client'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { format } from 'date-fns'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import {
  addMemberToOrganizationSchema,
  createOrganizationSchema,
  Roles,
} from '@desk-manager/shared'
import { client } from '@/lib/api/client'

export const Route = createFileRoute('/')({
  component: Index,
})

function Index() {
  const { data: session } = authClient.useSession()
  const navigate = useNavigate()

  const createOrganizationForm = useForm<z.infer<typeof createOrganizationSchema>>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: {
      name: '',
    },
  })

  const addMemberForm = useForm<z.infer<typeof addMemberToOrganizationSchema>>({
    resolver: zodResolver(addMemberToOrganizationSchema),
    defaultValues: {
      email: '',
      role: 'employee',
    },
  })

  const handleLogout = async () => {
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          navigate({ to: '/login', replace: true })
        },
      },
    })
  }

  const handleCreateOrganization = async (data: z.infer<typeof createOrganizationSchema>) => {
    const response = await client.api.organizations.$post({
      json: {
        name: data.name,
      },
    })

    if (response.ok) {
      alert('Organization created successfully')
    } else {
      alert('Failed to create organization')
    }
  }

  const handleAddMember = async (data: z.infer<typeof addMemberToOrganizationSchema>) => {
    const response = await client.api.organizations.members.$post({
      json: {
        email: data.email,
        role: data.role,
      },
    })

    if (response.ok) {
      alert('Member added successfully')
    } else {
      alert('Failed to add member')
    }
  }

  return (
    <div className="reset-tw">
      <p>
        <strong>Id: </strong>
        {session?.user.id}
      </p>
      <p>
        <strong>Name: </strong>
        {session?.user.name}
      </p>
      <p>
        <strong>Email: </strong>
        {session?.user.email}
      </p>
      <p>
        <strong>Organization: </strong>
        {session?.user.organization?.name}
      </p>
      <p>
        <strong>Role: </strong>
        {session?.user.role}
      </p>
      <p>
        <strong>Created At: </strong>
        {session?.user.createdAt ? format(new Date(session?.user.createdAt), 'dd/MM/yyyy') : 'N/A'}
      </p>
      <button type="button" onClick={handleLogout}>
        Sign Out
      </button>

      <div>
        <h2>Create Organization</h2>
        <form onSubmit={createOrganizationForm.handleSubmit(handleCreateOrganization)}>
          <input
            type="text"
            placeholder="Organization name"
            {...createOrganizationForm.register('name')}
          />
          <button type="submit">Create Organization</button>
        </form>
      </div>

      <div>
        <h2>Add Members</h2>
        <form onSubmit={addMemberForm.handleSubmit(handleAddMember)}>
          <input type="text" placeholder="New member email" {...addMemberForm.register('email')} />
          <select {...addMemberForm.register('role')}>
            {Roles.typedList.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
          <button type="submit">Add Member</button>
        </form>
      </div>
    </div>
  )
}

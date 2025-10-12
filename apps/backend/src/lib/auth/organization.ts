import { db } from '@/db/db'
import { member } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { organization } from '@/db/schema'

export const getActiveOrganization = async (userId: string) => {
  const userMember = await db.query.member.findFirst({
    where: eq(member.userId, userId),
  })

  if (!userMember) {
    return null
  }

  const userOrganization = await db.query.organization.findFirst({
    where: eq(organization.id, userMember.organizationId),
  })

  return userOrganization
}

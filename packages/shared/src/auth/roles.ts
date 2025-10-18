import { createAccessControl } from 'better-auth/plugins/access'

const statement = {
  desks: ['create', 'read', 'update', 'delete'],
  users: ['create', 'read', 'update', 'delete'],
  organizations: ['create', 'read', 'update', 'delete'],
}

const ac = createAccessControl(statement)

const roles = {
  admin: ac.newRole({
    desks: ['create', 'read', 'update', 'delete'],
    users: ['create', 'read', 'update', 'delete'],
    organizations: ['create', 'read', 'update', 'delete'],
  }),
  employee: ac.newRole({
    desks: ['read', 'update'],
    organizations: ['read'],
  }),
  cleaner: ac.newRole({
    desks: ['read', 'update'],
    organizations: ['read'],
  }),
}

const typedList = Object.keys(roles) as [keyof typeof roles, ...(keyof typeof roles)[]]
export type Role = (typeof typedList)[number]
const ROLE_HIERARCHY: Record<Role, number> = {
  admin: 3,
  employee: 2,
  cleaner: 1,
}

export const Roles = {
  ac,
  roles,
  typedList,
  hierarchy: ROLE_HIERARCHY,
  admin: 'admin',
  employee: 'employee',
  cleaner: 'cleaner',
}

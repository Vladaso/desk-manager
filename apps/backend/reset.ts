import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from './src/db/schema'
import { sql } from 'drizzle-orm'
import dotenv from 'dotenv'

dotenv.config({ path: './.env' })

const db = drizzle(process.env.DATABASE_URL as string, {
  schema,
})

export const reset = async () => {
  console.log('Resetting database...')

  await db.execute(sql`DROP SCHEMA auth CASCADE`)
  await db.execute(sql`DROP SCHEMA public CASCADE`)
  await db.execute(sql`CREATE SCHEMA public`)

  console.log('Database reset complete')

  process.exit(0)
}

reset().catch((error) => {
  console.error('Error resetting database:', error)
  process.exit(1)
})

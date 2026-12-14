import { resolve } from 'node:path'
import { defineConfig } from 'prisma/config'

// The CLI (migrate, generate) reads the database address here. The server builds its own address from the same data folder.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.BRIDGE_DATABASE_URL ?? `file:${resolve(process.env.BRIDGE_DATA_DIR ?? 'data', 'bridge.db')}` },
})

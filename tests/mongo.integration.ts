import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { config } from 'dotenv'
import { connect, mongoRepository } from '../server/infrastructure/database.js'
import { lifecycle } from './helpers.js'

config({ quiet: true })
test('live MongoDB through HTTP: create, reload, edit, rotate password, race and delete a unique test note', async () => {
  const { client, db } = await connect()
  try {
    await lifecycle(mongoRepository(db), 'integration-' + randomUUID())
  } finally {
    await client.close()
  }
})

import { MongoClient, MongoServerError } from 'mongodb'
import type { Db } from 'mongodb'
import type { NoteRepository } from '../domain/NoteRepository.js'
import type { Write } from '../../shared/note.js'

export async function connect() {
  const uri = process.env.MONGO_URI
  if (!uri) throw new Error('MONGO_URI is required')
  const client = new MongoClient(uri, {
    maxPoolSize: 15, serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000,
    socketTimeoutMS: 20000, retryWrites: true, appName: 'NoteLock',
  })
  try {
    await client.connect()
    const db = client.db(process.env.MONGO_DB || 'notelock')
    await db.command({ ping: 1 })
    return { client, db }
  } catch (error) {
    await client.close()
    throw error
  }
}

export function mongoRepository(db: Db): NoteRepository {
  const notes = db.collection<Write & { _id: string }>('notes')
  return {
    async ping() {
      await db.command({ ping: 1 })
    },
    async read(id) {
      return notes.findOne({ _id: id }, {
        projection: { _id: 0, version: 1, revision: 1, ciphertext: 1, salt: 1, iv: 1 },
      })
    },
    async create(id, note) {
      try {
        await notes.insertOne({ _id: id, ...note })
        return true
      } catch (error) {
        if (error instanceof MongoServerError && error.code === 11000) return false
        throw error
      }
    },
    async replace(id, expected, note) {
      const result = await notes.replaceOne({ _id: id, ...expected }, note)
      return result.matchedCount === 1
    },
    async remove(id, expected) {
      const result = await notes.deleteOne({ _id: id, ...expected })
      return result.deletedCount === 1
    },
  }
}

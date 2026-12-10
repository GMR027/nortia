import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { PlaceDraft } from '../types'

type PlacesDB = DBSchema & {
  'place-drafts': {
    key: string
    value: PlaceDraft
    indexes: { 'by-user': string }
  }
}

let databasePromise: Promise<IDBPDatabase<PlacesDB>> | null = null

function getDatabase() {
  if (!databasePromise) {
    databasePromise = openDB<PlacesDB>('nortia-places', 1, {
      upgrade(database) {
        const store = database.createObjectStore('place-drafts', {
          keyPath: 'id',
        })
        store.createIndex('by-user', 'userId')
      },
    })
  }

  return databasePromise
}

export async function getPlaceDrafts(userId: string): Promise<PlaceDraft[]> {
  const database = await getDatabase()
  return database.getAllFromIndex('place-drafts', 'by-user', userId)
}

export async function getPlaceDraft(id: string): Promise<PlaceDraft | null> {
  const database = await getDatabase()
  return (await database.get('place-drafts', id)) ?? null
}

export async function putPlaceDraft(draft: PlaceDraft): Promise<void> {
  const database = await getDatabase()
  await database.put('place-drafts', draft)
}

export async function deletePlaceDraft(id: string): Promise<void> {
  const database = await getDatabase()
  await database.delete('place-drafts', id)
}

export async function deletePlaceDrafts(userId: string): Promise<void> {
  const database = await getDatabase()
  const drafts = await database.getAllFromIndex('place-drafts', 'by-user', userId)

  await Promise.all(drafts.map((draft) => database.delete('place-drafts', draft.id)))
}

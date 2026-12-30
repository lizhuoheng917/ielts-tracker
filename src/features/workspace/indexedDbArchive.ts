const ARCHIVE_DB_NAME = 'lexi-tracker-archive'
const ARCHIVE_DB_VERSION = 1
const ARCHIVE_STORE_NAME = 'snapshots'

export interface ArchiveEntry<T = unknown> {
  key: string
  value: T
  savedAt: string
}

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null && typeof indexedDB.open === 'function'
}

function openArchiveDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(ARCHIVE_DB_NAME, ARCHIVE_DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(ARCHIVE_STORE_NAME)) {
        db.createObjectStore(ARCHIVE_STORE_NAME, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'))
  })
}

async function runArchiveTransaction<T>(
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  if (!isIndexedDbAvailable()) return null
  let db: IDBDatabase | null = null
  try {
    db = await openArchiveDb()
    return await new Promise<T>((resolve, reject) => {
      const tx = db!.transaction(ARCHIVE_STORE_NAME, mode)
      const store = tx.objectStore(ARCHIVE_STORE_NAME)
      const request = executor(store)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
    })
  } catch {
    return null
  } finally {
    db?.close()
  }
}

export async function putArchiveEntry<T>(key: string, value: T): Promise<boolean> {
  const entry: ArchiveEntry<T> = {
    key,
    value,
    savedAt: new Date().toISOString(),
  }
  const result = await runArchiveTransaction('readwrite', (store) => store.put(entry))
  return result !== null
}

export async function getArchiveEntry<T>(key: string): Promise<ArchiveEntry<T> | null> {
  const result = await runArchiveTransaction<ArchiveEntry<T> | undefined>(
    'readonly',
    (store) => store.get(key) as IDBRequest<ArchiveEntry<T> | undefined>,
  )
  return result ?? null
}

export async function deleteArchiveEntry(key: string): Promise<boolean> {
  const result = await runArchiveTransaction('readwrite', (store) => store.delete(key))
  return result !== null
}

export async function clearArchiveEntries(): Promise<boolean> {
  const result = await runArchiveTransaction('readwrite', (store) => store.clear())
  return result !== null
}

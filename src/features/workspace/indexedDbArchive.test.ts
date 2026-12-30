import { describe, expect, it } from 'vitest'

import {
  clearArchiveEntries,
  deleteArchiveEntry,
  getArchiveEntry,
  isIndexedDbAvailable,
  putArchiveEntry,
} from './indexedDbArchive'

describe('indexedDbArchive', () => {
  it('degrades gracefully when indexedDB is unavailable in Node/restricted browsers', async () => {
    expect(isIndexedDbAvailable()).toBe(false)
    expect(await putArchiveEntry('archive:1', { hello: 'world' })).toBe(false)
    expect(await getArchiveEntry('archive:1')).toBeNull()
    expect(await deleteArchiveEntry('archive:1')).toBe(false)
    expect(await clearArchiveEntries()).toBe(false)
  })
})

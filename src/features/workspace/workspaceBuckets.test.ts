import { describe, expect, it } from 'vitest'

import {
  assignRecordProfileBucket,
  filterRecordsByProfile,
  resolveRecordProfileId,
  summarizeProfileBuckets,
} from './workspaceBuckets'

describe('workspaceBuckets', () => {
  it('defaults untagged legacy records to ielts so existing data never leaks into kaoyan or general', () => {
    const records = [{ id: 'legacy-1' }, { id: 'ky-1' }, { id: 'gen-1' }]
    let buckets = {}
    buckets = assignRecordProfileBucket(buckets, 'practice_record', 'ky-1', 'kaoyan')
    buckets = assignRecordProfileBucket(buckets, 'practice_record', 'gen-1', 'general')

    expect(resolveRecordProfileId('practice_record', 'legacy-1', buckets)).toBe('ielts')
    expect(filterRecordsByProfile(records, 'practice_record', 'ielts', buckets).map((r) => r.id)).toEqual(['legacy-1'])
    expect(filterRecordsByProfile(records, 'practice_record', 'kaoyan', buckets).map((r) => r.id)).toEqual(['ky-1'])
    expect(filterRecordsByProfile(records, 'practice_record', 'general', buckets).map((r) => r.id)).toEqual(['gen-1'])
    expect(summarizeProfileBuckets(records, 'practice_record', buckets)).toEqual({
      ielts: 1,
      kaoyan: 1,
      general: 1,
    })
  })
})

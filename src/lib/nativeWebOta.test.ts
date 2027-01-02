import { describe, expect, it } from 'vitest'

import {
  evaluateWebOtaManifest,
  type NativeWebOtaPluginState,
} from './nativeWebOta'

const VALID_SHA = 'a'.repeat(64)

function makeState(overrides?: Partial<NativeWebOtaPluginState>): NativeWebOtaPluginState {
  return {
    activeBundleId: '',
    pendingBundleId: '',
    nativeVersionCode: 7,
    nativeVersionName: '0.2.4',
    failedBundleIds: [],
    ...overrides,
  }
}

describe('evaluateWebOtaManifest', () => {
  it('accepts a valid newer OTA manifest on allowed host', () => {
    const result = evaluateWebOtaManifest(
      makeState(),
      {
        bundleVersion: '0.2.4-ota.1',
        minNativeVersionCode: 7,
        zipUrl: 'https://tracker.zhuoheng.me/downloads/lexi-tracker-web-0.2.4-ota.1.zip',
        sha256: VALID_SHA,
        sizeBytes: 1850000,
        urgent: true,
        releaseNotes: ['紧急样式修复'],
      },
      '0.2.4-base',
    )
    expect(result.shouldDownload).toBe(true)
    expect(result.manifest?.urgent).toBe(true)
    expect(result.manifest?.bundleVersion).toBe('0.2.4-ota.1')
  })

  it('skips when bundle matches built-in baseline or active or pending bundle', () => {
    const baseManifest = {
      bundleVersion: '0.2.4-base',
      minNativeVersionCode: 7,
      zipUrl: 'https://tracker.zhuoheng.me/downloads/lexi-tracker-web-0.2.4-base.zip',
      sha256: VALID_SHA,
    }
    expect(evaluateWebOtaManifest(makeState(), baseManifest, '0.2.4-base').shouldDownload).toBe(false)
    expect(
      evaluateWebOtaManifest(makeState({ activeBundleId: '0.2.4-ota.1' }), {
        ...baseManifest,
        bundleVersion: '0.2.4-ota.1',
      }, '0.2.4-base').shouldDownload,
    ).toBe(false)
    expect(
      evaluateWebOtaManifest(makeState({ pendingBundleId: '0.2.4-ota.2' }), {
        ...baseManifest,
        bundleVersion: '0.2.4-ota.2',
      }, '0.2.4-base').shouldDownload,
    ).toBe(false)
  })

  it('skips when native version is lower than minNativeVersionCode or bundle failed before', () => {
    const manifest = {
      bundleVersion: '0.2.5-ota.1',
      minNativeVersionCode: 8,
      zipUrl: 'https://tracker.zhuoheng.me/downloads/lexi-tracker-web-0.2.5-ota.1.zip',
      sha256: VALID_SHA,
    }
    expect(evaluateWebOtaManifest(makeState({ nativeVersionCode: 7 }), manifest, '0.2.4-base').shouldDownload).toBe(false)
    expect(
      evaluateWebOtaManifest(
        makeState({ nativeVersionCode: 8, failedBundleIds: ['0.2.5-ota.1'] }),
        manifest,
        '0.2.4-base',
      ).shouldDownload,
    ).toBe(false)
  })

  it('rejects untrusted hosts, non-HTTPS URLs, and missing SHA-256', () => {
    expect(evaluateWebOtaManifest(makeState(), {
      bundleVersion: '0.2.4-ota.1',
      minNativeVersionCode: 7,
      zipUrl: 'https://evil.example/bundle.zip',
      sha256: VALID_SHA,
    }).manifest).toBeNull()
    expect(evaluateWebOtaManifest(makeState(), {
      bundleVersion: '0.2.4-ota.1',
      minNativeVersionCode: 7,
      zipUrl: 'http://tracker.zhuoheng.me/downloads/lexi-tracker-web-0.2.4-ota.1.zip',
      sha256: VALID_SHA,
    }).manifest).toBeNull()
    expect(evaluateWebOtaManifest(makeState(), {
      bundleVersion: '0.2.4-ota.1',
      minNativeVersionCode: 7,
      zipUrl: 'https://tracker.zhuoheng.me/downloads/lexi-tracker-web-0.2.4-ota.1.zip',
      sha256: 'short',
    }).manifest).toBeNull()
  })
})

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import {
  LegacyDomainMigrationGate,
  LegacyDomainMigrationDialog,
} from './LegacyDomainMigrationGate'
import {
  LEGACY_DOMAIN_MIGRATION_SESSION_KEY,
  TRACKER_LEGACY_DOMAIN_MIGRATION,
  applyLegacyDomainMigrationPrompt,
  browserHostname,
  legacyDomainMigrationPromptDestination,
  legacyDomainRegistrationPrompt,
  legacyMigrationDestinationUrl,
  legacyMigrationTargetForHostname,
  rememberLegacyDomainMigrationDismissal,
  requestLegacyDomainMigrationPrompt,
  requestLegacyDomainRegistration,
  shouldShowLegacyDomainMigration,
  subscribeLegacyDomainMigrationPrompt,
  trackerInitialAuthModeForHostname,
  trackerLegacyRegistrationUrl,
  type LegacyDomainMigrationPrompt,
} from './legacyDomainMigration'

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
  }
}

describe('tracker legacy domain migration', () => {
  it('maps the exact legacy Tracker hostname to the new Tracker origin', () => {
    const target = legacyMigrationTargetForHostname('ielts-tracker-6km.pages.dev')

    expect(target).toEqual(TRACKER_LEGACY_DOMAIN_MIGRATION)
    expect(target?.newOrigin).toBe('https://tracker.zhuoheng.me')
    expect(target?.newHostname).toBe('tracker.zhuoheng.me')
    expect(legacyMigrationTargetForHostname('IELTS-TRACKER-6KM.PAGES.DEV')).toEqual(target)
  })

  it('never shows on the new domain, localhost, staging, preview or lookalike hosts', () => {
    const hosts = [
      'tracker.zhuoheng.me',
      'word.zhuoheng.me',
      'account.zhuoheng.me',
      'control.zhuoheng.me',
      'localhost',
      '127.0.0.1',
      '::1',
      'lexi-ielts-staging.pages.dev',
      'abc123.ielts-tracker-6km.pages.dev',
      'preview.ielts-tracker-6km.pages.dev',
      'ielts-tracker-6km.pages.dev.evil.example',
      'evil-ielts-tracker-6km.pages.dev',
      'sub.ielts-tracker-6km.pages.dev',
      'ielts-tracker-6km.pages.dev.',
      'lexi-ielts.pages.dev',
      '',
    ]

    for (const hostname of hosts) {
      expect(legacyMigrationTargetForHostname(hostname)).toBeNull()
      expect(shouldShowLegacyDomainMigration({ hostname }, memoryStorage())).toBeNull()
    }
  })

  it('remembers dismissal only in sessionStorage and shows again in a fresh session', () => {
    const storage = memoryStorage()
    const target = TRACKER_LEGACY_DOMAIN_MIGRATION

    expect(shouldShowLegacyDomainMigration({ hostname: target.legacyHostname }, storage)).toEqual(target)
    rememberLegacyDomainMigrationDismissal(target, storage)
    expect(storage.getItem(LEGACY_DOMAIN_MIGRATION_SESSION_KEY)).toBe(target.legacyHostname)
    expect(shouldShowLegacyDomainMigration({ hostname: target.legacyHostname }, storage)).toBeNull()
    expect(shouldShowLegacyDomainMigration({ hostname: target.legacyHostname }, memoryStorage())).toEqual(target)
  })

  it('keeps the warning visible when sessionStorage is blocked', () => {
    const blocked = {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
    }

    expect(shouldShowLegacyDomainMigration(
      { hostname: TRACKER_LEGACY_DOMAIN_MIGRATION.legacyHostname },
      blocked,
    )).toEqual(TRACKER_LEGACY_DOMAIN_MIGRATION)
    expect(() => rememberLegacyDomainMigrationDismissal(TRACKER_LEGACY_DOMAIN_MIGRATION, blocked)).not.toThrow()
  })

  it('sends users to the new origin with the current path, query and hash intact', () => {
    const target = TRACKER_LEGACY_DOMAIN_MIGRATION

    expect(legacyMigrationDestinationUrl(target, {
      pathname: '/plans',
      search: '?view=week&subject=writing',
      hash: '#today',
    })).toBe('https://tracker.zhuoheng.me/plans?view=week&subject=writing#today')
    expect(legacyMigrationDestinationUrl(target, {
      pathname: '/',
      search: '',
      hash: '',
    })).toBe('https://tracker.zhuoheng.me/')
  })

  it('renders an accessible modal with the required copy and buttons', () => {
    const html = renderToStaticMarkup(
      <LegacyDomainMigrationGate
        hostname="ielts-tracker-6km.pages.dev"
        location={{
          hostname: 'ielts-tracker-6km.pages.dev',
          pathname: '/plans',
          search: '?view=week',
          hash: '#today',
        }}
        storage={null}
        navigate={() => {}}
      />,
    )

    expect(html).toContain('role="alertdialog"')
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('aria-labelledby="legacy-domain-migration-title"')
    expect(html).toContain('data-legacy-hostname="ielts-tracker-6km.pages.dev"')
    expect(html).toContain('本站已迁移至新域名 <strong class="font-semibold text-foreground">tracker.zhuoheng.me</strong>，旧地址已停止使用；请前往新域名登录使用。')
    expect(html).toContain('如本机旧地址里还有未同步的学习内容，请先登录并确认同步完成，再前往新域名，避免内容丢失。')
    expect(html).toContain('前往新域名登录')
    expect(html).toContain('我还有未同步内容，先同步')
  })

  it('does not render for the new domain or a dismissed session', () => {
    expect(renderToStaticMarkup(
      <LegacyDomainMigrationGate
        hostname="tracker.zhuoheng.me"
        location={{ hostname: 'tracker.zhuoheng.me', pathname: '/', search: '', hash: '' }}
        storage={null}
        navigate={() => {}}
      />,
    )).toBe('')
    expect(renderToStaticMarkup(
      <LegacyDomainMigrationGate
        hostname="ielts-tracker-6km.pages.dev"
        location={{ hostname: 'ielts-tracker-6km.pages.dev', pathname: '/', search: '', hash: '' }}
        storage={memoryStorage({ [LEGACY_DOMAIN_MIGRATION_SESSION_KEY]: 'ielts-tracker-6km.pages.dev' })}
        navigate={() => {}}
      />,
    )).toBe('')
  })

  it('renders the dialog directly with the required destination callback', () => {
    const html = renderToStaticMarkup(
      <LegacyDomainMigrationDialog
        target={TRACKER_LEGACY_DOMAIN_MIGRATION}
        destinationUrl="https://tracker.zhuoheng.me/plans?view=week#today"
        onNavigate={() => {}}
        onDismiss={() => {}}
      />,
    )

    expect(html).toContain('role="alertdialog"')
    expect(html).toContain('aria-describedby="legacy-domain-migration-description legacy-domain-migration-notice"')
    expect(html).not.toContain('AI 功能已停止在旧地址提供')
  })

  it('broadcasts a forced AI-blocked prompt even after the session dismissal', () => {
    const target = TRACKER_LEGACY_DOMAIN_MIGRATION
    const storage = memoryStorage({
      [LEGACY_DOMAIN_MIGRATION_SESSION_KEY]: target.legacyHostname,
    })
    expect(shouldShowLegacyDomainMigration({ hostname: target.legacyHostname }, storage)).toBeNull()

    const events: LegacyDomainMigrationPrompt[] = []
    const unsubscribe = subscribeLegacyDomainMigrationPrompt(prompt => events.push(prompt))
    expect(requestLegacyDomainMigrationPrompt(target.legacyHostname, 'ai-blocked')).toEqual({
      target,
      reason: 'ai-blocked',
    })
    expect(events).toHaveLength(1)
    expect(requestLegacyDomainMigrationPrompt('tracker.zhuoheng.me', 'ai-blocked')).toBeNull()
    expect(requestLegacyDomainMigrationPrompt('lexi-ielts-staging.pages.dev', 'ai-blocked')).toBeNull()
    expect(requestLegacyDomainMigrationPrompt('sub.ielts-tracker-6km.pages.dev', 'ai-blocked')).toBeNull()
    expect(events).toHaveLength(1)
    expect(applyLegacyDomainMigrationPrompt(null, events[0], target.legacyHostname)).toEqual({
      target,
      reason: 'ai-blocked',
    })
    expect(applyLegacyDomainMigrationPrompt(null, events[0], 'tracker.zhuoheng.me')).toBeNull()
    unsubscribe()
    requestLegacyDomainMigrationPrompt(target.legacyHostname, 'ai-blocked')
    expect(events).toHaveLength(1)
  })

  it('renders the AI-blocked migration notice and reads the browser hostname', () => {
    const html = renderToStaticMarkup(
      <LegacyDomainMigrationDialog
        target={TRACKER_LEGACY_DOMAIN_MIGRATION}
        destinationUrl="https://tracker.zhuoheng.me/plans"
        reason="ai-blocked"
        onNavigate={() => {}}
        onDismiss={() => {}}
      />,
    )

    expect(html).toContain('data-migration-reason="ai-blocked"')
    expect(html).toContain('AI 功能已停止在旧地址提供，请前往新域名登录后使用。')
    expect(html).toContain('aria-describedby="legacy-domain-migration-description legacy-domain-migration-notice legacy-domain-migration-ai-notice"')

    const globalWithWindow = globalThis as unknown as { window?: unknown }
    const previousWindow = globalWithWindow.window
    try {
      globalWithWindow.window = { location: { hostname: 'IELTS-TRACKER-6KM.PAGES.DEV' } }
      expect(browserHostname()).toBe('IELTS-TRACKER-6KM.PAGES.DEV')
    } finally {
      if (previousWindow === undefined) delete globalWithWindow.window
      else globalWithWindow.window = previousWindow
    }
  })

  it('builds the new-domain registration URL and preserves only a safe returnTo', () => {
    expect(trackerLegacyRegistrationUrl()).toBe('https://tracker.zhuoheng.me/register')
    expect(trackerLegacyRegistrationUrl(TRACKER_LEGACY_DOMAIN_MIGRATION, {
      search: '?returnTo=%2Fplans%3Ftab%3Dai',
    })).toBe('https://tracker.zhuoheng.me/register?returnTo=%2Fplans%3Ftab%3Dai')
    expect(trackerLegacyRegistrationUrl(TRACKER_LEGACY_DOMAIN_MIGRATION, {
      search: '?returnTo=%2Fplans&unrelated=value',
    })).toBe('https://tracker.zhuoheng.me/register?returnTo=%2Fplans')
    expect(trackerLegacyRegistrationUrl(TRACKER_LEGACY_DOMAIN_MIGRATION, {
      search: '?returnTo=https%3A%2F%2Fevil.example',
    })).toBe('https://tracker.zhuoheng.me/register')
    expect(trackerLegacyRegistrationUrl(TRACKER_LEGACY_DOMAIN_MIGRATION, {
      search: '?returnTo=%2F%2Fevil.example',
    })).toBe('https://tracker.zhuoheng.me/register')
    expect(trackerLegacyRegistrationUrl(TRACKER_LEGACY_DOMAIN_MIGRATION, {
      search: '?returnTo=%2Fregister',
    })).toBe('https://tracker.zhuoheng.me/register')
  })

  it('never enters the sign-up form on the legacy host and keeps new-domain registration unchanged', () => {
    expect(trackerInitialAuthModeForHostname('ielts-tracker-6km.pages.dev', 'sign-up')).toBe('sign-in')
    expect(trackerInitialAuthModeForHostname('ielts-tracker-6km.pages.dev', 'sign-in')).toBe('sign-in')
    expect(trackerInitialAuthModeForHostname('ielts-tracker-6km.pages.dev', 'forgot')).toBe('forgot')
    expect(trackerInitialAuthModeForHostname('tracker.zhuoheng.me', 'sign-up')).toBe('sign-up')
    expect(trackerInitialAuthModeForHostname('localhost', 'sign-up')).toBe('sign-up')
    expect(trackerInitialAuthModeForHostname('lexi-ielts-staging.pages.dev', 'sign-up')).toBe('sign-up')
    expect(trackerInitialAuthModeForHostname('sub.ielts-tracker-6km.pages.dev', 'sign-up')).toBe('sign-up')
  })

  it('forces a register-blocked prompt even after dismissal and ignores non-legacy hosts', () => {
    const target = TRACKER_LEGACY_DOMAIN_MIGRATION
    const storage = memoryStorage({
      [LEGACY_DOMAIN_MIGRATION_SESSION_KEY]: target.legacyHostname,
    })
    expect(shouldShowLegacyDomainMigration({ hostname: target.legacyHostname }, storage)).toBeNull()

    const location = { pathname: '/login', search: '?returnTo=%2Fplans%3Ftab%3Dai', hash: '#today' }
    const registryPrompt = legacyDomainRegistrationPrompt(target.legacyHostname, location)
    expect(registryPrompt).toEqual({
      target,
      reason: 'register-blocked',
      registrationUrl: 'https://tracker.zhuoheng.me/register?returnTo=%2Fplans%3Ftab%3Dai',
    })
    expect(legacyDomainMigrationPromptDestination(registryPrompt!, location))
      .toBe('https://tracker.zhuoheng.me/register?returnTo=%2Fplans%3Ftab%3Dai')

    const events: LegacyDomainMigrationPrompt[] = []
    const unsubscribe = subscribeLegacyDomainMigrationPrompt(prompt => events.push(prompt))
    expect(requestLegacyDomainRegistration(target.legacyHostname, location)).toEqual(registryPrompt)
    expect(events).toHaveLength(1)
    expect(requestLegacyDomainRegistration('tracker.zhuoheng.me', location)).toBeNull()
    expect(requestLegacyDomainRegistration('localhost', location)).toBeNull()
    expect(requestLegacyDomainRegistration('lexi-ielts-staging.pages.dev', location)).toBeNull()
    expect(requestLegacyDomainRegistration('sub.ielts-tracker-6km.pages.dev', location)).toBeNull()
    expect(events).toHaveLength(1)
    unsubscribe()
  })

  it('renders the register-blocked dialog copy and actions', () => {
    const html = renderToStaticMarkup(
      <LegacyDomainMigrationDialog
        target={TRACKER_LEGACY_DOMAIN_MIGRATION}
        destinationUrl="https://tracker.zhuoheng.me/register?returnTo=%2Fplans"
        reason="register-blocked"
        onNavigate={() => {}}
        onDismiss={() => {}}
      />,
    )

    expect(html).toContain('role="alertdialog"')
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('data-migration-reason="register-blocked"')
    expect(html).toContain('aria-describedby="legacy-domain-migration-description"')
    expect(html).toContain('本站已迁移至新域名 <strong class="font-semibold text-foreground">tracker.zhuoheng.me</strong>，新用户注册请前往新网址完成。')
    expect(html).toContain('前往新网址注册')
    expect(html).toContain('>返回</button>')
    expect(html).not.toContain('我还有未同步内容，先同步')
    expect(html).not.toContain('AI 功能已停止在旧地址提供')
    expect(html).not.toContain('如本机旧地址里还有未同步的学习内容')
  })

  it('renders the register-blocked gate for old /register even after dismissal and skips new hosts', () => {
    const legacyRegisterHtml = renderToStaticMarkup(
      <LegacyDomainMigrationGate
        hostname="ielts-tracker-6km.pages.dev"
        location={{
          hostname: 'ielts-tracker-6km.pages.dev',
          pathname: '/register',
          search: '?returnTo=%2Fplans',
          hash: '',
        }}
        storage={memoryStorage({ [LEGACY_DOMAIN_MIGRATION_SESSION_KEY]: 'ielts-tracker-6km.pages.dev' })}
        navigate={() => {}}
      />,
    )

    expect(legacyRegisterHtml).toContain('data-migration-reason="register-blocked"')
    expect(legacyRegisterHtml).toContain('新用户注册请前往新网址完成。')
    expect(legacyRegisterHtml).toContain('前往新网址注册')
    expect(legacyRegisterHtml).toContain('>返回</button>')

    expect(renderToStaticMarkup(
      <LegacyDomainMigrationGate
        hostname="tracker.zhuoheng.me"
        location={{ hostname: 'tracker.zhuoheng.me', pathname: '/register', search: '?returnTo=%2Fplans', hash: '' }}
        storage={null}
        navigate={() => {}}
      />,
    )).toBe('')

    expect(renderToStaticMarkup(
      <LegacyDomainMigrationGate
        hostname="localhost"
        location={{ hostname: 'localhost', pathname: '/register', search: '', hash: '' }}
        storage={null}
        navigate={() => {}}
      />,
    )).toBe('')

    expect(renderToStaticMarkup(
      <LegacyDomainMigrationGate
        hostname="ielts-tracker-6km.pages.dev"
        location={{ hostname: 'ielts-tracker-6km.pages.dev', pathname: '/login', search: '', hash: '' }}
        storage={memoryStorage({ [LEGACY_DOMAIN_MIGRATION_SESSION_KEY]: 'ielts-tracker-6km.pages.dev' })}
        navigate={() => {}}
      />,
    )).toBe('')
  })
})
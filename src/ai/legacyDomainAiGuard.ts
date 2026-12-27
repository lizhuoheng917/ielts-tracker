import {
  browserHostname,
  legacyMigrationTargetForHostname,
  requestLegacyDomainMigrationPrompt,
  type LegacyDomainMigrationTarget,
} from '@/migration/legacyDomainMigration'
import { AiGatewayError } from './gateway'

export function legacyDomainAiBlockTarget(
  hostname: string = browserHostname(),
): LegacyDomainMigrationTarget | null {
  const target = legacyMigrationTargetForHostname(hostname)
  if (!target) return null
  requestLegacyDomainMigrationPrompt(hostname, 'ai-blocked')
  return target
}

export function assertLegacyDomainAiAllowed(
  hostname: string = browserHostname(),
): void {
  const target = legacyDomainAiBlockTarget(hostname)
  if (!target) return
  throw new AiGatewayError(
    'CANCELLED',
    `旧地址已停止提供 AI 功能，请前往新域名 ${target.newHostname} 登录后使用。`,
    false,
  )
}
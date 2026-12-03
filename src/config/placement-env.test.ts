import { describe, expect, it } from 'vitest'
import { testEnv } from '@/test/fakes'

describe('env do placement', () => {
  it('padrões: portal CRMThink, aba desligada, qualquer admin, 10 min', () => {
    const { placement } = testEnv()
    expect(placement).toEqual({
      portalDomain: 'crmthink.bitrix24.com.br',
      appCode: '',
      allowedUserIds: [],
      sessionTtlMs: 10 * 60_000,
    })
  })

  it('normaliza domínio e lista de usuários', () => {
    const { placement } = testEnv({
      PLACEMENT_PORTAL_DOMAIN: 'HTTPS://CrmThink.Bitrix24.com.br/',
      PLACEMENT_ALLOWED_USER_IDS: ' 1, 42 ,,7 ',
      PLACEMENT_APP_CODE: 'crmthink.internal',
      PLACEMENT_SESSION_TTL_MINUTES: '5',
    })
    expect(placement.portalDomain).toBe('crmthink.bitrix24.com.br')
    expect(placement.allowedUserIds).toEqual(['1', '42', '7'])
    expect(placement.appCode).toBe('crmthink.internal')
    expect(placement.sessionTtlMs).toBe(5 * 60_000)
  })

  it('TTL fora de 1..60 minutos é recusado', () => {
    expect(() => testEnv({ PLACEMENT_SESSION_TTL_MINUTES: '0' })).toThrow()
    expect(() => testEnv({ PLACEMENT_SESSION_TTL_MINUTES: '61' })).toThrow()
  })
})

import { describe, expect, it } from 'vitest'
import { createApp } from '@/app'
import { HealthState } from '@/health'
import { listRoutes } from '@/docs/openapi/contract-check'
import { createHarness } from '@/test/harness'
import {
  isPlacementHighImpact,
  matchPlacementAction,
  PLACEMENT_POLICIES,
  placementReasonOf,
} from './http/placement-policy'

describe('política das ações da aba', () => {
  it('toda rota de escrita de /placement/api tem política (e vice-versa)', () => {
    const h = createHarness()
    const app = createApp(h.container, new HealthState(h.container.db, null))
    const writes = listRoutes(app)
      .filter(route => route.includes(' /placement/api/'))
      .filter(route => !route.startsWith('GET '))
      .map(route => route.replace(/\{([^}]+)\}/g, ':$1'))
      .sort()
    expect(writes).toEqual(Object.keys(PLACEMENT_POLICIES).sort())
  })

  it('casa o caminho real com a política, sem os valores dos parâmetros', () => {
    expect(
      matchPlacementAction(
        'POST',
        '/placement/api/installations/12/subscriptions',
      ),
    ).toMatchObject({
      action: 'POST /placement/api/installations/:id/subscriptions',
    })
    expect(
      matchPlacementAction(
        'POST',
        '/placement/api/installations/12/events/abc/resend',
      )?.action,
    ).toBe('POST /placement/api/installations/:id/events/:eventId/resend')
    expect(matchPlacementAction('POST', '/admin/installations/12/trial')).toBe(
      null,
    )
    expect(
      matchPlacementAction('DELETE', '/placement/api/installations/12/trial'),
    ).toBe(null)
  })

  it('só a assinatura manual exige motivo', () => {
    const high = (path: string) =>
      isPlacementHighImpact('POST', `/placement/api/installations/1/${path}`)
    expect(high('subscriptions')).toBe(true)
    expect(high('trial')).toBe(false)
    expect(high('token/refresh')).toBe(false)
    expect(high('events/x/resend')).toBe(false)
  })

  it('o contrato descreve o motivo como a política manda', () => {
    expect(
      placementReasonOf(
        'post',
        '/placement/api/installations/{id}/subscriptions',
      ),
    ).toBe('always')
    expect(
      placementReasonOf('post', '/placement/api/installations/{id}/trial'),
    ).toBe('optional')
    expect(
      placementReasonOf('get', '/placement/api/installations/{id}'),
    ).toBeNull()
  })
})

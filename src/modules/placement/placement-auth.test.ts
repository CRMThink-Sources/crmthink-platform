import { SignJWT } from 'jose'
import { beforeEach, describe, expect, it } from 'vitest'
import { createHarness } from '@/test/harness'
import { HttpError } from '@/shared/http/errors'
import {
  bitrixUser,
  PORTAL,
  placementPost as post,
  setup,
} from './test-support'

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    if (error instanceof HttpError) return `${error.status} ${error.code}`
    throw error
  }
  return 'ok'
}

describe('placement: entrada do POST do Bitrix', () => {
  let ctx: Awaited<ReturnType<typeof setup>>
  beforeEach(async () => {
    ctx = await setup()
  })

  it('administrador do portal abre a instalação do item', async () => {
    bitrixUser(ctx.h, 'tok-admin')
    const opened = await ctx.h.container.placementAuth.open(
      post('tok-admin', ctx.spaItemId),
    )
    expect(opened.status).toBe('ready')
    if (opened.status !== 'ready') return
    expect(opened.user).toEqual({ id: '42', name: 'Ana Suporte' })
    expect(opened.installation.installationId).toBe(ctx.installationId)
    const session = await ctx.h.container.placementSessions.verify(opened.token)
    expect(session).toMatchObject({
      userId: '42',
      installationId: ctx.installationId,
    })
  })

  it('valida o token no portal fixo, não no domínio do POST', async () => {
    bitrixUser(ctx.h, 'tok-admin')
    const before = ctx.h.portal.calls.length
    await ctx.h.container.placementAuth.open(post('tok-admin', ctx.spaItemId))
    const domains = new Set(
      ctx.h.portal.calls.slice(before).map(call => call.domain),
    )
    expect([...domains]).toEqual([PORTAL])
  })

  it('POST de outro portal é recusado sem consultar o Bitrix', async () => {
    bitrixUser(ctx.h, 'tok-admin')
    const before = ctx.h.portal.calls.length
    expect(
      await code(
        ctx.h.container.placementAuth.open(
          post('tok-admin', ctx.spaItemId, 'outro.bitrix24.com.br'),
        ),
      ),
    ).toBe('403 PLACEMENT_DOMAIN_NOT_ALLOWED')
    expect(ctx.h.portal.calls.length).toBe(before)
  })

  it('DOMAIN com https e barra final do portal certo passa', async () => {
    bitrixUser(ctx.h, 'tok-admin')
    const opened = await ctx.h.container.placementAuth.open(
      post('tok-admin', ctx.spaItemId, `HTTPS://${PORTAL}/`),
    )
    expect(opened.status).toBe('ready')
  })

  it('token que o portal recusa', async () => {
    expect(
      await code(
        ctx.h.container.placementAuth.open(post('tok-forjado', ctx.spaItemId)),
      ),
    ).toBe('403 BITRIX_TOKEN_REJECTED')
  })

  it('token de outro app Bitrix', async () => {
    ctx.h.portal.clientIdByToken.set('tok-outro-app', 'local.gptmaker')
    ctx.h.portal.admins.add('tok-outro-app')
    expect(
      await code(
        ctx.h.container.placementAuth.open(
          post('tok-outro-app', ctx.spaItemId),
        ),
      ),
    ).toBe('403 TOKEN_APP_MISMATCH')
  })

  it('usuário comum do portal: acesso negado', async () => {
    bitrixUser(ctx.h, 'tok-comum', { admin: false })
    expect(
      await code(
        ctx.h.container.placementAuth.open(post('tok-comum', ctx.spaItemId)),
      ),
    ).toBe('403 PLACEMENT_FORBIDDEN')
  })

  it('Bitrix indisponível: 503 recuperável', async () => {
    bitrixUser(ctx.h, 'tok-admin')
    ctx.h.portal.unavailable = true
    expect(
      await code(
        ctx.h.container.placementAuth.open(post('tok-admin', ctx.spaItemId)),
      ),
    ).toBe('503 BITRIX_UNAVAILABLE')
  })

  it('item da SPA sem instalação vinculada', async () => {
    bitrixUser(ctx.h, 'tok-admin')
    const opened = await ctx.h.container.placementAuth.open(
      post('tok-admin', 999_999),
    )
    expect(opened).toEqual({ status: 'installation_not_found' })
  })

  it('PLACEMENT_OPTIONS ausente ou sem id (app aberto pelo menu) entra no modo de configuração', async () => {
    bitrixUser(ctx.h, 'tok-admin')
    for (const options of [undefined, 'não é json', '{"ID":"abc"}', '[]']) {
      const opened = await ctx.h.container.placementAuth.open({
        AUTH_ID: 'tok-admin',
        DOMAIN: PORTAL,
        PLACEMENT_OPTIONS: options,
      })
      expect(opened.status).toBe('setup')
    }
  })

  it('modo de configuração registra a aba uma vez, sem duplicar, e audita', async () => {
    bitrixUser(ctx.h, 'tok-admin')
    const open = () =>
      ctx.h.container.placementAuth.open({
        AUTH_ID: 'tok-admin',
        DOMAIN: PORTAL,
      })
    expect(await open()).toMatchObject({
      status: 'setup',
      bind: { status: 'bound', replaced: 0 },
    })
    expect(await open()).toMatchObject({
      status: 'setup',
      bind: { status: 'already_bound' },
    })
    const binds = ctx.h.portal.calls.filter(c => c.method === 'placement.bind')
    expect(binds).toHaveLength(1)
    expect(binds[0]?.params).toMatchObject({
      PLACEMENT: 'CRM_DYNAMIC_1060_DETAIL_TAB',
      HANDLER: expect.stringMatching(/\/placement\/installation$/),
    })
  })

  it('modo de configuração troca o handler antigo e informa recusa do Bitrix', async () => {
    bitrixUser(ctx.h, 'tok-admin')
    ctx.h.portal.placements.push({
      placement: 'CRM_DYNAMIC_1060_DETAIL_TAB',
      handler: 'https://antigo.test/x',
      title: 'x',
    })
    const input = { AUTH_ID: 'tok-admin', DOMAIN: PORTAL }
    expect(await ctx.h.container.placementAuth.open(input)).toMatchObject({
      bind: { status: 'bound', replaced: 1 },
    })
    ctx.h.portal.placements.length = 0
    ctx.h.portal.failMethod = 'placement.bind'
    expect(await ctx.h.container.placementAuth.open(input)).toMatchObject({
      bind: { status: 'failed', code: 'ERROR_CORE' },
    })
  })

  it('modo de configuração exige administrador (não registra nada para usuário comum)', async () => {
    bitrixUser(ctx.h, 'tok-user', { admin: false })
    await expect(
      ctx.h.container.placementAuth.open({
        AUTH_ID: 'tok-user',
        DOMAIN: PORTAL,
      }),
    ).rejects.toMatchObject({ code: 'PLACEMENT_FORBIDDEN' })
    expect(ctx.h.portal.placements).toHaveLength(0)
  })

  it('aceita ENTITY_ID no PLACEMENT_OPTIONS', async () => {
    bitrixUser(ctx.h, 'tok-admin')
    const opened = await ctx.h.container.placementAuth.open({
      AUTH_ID: 'tok-admin',
      DOMAIN: PORTAL,
      PLACEMENT_OPTIONS: JSON.stringify({ ENTITY_ID: ctx.spaItemId }),
    })
    expect(opened.status).toBe('ready')
  })
})

describe('placement: lista de usuários liberados', () => {
  it('só quem está na lista, além de admin', async () => {
    const ctx = await setup({ PLACEMENT_ALLOWED_USER_IDS: '42,7' })
    bitrixUser(ctx.h, 'tok-liberado', { id: '42' })
    bitrixUser(ctx.h, 'tok-fora', { id: '99' })
    expect(
      (
        await ctx.h.container.placementAuth.open(
          post('tok-liberado', ctx.spaItemId),
        )
      ).status,
    ).toBe('ready')
    expect(
      await code(
        ctx.h.container.placementAuth.open(post('tok-fora', ctx.spaItemId)),
      ),
    ).toBe('403 PLACEMENT_FORBIDDEN')
  })

  it('estar na lista não basta: precisa ser admin', async () => {
    const ctx = await setup({ PLACEMENT_ALLOWED_USER_IDS: '42' })
    bitrixUser(ctx.h, 'tok-comum', { admin: false, id: '42' })
    expect(
      await code(
        ctx.h.container.placementAuth.open(post('tok-comum', ctx.spaItemId)),
      ),
    ).toBe('403 PLACEMENT_FORBIDDEN')
  })
})

describe('placement: aba desligada', () => {
  it('sem PLACEMENT_APP_CODE responde 404 PLACEMENT_DISABLED', async () => {
    const h = createHarness()
    expect(
      await code(
        h.container.placementAuth.open({
          AUTH_ID: 'x',
          DOMAIN: PORTAL,
        }),
      ),
    ).toBe('404 PLACEMENT_DISABLED')
  })
})

describe('placement: sessão curta', () => {
  it('expira no TTL configurado', async () => {
    const ctx = await setup({ PLACEMENT_SESSION_TTL_MINUTES: '5' })
    const { token } = await ctx.h.container.placementSessions.sign({
      userId: '42',
      name: 'Ana',
      installationId: ctx.installationId,
    })
    ctx.h.clock.advance(4 * 60_000)
    await expect(
      ctx.h.container.placementSessions.verify(token),
    ).resolves.toMatchObject({ userId: '42' })
    ctx.h.clock.advance(2 * 60_000)
    expect(await code(ctx.h.container.placementSessions.verify(token))).toBe(
      '401 UNAUTHORIZED',
    )
  })

  it('token adulterado ou de outra audiência é recusado', async () => {
    const ctx = await setup()
    const { token } = await ctx.h.container.placementSessions.sign({
      userId: '42',
      name: 'Ana',
      installationId: ctx.installationId,
    })
    expect(
      await code(ctx.h.container.placementSessions.verify(`${token}x`)),
    ).toBe('401 UNAUTHORIZED')
    expect(await code(ctx.h.container.placementSessions.verify('lixo'))).toBe(
      '401 UNAUTHORIZED',
    )

    // Assinado com outra chave e a audiência de um app: nunca vale.
    const foreign = await new SignJWT({ installationId: ctx.installationId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('42')
      .setAudience('crmthink.gptmaker')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('x'.repeat(32)))
    expect(await code(ctx.h.container.placementSessions.verify(foreign))).toBe(
      '401 UNAUTHORIZED',
    )
  })
})

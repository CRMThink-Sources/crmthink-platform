import { beforeEach, describe, expect, it } from 'vitest'
import { http } from '@/test/app'
import { stripeEvent, stripeSubscription } from '@/test/billing-helpers'
import { GPTMAKER, type Harness } from '@/test/harness'
import {
  bitrixUser,
  openPage,
  placementPost,
  PORTAL,
  setup,
} from './test-support'

const flush = () => new Promise(resolve => setTimeout(resolve, 0))
const auditRows = (h: Harness) =>
  h.db.rows('adminAuditLog') as Array<{
    actor: string
    actorRole: string | null
    action: string
    targetType: string | null
    targetId: string | null
    statusCode: number | null
    errorCode: string | null
    summary: Record<string, unknown> | null
  }>

const REASON = 'cliente pagou por boleto, combinado com o financeiro'
const API = (id: number) => `/placement/api/installations/${id}`
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` })

describe('placement: página', () => {
  let ctx: Awaited<ReturnType<typeof setup>>
  beforeEach(async () => {
    ctx = await setup()
    bitrixUser(ctx.h, 'tok-admin')
  })

  it('POST do Bitrix devolve a página só embutível pelo portal CRMThink', async () => {
    const res = await http(ctx.h)
      .post('/placement/installation')
      .type('form')
      .send(placementPost('tok-admin', ctx.spaItemId))
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('text/html')
    expect(res.headers['content-security-policy']).toContain(
      `frame-ancestors https://${PORTAL}`,
    )
    expect(res.headers['content-security-policy']).toContain(
      "script-src 'self'",
    )
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.headers['x-frame-options']).toBeUndefined()
    expect(res.text).toContain(`data-installation="${ctx.installationId}"`)
  })

  it('a página não tem script nem estilo inline, nem manipulador de evento', async () => {
    const res = await http(ctx.h)
      .post('/placement/installation')
      .type('form')
      .send(placementPost('tok-admin', ctx.spaItemId))
    const scripts = [...res.text.matchAll(/<script\b[^>]*>/g)].map(m => m[0])
    expect(scripts).toEqual(['<script src="/placement/assets/app.js">'])
    expect(res.text).not.toMatch(/<style\b/i)
    expect(res.text).not.toMatch(/\sstyle=/i)
    expect(res.text).not.toMatch(/\son[a-z]+=/i)
  })

  it('GET direto não mostra dados da instalação', async () => {
    const res = await http(ctx.h).get('/placement/installation')
    expect(res.status).toBe(200)
    expect(res.text).not.toContain('data-session')
    expect(res.text).not.toContain(`data-installation`)
    expect(res.text).not.toContain('cliente.bitrix24.com.br')
  })

  it('portal diferente: 403 em HTML, sem sessão nem dados', async () => {
    const res = await http(ctx.h)
      .post('/placement/installation')
      .type('form')
      .send(placementPost('tok-admin', ctx.spaItemId, 'outro.bitrix24.com.br'))
    expect(res.status).toBe(403)
    expect(res.headers['content-type']).toContain('text/html')
    expect(res.text).not.toContain('data-session')
  })

  it('token recusado pelo portal: 403', async () => {
    const res = await http(ctx.h)
      .post('/placement/installation')
      .type('form')
      .send(placementPost('forjado', ctx.spaItemId))
    expect(res.status).toBe(403)
    expect(res.text).not.toContain('data-session')
  })

  it('usuário comum: 403 e a tentativa fica registrada com o ator do Bitrix', async () => {
    bitrixUser(ctx.h, 'tok-comum', { admin: false, id: '77' })
    const res = await http(ctx.h)
      .post('/placement/installation')
      .type('form')
      .send(placementPost('tok-comum', ctx.spaItemId))
    expect(res.status).toBe(403)
    expect(res.text).not.toContain('data-session')
    await flush()
    expect(
      auditRows(ctx.h).find(r => r.action === 'placement.open_denied'),
    ).toMatchObject({
      actor: 'bitrix:77',
      statusCode: 403,
      errorCode: 'PLACEMENT_FORBIDDEN',
    })
  })

  it('Bitrix indisponível: 503 em HTML', async () => {
    ctx.h.portal.unavailable = true
    const res = await http(ctx.h)
      .post('/placement/installation')
      .type('form')
      .send(placementPost('tok-admin', ctx.spaItemId))
    expect(res.status).toBe(503)
  })

  it('item sem instalação: 404 amigável', async () => {
    const res = await http(ctx.h)
      .post('/placement/installation')
      .type('form')
      .send(placementPost('tok-admin', 999_999))
    expect(res.status).toBe(404)
    expect(res.text).toContain('não está vinculado')
  })

  it('corpo incompleto: 400', async () => {
    const res = await http(ctx.h)
      .post('/placement/installation')
      .type('form')
      .send({ DOMAIN: PORTAL })
    expect(res.status).toBe(400)
  })

  it('DOMAIN só na query (como o Bitrix manda) abre a aba; query de outro portal é recusada', async () => {
    const { DOMAIN: _domain, ...body } = placementPost(
      'tok-admin',
      ctx.spaItemId,
    )
    const ok = await http(ctx.h)
      .post(`/placement/installation?DOMAIN=${PORTAL}&PROTOCOL=1`)
      .type('form')
      .send(body)
    expect(ok.status).toBe(200)
    const other = await http(ctx.h)
      .post('/placement/installation?DOMAIN=outro.bitrix24.com')
      .type('form')
      .send(body)
    expect(other.status).toBe(403)
  })

  it('app aberto pelo menu (DOMAIN na query, sem item): registra a aba e mostra o resultado', async () => {
    const res = await http(ctx.h)
      .post(`/placement/installation?DOMAIN=${PORTAL}&PROTOCOL=1`)
      .type('form')
      .send({
        AUTH_ID: 'tok-admin',
        PLACEMENT: 'DEFAULT',
        PLACEMENT_OPTIONS: '[]',
      })
    expect(res.status).toBe(200)
    expect(res.text).toContain('registrada')
    expect(res.text).not.toContain('tok-admin')
  })

  it('aba desligada: 404 sem consultar o Bitrix', async () => {
    const off = await setup({ PLACEMENT_APP_CODE: '' })
    const before = off.h.portal.calls.length
    const res = await http(off.h)
      .post('/placement/installation')
      .type('form')
      .send(placementPost('tok-admin', off.spaItemId))
    expect(res.status).toBe(404)
    expect(off.h.portal.calls.length).toBe(before)
  })

  it('serve o JS e o CSS sem trazer segredo nem usar innerHTML', async () => {
    const js = await http(ctx.h).get('/placement/assets/app.js')
    const css = await http(ctx.h).get('/placement/assets/app.css')
    expect(js.status).toBe(200)
    expect(js.headers['content-type']).toContain('javascript')
    expect(css.headers['content-type']).toContain('text/css')
    expect(js.text).not.toContain('innerHTML')
    expect(js.text).not.toContain('eval(')
  })
})

describe('placement: leituras com a sessão curta', () => {
  let ctx: Awaited<ReturnType<typeof setup>>
  let token: string
  beforeEach(async () => {
    ctx = await setup()
    bitrixUser(ctx.h, 'tok-admin')
    token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
  })

  it('sem sessão: 401', async () => {
    const res = await http(ctx.h).get(API(ctx.installationId))
    expect(res.status).toBe(401)
  })

  it('sessão adulterada: 401', async () => {
    const res = await http(ctx.h)
      .get(API(ctx.installationId))
      .set(bearer(`${token}x`))
    expect(res.status).toBe(401)
  })

  it('detalhe, cobrança e linha do tempo da instalação da sessão', async () => {
    const detail = await http(ctx.h)
      .get(API(ctx.installationId))
      .set(bearer(token))
    expect(detail.status).toBe(200)
    expect(detail.body).toMatchObject({
      id: ctx.installationId,
      appCode: GPTMAKER,
    })
    const billing = await http(ctx.h)
      .get(`${API(ctx.installationId)}/billing`)
      .set(bearer(token))
    expect(billing.status).toBe(200)
    expect(billing.body.customers.status).toBe('no_customer')
    const timeline = await http(ctx.h)
      .get(`${API(ctx.installationId)}/timeline?limit=5`)
      .set(bearer(token))
    expect(timeline.status).toBe(200)
  })

  it('nenhuma resposta traz token, chave ou segredo', async () => {
    const detail = await http(ctx.h)
      .get(API(ctx.installationId))
      .set(bearer(token))
    const text = JSON.stringify(detail.body)
    expect(text).not.toMatch(/accessToken|refreshToken|apiKey|secret/i)
    const credential = ctx.h.db.rows('credential')[0] as {
      accessTokenEnc?: string
    }
    if (credential?.accessTokenEnc)
      expect(text).not.toContain(credential.accessTokenEnc)
  })

  it('sessão de outra instalação: 403 e nada é alterado', async () => {
    const other = ctx.installationId + 1
    const res = await http(ctx.h).get(API(other)).set(bearer(token))
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('PLACEMENT_SESSION_MISMATCH')

    const before = ctx.h.db.rows('adminAuditLog').length
    const post = await http(ctx.h)
      .post(`${API(other)}/trial`)
      .set(bearer(token))
      .send({})
    expect(post.status).toBe(403)
    await flush()
    const rows = auditRows(ctx.h).slice(before)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      actor: 'bitrix:42',
      statusCode: 403,
      errorCode: 'PLACEMENT_SESSION_MISMATCH',
      targetId: String(other),
    })
  })

  it('sessão expirada: 401', async () => {
    ctx.h.clock.advance(11 * 60_000)
    const res = await http(ctx.h)
      .get(API(ctx.installationId))
      .set(bearer(token))
    expect(res.status).toBe(401)
  })

  it('a sessão da aba não abre rotas do backoffice', async () => {
    const res = await http(ctx.h)
      .get(`/admin/installations/${ctx.installationId}`)
      .set(bearer(token))
    expect(res.status).toBe(401)
    const write = await http(ctx.h)
      .post(`/admin/installations/${ctx.installationId}/trial`)
      .set(bearer(token))
      .send({})
    expect(write.status).toBe(401)
  })
})

describe('placement: cliente unificado na aba', () => {
  it('mostra assinatura no cliente duplicado e compra no original, com aviso', async () => {
    const ctx = await setup({ PLATFORM_ENVIRONMENT: 'homolog' })
    bitrixUser(ctx.h, 'tok-admin')
    stripeSubscription(ctx.h, {
      id: 'sub_B',
      installationId: ctx.installationId,
      customerId: 'cus_B',
    })
    await stripeEvent(ctx.h, {
      type: 'checkout.completed',
      sessionId: 'cs_1',
      mode: 'subscription',
      paid: true,
      metadata: {
        appCode: GPTMAKER,
        installationId: ctx.installationId,
        planId: 501,
        intent: 'subscribe',
      },
      gatewaySubscriptionId: 'sub_B',
      paymentIntentId: null,
      amountTotal: 9900,
    })
    ctx.h.gateway.addCustomer('cus_A')
    ctx.h.gateway.addCustomer('cus_B', { duplicateOf: 'cus_A' })
    ctx.h.gateway.customerBilling.set('cus_B', {
      subscriptions: [
        {
          id: 'sub_B',
          rawStatus: 'active',
          periodEnd: new Date('2026-10-01T00:00:00Z'),
          cancelAtPeriodEnd: false,
        },
      ],
      invoices: [],
      charges: [],
    })
    ctx.h.gateway.customerBilling.set('cus_A', {
      subscriptions: [],
      invoices: [],
      charges: [
        {
          id: 'ch_pack',
          amount: 4900,
          amountRefunded: 0,
          currency: 'brl',
          paid: true,
          description: 'Pacote 1000',
          invoiceId: null,
          createdAt: new Date('2026-09-02T00:00:00Z'),
        },
      ],
    })
    const token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
    const res = await http(ctx.h)
      .get(`${API(ctx.installationId)}/billing`)
      .set(bearer(token))
    expect(res.status).toBe(200)
    expect(res.body.customers.status).toBe('ok')
    expect(res.body.customers.originalId).toBe('cus_A')
    expect(res.body.customers.items.map((c: { id: string }) => c.id)).toEqual(
      expect.arrayContaining(['cus_A', 'cus_B']),
    )
    expect(res.body.customers.items[0].dashboardUrl).toContain(
      'https://dashboard.stripe.com/test/customers/',
    )
    expect(res.body.stripeSubscriptions).toMatchObject([
      { id: 'sub_B', customerId: 'cus_B' },
    ])
    expect(res.body.charges).toMatchObject([
      { id: 'ch_pack', customerId: 'cus_A' },
    ])
    // Nome do plano em cada assinatura e planos disponíveis para nova assinatura.
    expect(
      res.body.portalSubscriptions.find(
        (s: { planId: number }) => s.planId === 501,
      ),
    ).toMatchObject({ planName: 'Básico', productName: 'GPTMaker' })
    expect(res.body.availablePlans.map((p: { id: number }) => p.id)).toEqual(
      expect.arrayContaining([501, 502]),
    )
    // O trial da instalação e a assinatura paga ficam no portal.
    expect(
      res.body.portalSubscriptions.some(
        (s: { gatewaySubscriptionId: string | null }) =>
          s.gatewaySubscriptionId === 'sub_B',
      ),
    ).toBe(true)
  })

  it('Stripe fora do ar: a página ainda traz o portal', async () => {
    const ctx = await setup()
    bitrixUser(ctx.h, 'tok-admin')
    stripeSubscription(ctx.h, {
      id: 'sub_B',
      installationId: ctx.installationId,
      customerId: 'cus_B',
    })
    await stripeEvent(ctx.h, {
      type: 'checkout.completed',
      sessionId: 'cs_1',
      mode: 'subscription',
      paid: true,
      metadata: {
        appCode: GPTMAKER,
        installationId: ctx.installationId,
        planId: 501,
        intent: 'subscribe',
      },
      gatewaySubscriptionId: 'sub_B',
      paymentIntentId: null,
      amountTotal: 9900,
    })
    ctx.h.gateway.customerError = new Error('stripe fora do ar')
    const token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
    const res = await http(ctx.h)
      .get(`${API(ctx.installationId)}/billing`)
      .set(bearer(token))
    expect(res.status).toBe(200)
    expect(res.body.customers.status).toBe('unavailable')
    expect(res.body.portalSubscriptions.length).toBeGreaterThan(0)
    expect(res.body.invoices).toEqual([])
  })
})

describe('placement: ações com auditoria', () => {
  it('conceder trial: 201 e auditoria com o ator do Bitrix', async () => {
    const ctx = await setup({}, { trialOnInstall: false })
    bitrixUser(ctx.h, 'tok-admin')
    const token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
    const res = await http(ctx.h)
      .post(`${API(ctx.installationId)}/trial`)
      .set(bearer(token))
      .send({})
    expect(res.status).toBe(201)
    expect(res.body).toEqual({
      subscriptionId: expect.any(Number),
      trialEndsAt: expect.any(String),
    })
    await flush()
    const row = auditRows(ctx.h).find(
      r => r.action === 'POST /placement/api/installations/:id/trial',
    )
    expect(row).toMatchObject({
      actor: 'bitrix:42',
      actorRole: 'operator',
      targetType: 'installation',
      targetId: String(ctx.installationId),
      statusCode: 201,
    })
    expect(row?.summary).toMatchObject({
      via: 'placement',
      userName: 'Ana Suporte',
    })
  })

  it('trial que não cabe: 409 TRIAL_ALREADY_USED, também auditado', async () => {
    const ctx = await setup({}, { trialOnInstall: false })
    bitrixUser(ctx.h, 'tok-admin')
    const token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
    const url = `${API(ctx.installationId)}/trial`
    await http(ctx.h).post(url).set(bearer(token)).send({})
    const again = await http(ctx.h).post(url).set(bearer(token)).send({})
    expect(again.status).toBe(409)
    expect(again.body.error.code).toBe('TRIAL_ALREADY_USED')
    await flush()
    const rows = auditRows(ctx.h).filter(
      r => r.action === 'POST /placement/api/installations/:id/trial',
    )
    expect(rows.map(r => r.statusCode)).toEqual([201, 409])
    expect(rows[1]?.errorCode).toBe('TRIAL_ALREADY_USED')
  })

  it('assinatura manual sem motivo: 400 REASON_REQUIRED e nada é gravado', async () => {
    const ctx = await setup({ PLATFORM_ENVIRONMENT: 'production' })
    bitrixUser(ctx.h, 'tok-admin')
    const token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
    const before = ctx.h.crm.items.get(1142)?.size ?? 0
    const res = await http(ctx.h)
      .post(`${API(ctx.installationId)}/subscriptions`)
      .set(bearer(token))
      .send({ planId: 501, kind: 'manual', periodEnd: '2027-09-01' })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('REASON_REQUIRED')
    expect(ctx.h.crm.items.get(1142)?.size ?? 0).toBe(before)
  })

  it('assinatura manual com motivo: 201, motivo e ator na auditoria', async () => {
    const ctx = await setup({ PLATFORM_ENVIRONMENT: 'production' })
    bitrixUser(ctx.h, 'tok-admin')
    const token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
    const res = await http(ctx.h)
      .post(`${API(ctx.installationId)}/subscriptions`)
      .set(bearer(token))
      .set('X-Admin-Reason', REASON)
      .send({ planId: 501, kind: 'manual', periodEnd: '2027-09-01' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ status: 'active', modality: 'manual' })
    await flush()
    const row = auditRows(ctx.h).find(
      r => r.action === 'POST /placement/api/installations/:id/subscriptions',
    )
    expect(row).toMatchObject({ actor: 'bitrix:42', statusCode: 201 })
    expect(row?.summary?.reason).toBe(REASON)
  })

  it('motivo com mais de 500 caracteres: 400 REASON_INVALID e nada é gravado', async () => {
    const ctx = await setup({ PLATFORM_ENVIRONMENT: 'production' })
    bitrixUser(ctx.h, 'tok-admin')
    const token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
    const before = ctx.h.crm.items.get(1142)?.size ?? 0
    const res = await http(ctx.h)
      .post(`${API(ctx.installationId)}/subscriptions`)
      .set(bearer(token))
      .set('X-Admin-Reason', 'a'.repeat(501))
      .send({ planId: 501, kind: 'manual', periodEnd: '2027-09-01' })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('REASON_INVALID')
    expect(ctx.h.crm.items.get(1142)?.size ?? 0).toBe(before)
  })

  it('renovar token: 200 sem expor o token', async () => {
    const ctx = await setup()
    bitrixUser(ctx.h, 'tok-admin')
    const token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
    const res = await http(ctx.h)
      .post(`${API(ctx.installationId)}/token/refresh`)
      .set(bearer(token))
      .send({})
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      expiresAt: expect.any(String),
      health: 'ok',
    })
    await flush()
    expect(
      auditRows(ctx.h).find(
        r => r.action === 'POST /placement/api/installations/:id/token/refresh',
      ),
    ).toMatchObject({ actor: 'bitrix:42', statusCode: 200 })
  })

  it('reenviar evento só da própria instalação', async () => {
    const ctx = await setup()
    bitrixUser(ctx.h, 'tok-admin')
    const token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
    const events = ctx.h.db.rows('outboxEvent') as Array<{
      eventId: string
      installationId: number
    }>
    const own = events.find(e => e.installationId === ctx.installationId)
    expect(own).toBeDefined()
    const ok = await http(ctx.h)
      .post(`${API(ctx.installationId)}/events/${own!.eventId}/resend`)
      .set(bearer(token))
      .send({})
    expect(ok.status).toBe(200)
    expect(ok.body).toEqual({ requeued: 1 })

    const foreign = await http(ctx.h)
      .post(
        `${API(ctx.installationId)}/events/00000000-0000-4000-8000-000000000000/resend`,
      )
      .set(bearer(token))
      .send({})
    expect(foreign.status).toBe(404)
    const invalid = await http(ctx.h)
      .post(`${API(ctx.installationId)}/events/nao-e-uuid/resend`)
      .set(bearer(token))
      .send({})
    expect(invalid.status).toBe(400)
  })

  it('a trilha do operador filtra por ator do Bitrix', async () => {
    const ctx = await setup()
    bitrixUser(ctx.h, 'tok-admin')
    const token = await openPage(ctx.h, 'tok-admin', ctx.spaItemId)
    await http(ctx.h)
      .post(`${API(ctx.installationId)}/trial`)
      .set(bearer(token))
      .send({})
    await flush()
    const res = await http(ctx.h)
      .get('/admin/audit?actor=bitrix:42')
      .set({ Authorization: 'Bearer admin-token' })
    expect(res.status).toBe(200)
    expect(res.body.items.length).toBeGreaterThan(0)
    expect(
      res.body.items.every((i: { actor: string }) => i.actor === 'bitrix:42'),
    ).toBe(true)
  })
})

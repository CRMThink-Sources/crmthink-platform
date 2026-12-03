import { describe, expect, it } from 'vitest'
import { http } from '@/test/app'
import { stripeEvent, stripeSubscription } from '@/test/billing-helpers'
import { GPTMAKER, type Harness } from '@/test/harness'
import {
  loadPlacementPage,
  until,
  type FakeFetch,
  type FakeNode,
} from '@/test/placement-page-dom'
import { PLACEMENT_JS } from './http/placement-assets'
import { bitrixUser, placementPost, setup } from './test-support'

/** Abre a aba como o Bitrix e executa o script da página contra o app de verdade. */
async function openUi(
  h: Harness,
  spaItemId: number,
  options: { onFetch?: (url: string, method: string) => void } = {},
) {
  const page = await http(h)
    .post('/placement/installation')
    .type('form')
    .send(placementPost('tok-admin', spaItemId))
  expect(page.status).toBe(200)
  const fetchImpl: FakeFetch = async (url, init) => {
    const method = (init.method ?? 'GET').toLowerCase() as 'get' | 'post'
    options.onFetch?.(url, method)
    let req = http(h)[method](url)
    for (const [name, value] of Object.entries(init.headers ?? {}))
      req = req.set(name, value)
    const res = await (init.body === undefined
      ? req
      : req.send(JSON.parse(init.body)))
    return { status: res.status, ok: res.status < 400, body: res.body }
  }
  return loadPlacementPage(page.text, PLACEMENT_JS, fetchImpl)
}

const textOf = (node: FakeNode) => node.textContent

async function withDuplicateCustomer() {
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
  ctx.h.gateway.addCustomer('cus_A')
  ctx.h.gateway.addCustomer('cus_B', { duplicateOf: 'cus_A' })
  ctx.h.gateway.customerBilling.set('cus_A', {
    subscriptions: [],
    invoices: [],
    charges: [
      {
        id: 'ch_pack',
        amount: 4900,
        amountRefunded: 1000,
        currency: 'brl',
        paid: true,
        description: 'Pacote 1000',
        invoiceId: null,
        createdAt: new Date('2026-09-02T00:00:00Z'),
      },
    ],
  })
  return ctx
}

describe('placement: o script da página', () => {
  it('renderiza instalação, aviso de duplicidade e compras do cliente original', async () => {
    const ctx = await withDuplicateCustomer()
    const { app } = await openUi(ctx.h, ctx.spaItemId)
    await until(() => textOf(app).includes('Compras e cobranças'))
    const text = textOf(app)
    expect(text).toContain(`GPTMaker`)
    expect(text).toContain('Cliente duplicado no Stripe')
    expect(text).toContain('Original: cus_A')
    expect(text).toContain('duplicata de cus_A')
    expect(text).toContain('Pacote 1000')
    expect(text).toContain('Assinaturas do portal')
    expect(text).toContain('Eventos recentes')
  })

  it('mostra o nome do plano e nomeia eventos e situações em português', async () => {
    const ctx = await withDuplicateCustomer()
    const { app } = await openUi(ctx.h, ctx.spaItemId)
    await until(() => textOf(app).includes('Eventos recentes'))
    const text = textOf(app)
    expect(text).toContain('GPTMaker · Básico')
    expect(text).not.toContain('Plano #501')
    expect(text).toContain('Assinatura ativada')
    expect(text).toContain('Aguardando envio')
    expect(text).toContain('Evento enviado ao app')
  })

  it('criar assinatura pede confirmação e só então chama a API', async () => {
    const ctx = await setup({ PLATFORM_ENVIRONMENT: 'production' })
    bitrixUser(ctx.h, 'tok-admin')
    const calls: string[] = []
    const { app } = await openUi(ctx.h, ctx.spaItemId, {
      onFetch: (url, method) => calls.push(`${method} ${url}`),
    })
    await until(() => textOf(app).includes('Criar assinatura'))
    const reason = app.find(
      node => node.tagName === 'input' && node.getAttribute('type') === 'text',
    )[0] as FakeNode
    reason.value = 'contrato assinado'
    const plan = app.find(node => node.tagName === 'select')[0] as FakeNode
    expect(textOf(plan)).toContain('GPTMaker · Básico')
    const before = calls.length
    app.findByText('button', 'Criar assinatura').click()
    await until(() => textOf(app).includes('Confirmar criação'))
    expect(calls.length).toBe(before)
    app.findByText('button', 'Confirmar criação').click()
    await until(() => textOf(app).includes('criada'))
    expect(
      calls.some(c => c.startsWith('post ') && c.endsWith('/subscriptions')),
    ).toBe(true)
  })

  it('organiza a tela em abas e troca de aba ao clicar', async () => {
    const ctx = await withDuplicateCustomer()
    const { app } = await openUi(ctx.h, ctx.spaItemId)
    await until(() => textOf(app).includes('Eventos recentes'))
    const tab = (name: string) =>
      app.find(
        node =>
          node.tagName === 'button' &&
          node.className.startsWith('tab') &&
          textOf(node).startsWith(name),
      )[0] as FakeNode
    expect(tab('Resumo').className).toBe('tab active')
    expect(tab('Assinaturas').className).toBe('tab')
    expect(textOf(tab('Assinaturas'))).toContain('2')
    tab('Eventos').click()
    expect(tab('Eventos').className).toBe('tab active')
    expect(tab('Resumo').className).toBe('tab')
    // O aviso de duplicidade fica fora das abas: sempre visível.
    expect(textOf(app)).toContain('Cliente duplicado no Stripe')
  })

  it('mostra aviso quando o Stripe está fora do ar', async () => {
    const ctx = await withDuplicateCustomer()
    ctx.h.gateway.customerError = new Error('stripe fora do ar')
    const { app } = await openUi(ctx.h, ctx.spaItemId)
    await until(() => textOf(app).includes('Assinaturas do portal'))
    expect(textOf(app)).toContain('não puderam ser carregados')
  })

  it('link para o Stripe só com https e abre em nova aba sem opener', async () => {
    const ctx = await withDuplicateCustomer()
    const { app } = await openUi(ctx.h, ctx.spaItemId)
    await until(() => textOf(app).includes('Clientes no Stripe'))
    const links = app.find(node => node.tagName === 'a')
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\//)
      expect(link.getAttribute('rel')).toContain('noopener')
    }
  })

  it('conceder trial pelo botão chama a API e mostra o resultado', async () => {
    const ctx = await setup({}, { trialOnInstall: false })
    bitrixUser(ctx.h, 'tok-admin')
    const calls: string[] = []
    const { app } = await openUi(ctx.h, ctx.spaItemId, {
      onFetch: (url, method) => calls.push(`${method} ${url}`),
    })
    await until(() => textOf(app).includes('Ações'))
    app.findByText('button', 'Conceder trial').click()
    await until(() => textOf(app).includes('Trial concedido até'))
    expect(
      calls.some(c => c.endsWith(`/installations/${ctx.installationId}/trial`)),
    ).toBe(true)
    expect(ctx.h.db.rows('adminAuditLog').length).toBeGreaterThan(0)
  })

  it('erro da API aparece com o código (trial já usado)', async () => {
    const ctx = await setup()
    bitrixUser(ctx.h, 'tok-admin')
    const { app } = await openUi(ctx.h, ctx.spaItemId)
    await until(() => textOf(app).includes('Ações'))
    app.findByText('button', 'Conceder trial').click()
    await until(() => textOf(app).includes('TRIAL_ALREADY_USED'))
  })

  it('criar assinatura sem motivo avisa antes de chamar a API', async () => {
    const ctx = await setup({ PLATFORM_ENVIRONMENT: 'production' })
    bitrixUser(ctx.h, 'tok-admin')
    const calls: string[] = []
    const { app } = await openUi(ctx.h, ctx.spaItemId, {
      onFetch: (url, method) => calls.push(`${method} ${url}`),
    })
    await until(() => textOf(app).includes('Criar assinatura'))
    const before = calls.length
    app.findByText('button', 'Criar assinatura').click()
    await until(() => textOf(app).includes('Informe o motivo'))
    expect(calls.length).toBe(before)
  })

  it('sessão expirada: avisa para reabrir a aba e trava os botões', async () => {
    const ctx = await setup()
    bitrixUser(ctx.h, 'tok-admin')
    const { app } = await openUi(ctx.h, ctx.spaItemId)
    await until(() => textOf(app).includes('Ações'))
    ctx.h.clock.advance(11 * 60_000)
    app.findByText('button', 'Conceder trial').click()
    await until(() => textOf(app).includes('Sessão expirada'))
    await until(() => app.findByText('button', 'Conceder trial').disabled)
  })
})

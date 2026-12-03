import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryJsonCache } from '@/shared/infra/cache'
import { FakeClock, FakeGateway } from '@/test/fakes'
import type { Subscription } from './domain/entities'
import type { SubscriptionRepository } from './infra/spa/subscription-repository'
import { UnifiedBillingView } from './application/unified-billing'
import { UnifiedCustomerService } from './application/unified-customer'

const SPA_ITEM = 500

function sub(id: number, gatewaySubscriptionId: string | null): Subscription {
  return {
    id,
    title: `sub ${id}`,
    installationSpaItemId: SPA_ITEM,
    planId: 1,
    status: 'active',
    modality: 'stripe',
    periodStart: new Date('2026-01-01T00:00:00Z'),
    periodEnd: new Date('2026-02-01T00:00:00Z'),
    canceledAt: null,
    gatewaySubscriptionId,
    cancelAtPeriodEnd: false,
    environment: 'homolog',
    versionMarker: null,
  } as unknown as Subscription
}

describe('visão de cobrança do cliente unificado', () => {
  let gateway: FakeGateway
  let local: Subscription[]
  let view: UnifiedBillingView

  beforeEach(() => {
    gateway = new FakeGateway()
    local = []
    const repository = {
      listByInstallation: async () => structuredClone(local),
    } as unknown as SubscriptionRepository
    view = new UnifiedBillingView(
      repository,
      gateway,
      new UnifiedCustomerService(
        gateway,
        new MemoryJsonCache(),
        new FakeClock(),
      ),
    )
  })

  function stripeSub(id: string, customerId: string) {
    gateway.subscriptions.set(id, {
      id,
      customerId,
      status: 'active',
      rawStatus: 'active',
      periodStart: new Date('2026-01-01T00:00:00Z'),
      periodEnd: new Date('2026-02-01T00:00:00Z'),
      cancelAtPeriodEnd: false,
      items: [],
      metadata: null,
    })
  }

  it('junta assinatura de um cliente e compra do outro, com a origem', async () => {
    local = [sub(10, 'sub_B')]
    stripeSub('sub_B', 'cus_B')
    gateway.addCustomer('cus_A')
    gateway.addCustomer('cus_B', { duplicateOf: 'cus_A' })
    gateway.customerBilling.set('cus_B', {
      subscriptions: [
        {
          id: 'sub_B',
          rawStatus: 'active',
          periodEnd: null,
          cancelAtPeriodEnd: false,
        },
      ],
      invoices: [],
      charges: [],
    })
    gateway.customerBilling.set('cus_A', {
      subscriptions: [],
      invoices: [],
      charges: [
        {
          id: 'ch_1',
          amount: 5000,
          amountRefunded: 1000,
          currency: 'brl',
          paid: true,
          description: 'Pacote',
          invoiceId: null,
          createdAt: new Date('2026-01-15T00:00:00Z'),
        },
      ],
    })

    const result = await view.forInstallation(SPA_ITEM)
    expect(result.stripe.status).toBe('ok')
    if (result.stripe.status !== 'ok') return
    expect(result.stripe.subscriptions).toMatchObject([
      { id: 'sub_B', customerId: 'cus_B' },
    ])
    expect(result.stripe.charges).toMatchObject([
      { id: 'ch_1', customerId: 'cus_A', amountRefunded: 1000 },
    ])
    expect(result.stripe.customers.originalId).toBe('cus_A')
  })

  it('só lê: nenhuma escrita no gateway', async () => {
    local = [sub(10, 'sub_B')]
    stripeSub('sub_B', 'cus_B')
    gateway.addCustomer('cus_B')
    await view.forInstallation(SPA_ITEM)
    expect(gateway.checkouts).toEqual([])
    expect(gateway.quantities).toEqual([])
    expect(gateway.upgrades).toEqual([])
    expect(gateway.downgrades).toEqual([])
  })

  it('instalação sem assinatura no Stripe (ex.: trial): no_customer', async () => {
    local = [sub(10, null)]
    const result = await view.forInstallation(SPA_ITEM)
    expect(result.stripe).toEqual({ status: 'no_customer' })
    expect(result.localSubscriptions).toHaveLength(1)
  })

  it('Stripe fora do ar: devolve o local e marca unavailable', async () => {
    local = [sub(10, 'sub_B')]
    stripeSub('sub_B', 'cus_B')
    gateway.addCustomer('cus_B')
    gateway.customerError = new Error('stripe fora do ar')
    const result = await view.forInstallation(SPA_ITEM)
    expect(result.stripe).toEqual({ status: 'unavailable' })
    expect(result.localSubscriptions).toHaveLength(1)
  })

  it('usa a assinatura mais recente que o Stripe ainda conhece', async () => {
    local = [sub(11, 'sub_gone'), sub(10, 'sub_old')]
    stripeSub('sub_old', 'cus_old')
    gateway.addCustomer('cus_old')
    const result = await view.forInstallation(SPA_ITEM)
    expect(result.stripe.status).toBe('ok')
  })
})

import type {
  GatewayCustomerCharge,
  GatewayCustomerInvoice,
  GatewayCustomerSubscription,
  PaymentGateway,
} from '../ports/payment-gateway'
import type { Subscription } from '../domain/entities'
import type { SubscriptionRepository } from '../infra/spa/subscription-repository'
import type {
  UnifiedCustomerService,
  UnifiedCustomerSet,
} from './unified-customer'

/** Cada registro do gateway vem com o cliente de onde saiu. */
type FromCustomer<T> = T & { customerId: string }

export type UnifiedBilling = {
  /** Assinaturas do SPA 1142 da instalação (fonte comercial), da mais nova para a mais antiga. */
  localSubscriptions: Subscription[]
  stripe:
    | {
        /**
         * `no_customer`: nenhuma assinatura da instalação passou pelo Stripe;
         * `unavailable`: o Stripe falhou ou limitou as chamadas (mostrar só o local).
         */
        status: 'no_customer' | 'unavailable'
      }
    | {
        status: 'ok'
        customers: UnifiedCustomerSet
        subscriptions: Array<FromCustomer<GatewayCustomerSubscription>>
        invoices: Array<FromCustomer<GatewayCustomerInvoice>>
        /** Compras avulsas e cobranças de fatura; `amountRefunded > 0` indica reembolso. */
        charges: Array<FromCustomer<GatewayCustomerCharge>>
      }
}

/**
 * Visão de cobrança da instalação sobre o cliente unificado: assinaturas, faturas,
 * compras e reembolsos de **todos** os clientes do conjunto. Só leitura.
 */
export class UnifiedBillingView {
  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly gateway: PaymentGateway,
    private readonly customers: UnifiedCustomerService,
  ) {}

  async forInstallation(spaItemId: number): Promise<UnifiedBilling> {
    const local = (await this.subscriptions.listByInstallation(spaItemId)).sort(
      (a, b) => b.id - a.id,
    )
    const candidates = local.filter(s => s.gatewaySubscriptionId)
    if (candidates.length === 0) {
      return { localSubscriptions: local, stripe: { status: 'no_customer' } }
    }
    try {
      const seedId = await this.seedCustomerId(candidates)
      if (!seedId) {
        return { localSubscriptions: local, stripe: { status: 'unavailable' } }
      }
      const set = await this.customers.resolve(seedId)
      const billing = await Promise.all(
        set.customers.map(async customer => ({
          customerId: customer.id,
          billing: await this.gateway.listCustomerBilling(customer.id),
        })),
      )
      const tag = <T>(pick: (b: (typeof billing)[number]['billing']) => T[]) =>
        billing.flatMap(({ customerId, billing: b }) =>
          pick(b).map(item => ({ ...item, customerId })),
        )
      return {
        localSubscriptions: local,
        stripe: {
          status: 'ok',
          customers: set,
          subscriptions: tag(b => b.subscriptions),
          invoices: tag(b => b.invoices).sort(
            (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
          ),
          charges: tag(b => b.charges).sort(
            (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
          ),
        },
      }
    } catch {
      return { localSubscriptions: local, stripe: { status: 'unavailable' } }
    }
  }

  /** Cliente da assinatura mais recente que o Stripe ainda conhece. */
  private async seedCustomerId(
    candidates: Subscription[],
  ): Promise<string | null> {
    let lastError: Error | null = null
    for (const subscription of candidates) {
      try {
        const state = await this.gateway.readSubscription(
          subscription.gatewaySubscriptionId as string,
        )
        if (state.customerId) return state.customerId
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error))
      }
    }
    if (lastError) throw lastError
    return null
  }
}

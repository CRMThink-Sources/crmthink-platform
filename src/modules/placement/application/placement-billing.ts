import { notFound } from '@/shared/http/errors'
import type { InstallationDirectory } from '@/modules/installations/ports'
import type { UnifiedBillingView } from '@/modules/billing/application/unified-billing'

/** Dados de cobrança da aba: SPA 1142 + Stripe do cliente unificado, só leitura. */
export type PlacementBillingResponse = {
  customers: {
    /** `no_customer`: nenhuma assinatura passou pelo Stripe; `unavailable`: Stripe falhou. */
    status: 'ok' | 'no_customer' | 'unavailable'
    readAt: string | null
    originalId: string | null
    warnings: string[]
    items: Array<{
      id: string
      email: string | null
      name: string | null
      duplicateOf: string | null
      isSeed: boolean
      dashboardUrl: string
    }>
  }
  /** Assinaturas do SPA 1142 (fonte comercial), da mais nova para a mais antiga. */
  portalSubscriptions: Array<{
    id: number
    status: string
    modality: string
    planId: number
    periodStart: string
    periodEnd: string
    cancelAtPeriodEnd: boolean
    gatewaySubscriptionId: string | null
  }>
  stripeSubscriptions: Array<{
    id: string
    customerId: string
    status: string
    periodEnd: string | null
    cancelAtPeriodEnd: boolean
  }>
  invoices: Array<{
    id: string
    customerId: string
    number: string | null
    status: string | null
    amountPaid: number
    currency: string
    createdAt: string
    hostedUrl: string | null
  }>
  /** Compras avulsas e cobranças de fatura; `amountRefunded > 0` indica reembolso. */
  charges: Array<{
    id: string
    customerId: string
    amount: number
    amountRefunded: number
    currency: string
    paid: boolean
    description: string | null
    invoiceId: string | null
    createdAt: string
  }>
}

export class PlacementBilling {
  constructor(
    private readonly installations: InstallationDirectory,
    private readonly view: UnifiedBillingView,
    /** `https://dashboard.stripe.com` (produção) ou `.../test` (homologação). */
    private readonly dashboardBase: string,
  ) {}

  async forInstallation(
    installationId: number,
  ): Promise<PlacementBillingResponse> {
    const installation = await this.installations.get(installationId)
    if (!installation || installation.spaItemId === null)
      throw notFound('INSTALLATION_NOT_FOUND')
    const { localSubscriptions, stripe } = await this.view.forInstallation(
      installation.spaItemId,
    )
    const portalSubscriptions = localSubscriptions.map(s => ({
      id: s.id,
      status: s.status,
      modality: s.modality,
      planId: s.planId,
      periodStart: s.periodStart.toISOString(),
      periodEnd: s.periodEnd.toISOString(),
      cancelAtPeriodEnd: s.cancelAtPeriodEnd,
      gatewaySubscriptionId: s.gatewaySubscriptionId,
    }))
    if (stripe.status !== 'ok') {
      return {
        customers: {
          status: stripe.status,
          readAt: null,
          originalId: null,
          warnings: [],
          items: [],
        },
        portalSubscriptions,
        stripeSubscriptions: [],
        invoices: [],
        charges: [],
      }
    }
    return {
      customers: {
        status: 'ok',
        readAt: stripe.customers.readAt,
        originalId: stripe.customers.originalId,
        warnings: stripe.customers.warnings,
        items: stripe.customers.customers.map(customer => ({
          ...customer,
          dashboardUrl: `${this.dashboardBase}/customers/${encodeURIComponent(customer.id)}`,
        })),
      },
      portalSubscriptions,
      stripeSubscriptions: stripe.subscriptions.map(s => ({
        id: s.id,
        customerId: s.customerId,
        status: s.rawStatus,
        periodEnd: s.periodEnd?.toISOString() ?? null,
        cancelAtPeriodEnd: s.cancelAtPeriodEnd,
      })),
      invoices: stripe.invoices.map(i => ({
        id: i.id,
        customerId: i.customerId,
        number: i.number,
        status: i.status,
        amountPaid: i.amountPaid,
        currency: i.currency,
        createdAt: i.createdAt.toISOString(),
        hostedUrl: i.hostedUrl,
      })),
      charges: stripe.charges.map(c => ({
        id: c.id,
        customerId: c.customerId,
        amount: c.amount,
        amountRefunded: c.amountRefunded,
        currency: c.currency,
        paid: c.paid,
        description: c.description,
        invoiceId: c.invoiceId,
        createdAt: c.createdAt.toISOString(),
      })),
    }
  }
}

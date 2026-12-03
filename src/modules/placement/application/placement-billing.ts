import { notFound } from '@/shared/http/errors'
import type { InstallationDirectory } from '@/modules/installations/ports'
import type { UnifiedBillingView } from '@/modules/billing/application/unified-billing'
import type {
  PlanCatalog,
  PlanResponse,
} from '@/modules/billing/application/plan-catalog'
import type { CatalogRepository } from '@/modules/billing/infra/spa/catalog-repository'
import type { AppRegistry } from '@/modules/registry/app-registry'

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
    /** Nome do plano no catálogo (SPA 1138); nulo se o plano não existe mais. */
    planName: string | null
    productName: string | null
    periodStart: string
    periodEnd: string
    cancelAtPeriodEnd: boolean
    gatewaySubscriptionId: string | null
  }>
  /** Planos ativos do app da instalação, para o formulário de nova assinatura. */
  availablePlans: PlanResponse[]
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
    private readonly catalog: CatalogRepository,
    private readonly plans: PlanCatalog,
    private readonly registry: AppRegistry,
  ) {}

  /** Planos que o app oferece; falha de catálogo não derruba a aba. */
  private async availablePlans(appCode: string): Promise<PlanResponse[]> {
    try {
      const app = await this.registry.get(appCode)
      return app ? await this.plans.listForApp(app) : []
    } catch {
      return []
    }
  }

  private async planLabels(
    ids: number[],
  ): Promise<Map<number, { plan: string; product: string | null }>> {
    const labels = new Map<number, { plan: string; product: string | null }>()
    for (const id of new Set(ids)) {
      try {
        const plan = await this.catalog.getPlan(id)
        if (!plan) continue
        const product = await this.catalog.getProduct(plan.productId)
        labels.set(id, { plan: plan.name, product: product?.name ?? null })
      } catch {
        // Catálogo fora do ar: a aba mostra só o id.
      }
    }
    return labels
  }

  async forInstallation(
    installationId: number,
  ): Promise<PlacementBillingResponse> {
    const installation = await this.installations.get(installationId)
    if (!installation || installation.spaItemId === null)
      throw notFound('INSTALLATION_NOT_FOUND')
    const { localSubscriptions, stripe } = await this.view.forInstallation(
      installation.spaItemId,
    )
    const labels = await this.planLabels(localSubscriptions.map(s => s.planId))
    const availablePlans = await this.availablePlans(installation.appCode)
    const portalSubscriptions = localSubscriptions.map(s => ({
      id: s.id,
      status: s.status,
      modality: s.modality,
      planId: s.planId,
      planName: labels.get(s.planId)?.plan ?? null,
      productName: labels.get(s.planId)?.product ?? null,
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
        availablePlans,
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
      availablePlans,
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

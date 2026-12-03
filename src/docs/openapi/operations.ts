import z from 'zod'
import {
  installRequestSchema,
  retryRequestSchema,
} from '@/modules/installations/application/install-service'
import { sessionRequestSchema } from '@/modules/installations/application/session-service'
import { bitrixAppEventSchema } from '@/modules/installations/application/bitrix-app-events'
import { refreshSchema } from '@/modules/installations/http/routes'
import { checkoutRequestSchema } from '@/modules/billing/application/checkout-service'
import {
  changePlanSchema,
  portalRequestSchema,
} from '@/modules/billing/application/subscription-queries'
import {
  createItemSchema,
  updateItemSchema,
} from '@/modules/billing/application/items-service'
import { spaEventSchema } from '@/modules/billing/application/spa-events'
import { createManualSubscriptionSchema } from '@/modules/billing/application/manual-subscription-service'
import { paymentNoticeSchema } from '@/modules/billing/application/payment-notice-service'
import {
  createWebhookEndpointSchema,
  updateWebhookEndpointSchema,
} from '@/modules/events/webhook-endpoints'
import { resendDeadSchema } from '@/modules/backoffice/http/webhook-endpoint-routes'
import { trialRequestSchema } from '@/modules/billing/application/trial-service'
import { placementOpenSchema } from '@/modules/placement/application/placement-auth'
import {
  createAppSchema,
  updateAppSchema,
} from '@/modules/registry/app-registry'
import {
  resendSchema,
  rotateSigningKeySchema,
} from '@/modules/registry/http/admin-routes'
import {
  planPatchSchema,
  planSchema,
  productPatchSchema,
  productSchema,
} from '@/modules/billing/http/admin-catalog-routes'
import {
  createPaymentIntegrationSchema,
  updatePaymentIntegrationSchema,
} from '@/modules/billing/http/admin-payment-integration-routes'
import { loginSchema, totpSchema } from '@/modules/backoffice/application/login'
import {
  changePasswordSchema,
  createOperatorSchema,
  updateOperatorSchema,
} from '@/modules/backoffice/application/operators'
import type { ErrorCode } from '../errors'
import * as r from './responses'

/**
 * Registro de todas as rotas HTTP da plataforma. Toda rota montada em `createApp`
 * precisa de uma entrada aqui (e vice-versa) — `openapi.test.ts` compara os dois.
 */

export type HttpMethod = 'get' | 'post' | 'patch' | 'delete'

export type Tag =
  | 'Instalação'
  | 'Sessão'
  | 'Tokens'
  | 'Cobrança'
  | 'Webhooks recebidos'
  | 'Infraestrutura'
  | 'Operador'

/** `admin`: sessão do backoffice (`adminSession`) ou token de script (`adminToken`). */
export type Security =
  | 'appApiKey'
  | 'admin'
  | 'placementSession'
  | 'stripeSignature'
  | 'paymentIntegrationKey'
  | 'none'

/** Schema com nome de componente (`#/components/schemas/<id>`). */
export type Named = { id: string; schema: z.ZodType }
const named = (id: string, schema: z.ZodType): Named => ({ id, schema })

export type ContentType =
  | 'application/json'
  | 'application/x-www-form-urlencoded'
  | 'application/octet-stream'
  | 'text/html'
  | 'text/css'
  | 'application/javascript'
  | 'text/plain'

export type ResponseDoc = {
  description: string
  schema?: Named
  contentType?: ContentType
}

export type QueryParam = {
  name: string
  description: string
  required?: boolean
  type?: 'string' | 'integer'
  enum?: string[]
}

export type Operation = {
  method: HttpMethod
  /** Formato OpenAPI (`/v1/installations/{id}`). */
  path: string
  operationId: string
  tag: Tag
  summary: string
  description?: string
  security: Security
  pathParams?: Record<string, string>
  query?: QueryParam[]
  body?: {
    schema: Named
    contentType?: ContentType
    required?: boolean
    description?: string
  }
  responses: Record<number, ResponseDoc>
  /** Códigos que a operação devolve; `[código, status]` quando difere do catálogo. */
  errors?: Array<ErrorCode | [ErrorCode, number]>
}

// Schemas de entrada com nome de componente.
const req = {
  install: named('InstallRequest', installRequestSchema),
  retry: named('InstallRetryRequest', retryRequestSchema),
  session: named('SessionRequest', sessionRequestSchema),
  bitrixEvent: named('BitrixAppEvent', bitrixAppEventSchema),
  refresh: named('TokenRefreshRequest', refreshSchema),
  checkout: named('CheckoutRequest', checkoutRequestSchema),
  portal: named('BillingPortalRequest', portalRequestSchema),
  changePlan: named('ChangePlanRequest', changePlanSchema),
  createItem: named('CreateItemRequest', createItemSchema),
  updateItem: named('UpdateItemRequest', updateItemSchema),
  spaEvent: named('SpaEvent', spaEventSchema),
  trialRequest: named('TrialRequest', trialRequestSchema),
  placementOpen: named('PlacementOpenRequest', placementOpenSchema),
  paymentNotice: named('PaymentNotice', paymentNoticeSchema),
  createWebhookEndpoint: named(
    'CreateWebhookEndpointRequest',
    createWebhookEndpointSchema,
  ),
  updateWebhookEndpoint: named(
    'UpdateWebhookEndpointRequest',
    updateWebhookEndpointSchema,
  ),
  resendDead: named('ResendDeadDeliveriesRequest', resendDeadSchema),
  createPaymentIntegration: named(
    'CreatePaymentIntegrationRequest',
    createPaymentIntegrationSchema,
  ),
  updatePaymentIntegration: named(
    'UpdatePaymentIntegrationRequest',
    updatePaymentIntegrationSchema,
  ),
  createManualSubscription: named(
    'CreateManualSubscription',
    createManualSubscriptionSchema,
  ),
  stripeEvent: named(
    'StripeEvent',
    z
      .record(z.string(), z.unknown())
      .describe('Evento Stripe, corpo cru assinado'),
  ),
  createApp: named('CreateAppRequest', createAppSchema),
  updateApp: named('UpdateAppRequest', updateAppSchema),
  resend: named('ResendEventsRequest', resendSchema),
  rotateSigningKey: named('RotateSigningKeyRequest', rotateSigningKeySchema),
  login: named('OperatorLoginRequest', loginSchema),
  totp: named('OperatorTotpRequest', totpSchema),
  changePassword: named('ChangePasswordRequest', changePasswordSchema),
  createOperator: named('CreateOperatorRequest', createOperatorSchema),
  updateOperator: named('UpdateOperatorRequest', updateOperatorSchema),
  catalogProduct: named('CatalogProductRequest', productSchema),
  catalogProductPatch: named('CatalogProductPatchRequest', productPatchSchema),
  catalogPlan: named('CatalogPlanRequest', planSchema),
  catalogPlanPatch: named('CatalogPlanPatchRequest', planPatchSchema),
}

// Schemas de resposta com nome de componente.
const res = {
  health: named('Health', r.healthSchema),
  readiness: named('Readiness', r.readinessSchema),
  installOutcome: named('InstallOutcome', r.installOutcomeSchema),
  bitrixEventResult: named('BitrixAppEventResult', r.bitrixEventResultSchema),
  jwks: named('Jwks', r.jwksSchema),
  session: named('Session', r.sessionSchema),
  installation: named('Installation', r.installationSchema),
  installationList: named('InstallationList', r.installationListSchema),
  token: named('Token', r.tokenSchema),
  planList: named('PlanList', r.planListSchema),
  subscription: named('CurrentSubscription', r.currentSubscriptionSchema),
  checkout: named('CheckoutSession', r.checkoutSessionSchema),
  portal: named('BillingPortalSession', r.billingPortalSchema),
  changePlan: named('ChangePlanResult', r.changePlanResultSchema),
  item: named('SubscriptionItem', r.itemSchema),
  itemList: named('SubscriptionItemList', r.itemListSchema),
  stripeResult: named('StripeWebhookResult', r.stripeWebhookResultSchema),
  spaResult: named('SpaEventResult', r.spaEventResultSchema),
  app: named('App', r.appSchema),
  appList: named('AppList', r.appListSchema),
  appCreated: named('AppCreated', r.appCreatedSchema),
  apiKeyRotated: named('ApiKeyRotated', r.apiKeyRotatedSchema),
  webhookSecretRevealed: named(
    'WebhookSecretRevealed',
    r.webhookSecretRevealedSchema,
  ),
  webhookSecretRotated: named(
    'WebhookSecretRotated',
    r.webhookSecretRotatedSchema,
  ),
  trialStarted: named('TrialStarted', r.trialStartedSchema),
  webhookEndpoint: named('WebhookEndpoint', r.webhookEndpointSchema),
  webhookEndpointList: named(
    'WebhookEndpointList',
    r.webhookEndpointListSchema,
  ),
  webhookEndpointCreated: named(
    'WebhookEndpointCreated',
    r.webhookEndpointCreatedSchema,
  ),
  webhookEndpointSecretRotated: named(
    'WebhookEndpointSecretRotated',
    r.webhookEndpointSecretRotatedSchema,
  ),
  webhookDeliveryList: named(
    'WebhookDeliveryList',
    r.webhookDeliveryListSchema,
  ),
  webhookDeliveryResend: named(
    'WebhookDeliveryResend',
    r.webhookDeliveryResendSchema,
  ),
  webhookResendDeadResult: named(
    'WebhookResendDeadResult',
    r.webhookResendDeadResultSchema,
  ),
  paymentNoticeResult: named(
    'PaymentNoticeResult',
    r.paymentNoticeResultSchema,
  ),
  paymentIntegration: named('PaymentIntegration', r.paymentIntegrationSchema),
  paymentIntegrationList: named(
    'PaymentIntegrationList',
    r.paymentIntegrationListSchema,
  ),
  paymentIntegrationKey: named(
    'PaymentIntegrationKey',
    r.paymentIntegrationKeySchema,
  ),
  manualSubscriptionCreated: named(
    'ManualSubscriptionCreated',
    r.manualSubscriptionCreatedSchema,
  ),
  attempts: named('InstallAttemptList', r.installAttemptListSchema),
  outboxEvents: named('OutboxEventList', r.outboxEventListSchema),
  stripeEvents: named('StripeEventList', r.stripeEventListSchema),
  resend: named('ResendResult', r.resendResultSchema),
  tokenRefreshed: named('InstallationTokenRefreshed', r.tokenRefreshedSchema),
  signingKey: named('SigningKeyRotated', r.signingKeyRotatedSchema),
  sweep: named('SweepResult', r.sweepResultSchema),
  operator: named('Operator', r.operatorSchema),
  operatorList: named('OperatorList', r.operatorListSchema),
  issuedAccess: named('IssuedOperatorAccess', r.issuedAccessSchema),
  loginStep: named('OperatorLoginStep', r.loginStepSchema),
  totpResult: named('OperatorTotpResult', r.totpResultSchema),
  whoAmI: named('WhoAmI', r.whoAmISchema),
  passwordChanged: named('PasswordChanged', r.passwordChangedSchema),
  stripeEvent: named('StripeEventDetail', r.stripeEventDetailSchema),
  auditPage: named('AuditPage', r.auditPageSchema),
  overview: named('Overview', r.overviewSchema),
  adminInstallations: named(
    'AdminInstallationPage',
    r.adminInstallationPageSchema,
  ),
  adminInstallation: named(
    'AdminInstallation',
    r.adminInstallationDetailSchema,
  ),
  timeline: named('InstallationTimeline', r.timelinePageSchema),
  placementBilling: named('PlacementBilling', r.placementBillingSchema),
  placementEventResend: named(
    'PlacementEventResend',
    r.placementEventResendSchema,
  ),
  catalogView: named('CatalogView', r.catalogViewSchema),
  catalogProduct: named('CatalogProduct', r.catalogProductSchema),
  catalogPlan: named('CatalogPlan', r.catalogPlanSchema),
  productUsage: named('ProductUsage', r.productUsageSchema),
  planUsage: named('PlanUsage', r.planUsageSchema),
}

const json = (description: string, schema: Named): ResponseDoc => ({
  description,
  schema,
})

const BITRIX_TOKEN_ERRORS: ErrorCode[] = [
  'BITRIX_TOKEN_REJECTED',
  'TOKEN_APP_MISMATCH',
  'BITRIX_UNAVAILABLE',
]

const installationId = { id: 'Id da instalação (`installationId`)' }

const PAGE_QUERY: QueryParam[] = [
  {
    name: 'limit',
    description: 'Itens por página (1 a 200, padrão 50)',
    type: 'integer',
  },
  { name: 'cursor', description: '`nextCursor` da página anterior' },
]
const PERIOD_QUERY: QueryParam[] = [
  { name: 'from', description: 'Início (ISO 8601 ou `AAAA-MM-DD`)' },
  {
    name: 'to',
    description: 'Fim (ISO 8601, ou `AAAA-MM-DD` incluindo o dia inteiro)',
  },
]
const subscriptionId = { id: 'Id da assinatura (`subscriptionId`)' }

export const OPERATIONS: Operation[] = [
  // Infraestrutura
  {
    method: 'get',
    path: '/health',
    operationId: 'health',
    tag: 'Infraestrutura',
    summary: 'Processo no ar (liveness)',
    security: 'none',
    responses: {
      200: json('Sempre `ok` enquanto o processo responde', res.health),
    },
  },
  {
    method: 'get',
    path: '/health/ready',
    operationId: 'readiness',
    tag: 'Infraestrutura',
    summary: 'Pronto para tráfego (readiness)',
    description:
      'Confere banco, Redis, chave de assinatura ativa e configuração dos SPAs. 503 se qualquer um falhar.',
    security: 'none',
    responses: {
      200: json('Tudo ok', res.readiness),
      503: json('Alguma dependência falhou; ver `checks`', res.readiness),
    },
  },
  {
    method: 'get',
    path: '/metrics',
    operationId: 'metrics',
    tag: 'Infraestrutura',
    summary: 'Métricas Prometheus',
    security: 'none',
    responses: {
      200: {
        description: 'Formato de exposição Prometheus',
        contentType: 'text/plain',
      },
    },
  },
  {
    method: 'get',
    path: '/openapi.json',
    operationId: 'openapi',
    tag: 'Infraestrutura',
    summary: 'Este contrato (sem rotas de operador)',
    security: 'none',
    responses: { 200: { description: 'Documento OpenAPI 3.1' } },
  },
  {
    method: 'get',
    path: '/docs',
    operationId: 'docsPage',
    tag: 'Infraestrutura',
    summary: 'Referência navegável deste contrato',
    security: 'none',
    responses: {
      200: { description: 'Página HTML', contentType: 'text/html' },
    },
  },

  // Instalação
  {
    method: 'get',
    path: '/install/{appCode}',
    operationId: 'getInstallPage',
    tag: 'Instalação',
    summary: 'Página de instalação do app no Bitrix24',
    description:
      'URL de instalação cadastrada no app Bitrix. A página lê a autenticação via `BX24.getAuth()` e chama `POST /v1/install`. Abre em português quando `BX24.getLang()` é `br` ou `pt` e em inglês nos demais, com seletor PT/EN/ES. No 404, o idioma vem do parâmetro `LANG` da URL.',
    security: 'none',
    pathParams: { appCode: 'Código do app (ex.: `crmthink.gptmaker`)' },
    responses: {
      200: {
        description: 'Página HTML com o tema do app',
        contentType: 'text/html',
      },
      404: {
        description: 'App inexistente ou inativo (HTML)',
        contentType: 'text/html',
      },
    },
  },
  {
    method: 'post',
    path: '/install/{appCode}',
    operationId: 'postInstallPage',
    tag: 'Instalação',
    summary: 'Página de instalação (aberta pelo Bitrix via POST)',
    description:
      'O Bitrix abre o app com POST de formulário; o corpo é ignorado e a resposta é a mesma do GET.',
    security: 'none',
    pathParams: { appCode: 'Código do app' },
    responses: {
      200: {
        description: 'Página HTML com o tema do app',
        contentType: 'text/html',
      },
      404: {
        description: 'App inexistente ou inativo (HTML)',
        contentType: 'text/html',
      },
    },
  },
  {
    method: 'post',
    path: '/v1/install',
    operationId: 'install',
    tag: 'Instalação',
    summary: 'Instalar o app no portal',
    description:
      'Chamado pela página de instalação. Verifica o token no Bitrix (administrador, app e portal corretos), registra a instalação no SPA 1060, guarda os tokens cifrados, registra `ONAPPINSTALL` e `ONAPPUNINSTALL` e chama o instalador do app. Idempotente: repetir retoma sem duplicar. Se o instalador do app falhar, responde `INSTALL_PENDING` com `error`.',
    security: 'none',
    body: { schema: req.install },
    responses: {
      200: json(
        'Instalação ativa ou pendente do instalador',
        res.installOutcome,
      ),
    },
    errors: [
      'APP_NOT_FOUND',
      'NOT_PORTAL_ADMIN',
      'MEMBER_ID_MISMATCH',
      'DOMAIN_MISMATCH',
      ...BITRIX_TOKEN_ERRORS,
      'CRMTHINK_UNAVAILABLE',
      'EVENT_BIND_FAILED',
    ],
  },
  {
    method: 'post',
    path: '/v1/install/retry',
    operationId: 'retryInstall',
    tag: 'Instalação',
    summary: 'Refazer a chamada ao instalador do app',
    description:
      'Só para instalação `INSTALL_PENDING`; exige administrador do portal.',
    security: 'none',
    body: { schema: req.retry },
    responses: {
      200: json('Resultado do novo chamado ao instalador', res.installOutcome),
    },
    errors: [
      'APP_NOT_FOUND',
      'NOT_PORTAL_ADMIN',
      ...BITRIX_TOKEN_ERRORS,
      'INSTALLATION_MISMATCH',
      'INSTALLATION_NOT_PENDING',
    ],
  },
  {
    method: 'post',
    path: '/bitrix/events/{appCode}',
    operationId: 'receiveBitrixAppEvent',
    tag: 'Instalação',
    summary:
      'Eventos de instalação do app Bitrix (`ONAPPINSTALL`, `ONAPPUNINSTALL`)',
    description:
      'Handler cadastrado no app Bitrix. `ONAPPINSTALL` só guarda o `application_token` depois de provar que o `access_token` do evento é deste app no portal; `ONAPPUNINSTALL` compara o `application_token` em tempo constante.',
    security: 'none',
    pathParams: { appCode: 'Código do app' },
    body: {
      schema: req.bitrixEvent,
      contentType: 'application/x-www-form-urlencoded',
    },
    responses: {
      200: json('Evento tratado ou ignorado', res.bitrixEventResult),
    },
    errors: ['UNAUTHORIZED'],
  },
  {
    method: 'get',
    path: '/.well-known/jwks.json',
    operationId: 'getJwks',
    tag: 'Sessão',
    summary: 'Chaves públicas do JWT de sessão',
    description:
      'Inclui a chave ativa, a próxima (rotação agendada) e as anteriores ainda válidas. Cache de 5 minutos.',
    security: 'none',
    responses: { 200: json('JWKS', res.jwks) },
  },
  {
    method: 'post',
    path: '/v1/sessions',
    operationId: 'createSession',
    tag: 'Sessão',
    summary: 'Trocar a autenticação do iframe por um JWT da plataforma',
    description:
      'Chamado pelo frontend do app dentro do Bitrix. CORS restrito às origens de `SESSION_CORS_ORIGINS` do `appCode` pedido (o preflight `OPTIONS` aceita qualquer origem configurada). Identidade e admin vêm do Bitrix com o próprio token; campos extras do corpo são descartados. Valide o JWT com o JWKS e `aud` = appCode.',
    security: 'none',
    body: { schema: req.session },
    responses: { 200: json('JWT e usuário', res.session) },
    errors: [
      'ORIGIN_NOT_ALLOWED',
      ['APP_INACTIVE', 403],
      ['INSTALLATION_NOT_ACTIVE', 403],
      ...BITRIX_TOKEN_ERRORS,
      'BITRIX_USER_UNKNOWN',
    ],
  },

  // Tokens (servidor-a-servidor)
  {
    method: 'get',
    path: '/v1/installations',
    operationId: 'listInstallations',
    tag: 'Tokens',
    summary: 'Instalação do app em um portal',
    security: 'appApiKey',
    query: [
      {
        name: 'memberId',
        description: '`member_id` do portal',
        required: true,
      },
    ],
    responses: { 200: json('Zero ou uma instalação', res.installationList) },
    errors: ['MEMBER_ID_REQUIRED'],
  },
  {
    method: 'get',
    path: '/v1/installations/{id}',
    operationId: 'getInstallation',
    tag: 'Tokens',
    summary: 'Detalhes de uma instalação do app',
    security: 'appApiKey',
    pathParams: installationId,
    responses: { 200: json('Instalação', res.installation) },
    errors: ['INSTALLATION_NOT_FOUND'],
  },
  {
    method: 'get',
    path: '/v1/installations/{id}/token',
    operationId: 'getInstallationToken',
    tag: 'Tokens',
    summary: 'Access token do Bitrix para a instalação',
    description:
      'Só a plataforma renova tokens. Token a menos de 60 s de vencer é renovado antes de ser entregue. `Cache-Control: no-store`.',
    security: 'appApiKey',
    pathParams: installationId,
    responses: { 200: json('Token válido', res.token) },
    errors: [
      'INSTALLATION_NOT_FOUND',
      'INSTALLATION_UNINSTALLED',
      'AUTH_ERROR',
      'TOKEN_REFRESH_BUSY',
      'TOKEN_REFRESH_FAILED',
      'BITRIX_UNAVAILABLE',
    ],
  },
  {
    method: 'post',
    path: '/v1/installations/{id}/token/refresh',
    operationId: 'refreshInstallationToken',
    tag: 'Tokens',
    summary: 'Renovar o token quando o Bitrix recusou o atual',
    description:
      'Envie o token recusado em `staleAccessToken`. Se outro processo já renovou, devolve o novo sem nova troca (single-flight).',
    security: 'appApiKey',
    pathParams: installationId,
    body: { schema: req.refresh },
    responses: { 200: json('Token renovado', res.token) },
    errors: [
      'INSTALLATION_NOT_FOUND',
      'INSTALLATION_UNINSTALLED',
      'AUTH_ERROR',
      'TOKEN_REFRESH_BUSY',
      'TOKEN_REFRESH_FAILED',
      'BITRIX_UNAVAILABLE',
    ],
  },

  // Cobrança
  {
    method: 'get',
    path: '/v1/plans',
    operationId: 'listPlans',
    tag: 'Cobrança',
    summary: 'Planos ativos dos produtos do app',
    description: 'Plano pago sem preço Stripe no ambiente atual não é listado.',
    security: 'appApiKey',
    responses: { 200: json('Planos', res.planList) },
  },
  {
    method: 'get',
    path: '/v1/installations/{id}/subscription',
    operationId: 'getSubscription',
    tag: 'Cobrança',
    summary: 'Assinatura vigente da instalação',
    security: 'appApiKey',
    pathParams: installationId,
    responses: { 200: json('Assinatura', res.subscription) },
    errors: ['INSTALLATION_NOT_FOUND', 'NO_SUBSCRIPTION'],
  },
  {
    method: 'post',
    path: '/v1/installations/{id}/trial',
    operationId: 'requestTrial',
    tag: 'Cobrança',
    summary: 'Solicitar trial com dados de contato',
    description:
      'O contato (nome, e-mail, telefone, empresa e cargo) é gravado na instalação e no SPA 1060, e o e-mail passa a ser usado no checkout. Sem trial anterior, cria o trial (201, evento `subscription.trial_started`). Com trial vigente, como o criado por `trial_on_install`, só grava o contato e devolve o trial atual (200). Nos 409 o contato também fica gravado.',
    security: 'appApiKey',
    pathParams: installationId,
    body: { schema: req.trialRequest },
    responses: {
      201: json('Trial iniciado', res.trialStarted),
      200: json('Trial já vigente; contato gravado', res.trialStarted),
    },
    errors: [
      'INSTALLATION_NOT_FOUND',
      'TRIAL_NOT_CONFIGURED',
      'TRIAL_ALREADY_USED',
      'SUBSCRIPTION_ALREADY_EXISTS',
      'BILLING_BUSY',
    ],
  },
  {
    method: 'post',
    path: '/v1/checkout-sessions',
    operationId: 'createCheckoutSession',
    tag: 'Cobrança',
    summary: 'Criar sessão do Checkout embutido do Stripe',
    description:
      '`intent=subscribe` para plano `subscription`, `intent=purchase` para plano `one_time` (exige assinatura ativa ou em trial). A conclusão chega pelo evento `subscription.activated`/`purchase.paid`, não pelo navegador.',
    security: 'appApiKey',
    body: { schema: req.checkout },
    responses: { 201: json('Sessão criada', res.checkout) },
    errors: [
      'INSTALLATION_NOT_FOUND',
      ['INSTALLATION_NOT_ACTIVE', 409],
      'PLAN_NOT_FOUND',
      'PLAN_INACTIVE',
      'PLAN_TYPE_MISMATCH',
      'PLAN_NOT_PURCHASABLE',
      'SUBSCRIPTION_ALREADY_EXISTS',
      'NO_ACTIVE_SUBSCRIPTION',
      'PAYMENTS_UNAVAILABLE',
      'GATEWAY_ERROR',
    ],
  },
  {
    method: 'post',
    path: '/v1/billing-portal-sessions',
    operationId: 'createBillingPortalSession',
    tag: 'Cobrança',
    summary: 'Link do Customer Portal do Stripe',
    security: 'appApiKey',
    body: { schema: req.portal },
    responses: { 201: json('URL do portal', res.portal) },
    errors: ['INSTALLATION_NOT_FOUND', 'NO_GATEWAY_SUBSCRIPTION'],
  },
  {
    method: 'post',
    path: '/v1/subscriptions/{id}/change-plan',
    operationId: 'changePlan',
    tag: 'Cobrança',
    summary: 'Trocar o plano da assinatura',
    description:
      'Upgrade: imediato, com fatura proporcional; o evento `subscription.plan_changed` sai quando ela é paga. Downgrade: agendado para o próximo ciclo.',
    security: 'appApiKey',
    pathParams: subscriptionId,
    body: { schema: req.changePlan },
    responses: { 200: json('Troca aplicada ou agendada', res.changePlan) },
    errors: [
      'SUBSCRIPTION_NOT_FOUND',
      'MANUAL_SUBSCRIPTION',
      'NO_GATEWAY_SUBSCRIPTION',
      'SAME_PLAN',
      'PLAN_NOT_FOUND',
      'PLAN_INACTIVE',
      'PLAN_TYPE_MISMATCH',
      'PLAN_NOT_PURCHASABLE',
    ],
  },
  {
    method: 'get',
    path: '/v1/subscriptions/{id}/items',
    operationId: 'listItems',
    tag: 'Cobrança',
    summary: 'Itens da assinatura (SPA 1146)',
    security: 'appApiKey',
    pathParams: subscriptionId,
    responses: { 200: json('Itens, inclusive removidos', res.itemList) },
    errors: ['SUBSCRIPTION_NOT_FOUND'],
  },
  {
    method: 'post',
    path: '/v1/subscriptions/{id}/items',
    operationId: 'createItem',
    tag: 'Cobrança',
    summary: 'Criar item da assinatura (idempotente por `externalRef`)',
    description:
      '201 quando cria; 200 com o item existente quando o `externalRef` já existe. Itens `billable` ativos definem a quantidade cobrada no Stripe.',
    security: 'appApiKey',
    pathParams: subscriptionId,
    body: { schema: req.createItem },
    responses: {
      201: json('Item criado', res.item),
      200: json('Item já existia com este `externalRef`', res.item),
    },
    errors: [
      'SUBSCRIPTION_NOT_FOUND',
      'SUBSCRIPTION_ENDED',
      'BILLING_BUSY',
      'GATEWAY_ERROR',
    ],
  },
  {
    method: 'patch',
    path: '/v1/subscriptions/{id}/items/{itemId}',
    operationId: 'updateItem',
    tag: 'Cobrança',
    summary: 'Alterar item da assinatura',
    security: 'appApiKey',
    pathParams: { ...subscriptionId, itemId: 'Id do item' },
    body: { schema: req.updateItem },
    responses: { 200: json('Item atualizado', res.item) },
    errors: [
      'SUBSCRIPTION_NOT_FOUND',
      'ITEM_NOT_FOUND',
      'SUBSCRIPTION_ENDED',
      'BILLING_BUSY',
      'GATEWAY_ERROR',
    ],
  },
  {
    method: 'delete',
    path: '/v1/subscriptions/{id}/items/{itemId}',
    operationId: 'removeItem',
    tag: 'Cobrança',
    summary: 'Remover item (remoção lógica: `status=cancelled`)',
    security: 'appApiKey',
    pathParams: { ...subscriptionId, itemId: 'Id do item' },
    responses: { 200: json('Item removido', res.item) },
    errors: [
      'SUBSCRIPTION_NOT_FOUND',
      'ITEM_NOT_FOUND',
      'SUBSCRIPTION_ENDED',
      'BILLING_BUSY',
      'GATEWAY_ERROR',
    ],
  },

  // Webhooks recebidos
  {
    method: 'post',
    path: '/webhooks/payments',
    operationId: 'receivePaymentNotice',
    tag: 'Webhooks recebidos',
    summary: 'Aviso de pagamento de assinatura manual',
    description:
      'Um sistema de cobrança avisa que um pagamento (por exemplo, um boleto) foi feito e a plataforma renova a assinatura `manual`: o status passa a `active`, o período avança (início = fim anterior; fim = `periodEnd` ou fim anterior + intervalo do plano) e o app recebe `subscription.renewed`. Identifique a assinatura por `subscriptionId` ou `installationId` (um só). **`externalId` é o id do pagamento** (por exemplo, o id do boleto) e torna o aviso idempotente: repetir devolve `duplicate: true` sem renovar de novo, e reaproveitá-lo para outra assinatura é `EXTERNAL_ID_REUSED`. O novo fim fica no máximo 24 meses à frente de hoje. Só em produção. Corpo JSON de até 16 KB.',
    security: 'paymentIntegrationKey',
    body: { schema: req.paymentNotice },
    responses: { 200: json('Assinatura renovada', res.paymentNoticeResult) },
    errors: [
      'INSTALLATION_NOT_FOUND',
      'SUBSCRIPTION_NOT_FOUND',
      'NOT_MANUAL_SUBSCRIPTION',
      'SUBSCRIPTION_NOT_RENEWABLE',
      'EXTERNAL_ID_REUSED',
      'INVALID_PERIOD',
      'SUBSCRIPTIONS_READ_ONLY',
      'INVALID_JSON',
      'PAYLOAD_TOO_LARGE',
      'BILLING_BUSY',
    ],
  },
  {
    method: 'post',
    path: '/webhooks/stripe',
    operationId: 'receiveStripeWebhook',
    tag: 'Webhooks recebidos',
    summary: 'Webhook do Stripe',
    description:
      'Corpo cru: a assinatura `Stripe-Signature` é HMAC sobre os bytes. O evento é gravado e processado de forma assíncrona pelo worker.',
    security: 'stripeSignature',
    body: { schema: req.stripeEvent, contentType: 'application/octet-stream' },
    responses: { 200: json('Recebido', res.stripeResult) },
    errors: ['INVALID_SIGNATURE'],
  },
  {
    method: 'post',
    path: '/bitrix/spa-events',
    operationId: 'receiveSpaEvent',
    tag: 'Webhooks recebidos',
    summary: 'Eventos dos SPAs do portal CRMThink (`ONCRMDYNAMICITEM*`)',
    description:
      'Autenticado pelo `auth[application_token]` do evento (`CRMTHINK_APPLICATION_TOKEN`). Evento reconhecido vai para a fila do worker.',
    security: 'none',
    body: {
      schema: req.spaEvent,
      contentType: 'application/x-www-form-urlencoded',
    },
    responses: {
      200: json(
        '`handled=false` quando o evento não é de interesse',
        res.spaResult,
      ),
      401: json('`application_token` inválido', res.spaResult),
      503: json('`CRMTHINK_APPLICATION_TOKEN` não configurado', res.spaResult),
    },
  },

  // Operador: acesso ao backoffice
  {
    method: 'post',
    path: '/admin/auth/login',
    operationId: 'operatorLogin',
    tag: 'Operador',
    summary: 'Entrar no backoffice, 1ª etapa (e-mail e senha)',
    description:
      'Confere e-mail e senha e responde o próximo passo em `step`: `totp` (falta o código do autenticador), `totp-setup` (a conta ainda não tem autenticador: a resposta traz o segredo e o URI `otpauth://` para o QR code) ou `authenticated` (o navegador está lembrado e a sessão já abriu). Só `authenticated` define o cookie de sessão `cp_admin_session` (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/admin`). O cookie `cp_admin_device`, quando válido para a conta, dispensa o código; a senha continua obrigatória. Qualquer falha responde `INVALID_CREDENTIALS`, sem dizer qual fator falhou. Após 5 falhas em 15 min a conta fica bloqueada por 15 min; mais de 20 tentativas por IP em 15 min (somando `/admin/auth/totp`) respondem 429 com `Retry-After`. Com `Origin`, ele precisa estar em `BACKOFFICE_ORIGINS`.',
    security: 'none',
    body: { schema: req.login },
    responses: {
      200: json('Próximo passo do login', res.loginStep),
    },
    errors: ['INVALID_CREDENTIALS', 'TOO_MANY_REQUESTS', 'ORIGIN_NOT_ALLOWED'],
  },
  {
    method: 'post',
    path: '/admin/auth/totp',
    operationId: 'operatorTotp',
    tag: 'Operador',
    summary: 'Entrar no backoffice, 2ª etapa (código do autenticador)',
    description:
      'Recebe o desafio da 1ª etapa e o código de 6 dígitos. No `totp-setup`, o código prova que o app foi cadastrado e só então o segredo é gravado na conta. Define o cookie de sessão e, com `rememberDevice: true`, o cookie `cp_admin_device` pelo prazo de `ADMIN_TRUSTED_DEVICE_DAYS`. O desafio vale 5 minutos, é de uso único e aceita 5 códigos errados (`CHALLENGE_EXPIRED` depois disso). Um código já usado não vale de novo.',
    security: 'none',
    body: { schema: req.totp },
    responses: { 200: json('Operador e validade da sessão', res.totpResult) },
    errors: [
      'INVALID_CREDENTIALS',
      'CHALLENGE_EXPIRED',
      'TOO_MANY_REQUESTS',
      'ORIGIN_NOT_ALLOWED',
    ],
  },
  {
    method: 'post',
    path: '/admin/auth/logout',
    operationId: 'operatorLogout',
    tag: 'Operador',
    summary: 'Sair (revoga a sessão)',
    security: 'admin',
    responses: { 204: { description: 'Sessão revogada e cookie apagado' } },
    errors: ['SESSION_REQUIRED'],
  },
  {
    method: 'get',
    path: '/admin/auth/me',
    operationId: 'whoAmI',
    tag: 'Operador',
    summary: 'Quem está autenticado (operador da sessão ou token de script)',
    security: 'admin',
    responses: { 200: json('Ator', res.whoAmI) },
  },
  {
    method: 'post',
    path: '/admin/auth/password',
    operationId: 'changeOwnPassword',
    tag: 'Operador',
    summary: 'Trocar a própria senha',
    description:
      'Exige a senha atual; a nova tem ao menos 12 caracteres. Libera a conta com senha provisória e derruba as outras sessões dela.',
    security: 'admin',
    body: { schema: req.changePassword },
    responses: { 200: json('Operador atualizado', res.passwordChanged) },
    errors: ['INVALID_CREDENTIALS', 'SESSION_REQUIRED'],
  },
  {
    method: 'get',
    path: '/admin/operators',
    operationId: 'listOperators',
    tag: 'Operador',
    summary: 'Listar operadores',
    security: 'admin',
    responses: { 200: json('Operadores', res.operatorList) },
  },
  {
    method: 'post',
    path: '/admin/operators',
    operationId: 'createOperator',
    tag: 'Operador',
    summary: 'Criar operador',
    description:
      '**`temporaryPassword` só aparece nesta resposta.** O operador troca a senha e cadastra o app autenticador (QR code) no primeiro login; a conta nasce sem segredo TOTP.',
    security: 'admin',
    body: { schema: req.createOperator },
    responses: { 201: json('Operador e acesso', res.issuedAccess) },
    errors: ['OPERATOR_EMAIL_TAKEN'],
  },
  {
    method: 'patch',
    path: '/admin/operators/{id}',
    operationId: 'updateOperator',
    tag: 'Operador',
    summary: 'Trocar papel ou ativar/desativar operador',
    description:
      'Derruba as sessões da conta. Ninguém desativa nem rebaixa a própria conta, e sempre resta ao menos um `operator` ativo.',
    security: 'admin',
    pathParams: { id: 'Id do operador' },
    body: { schema: req.updateOperator },
    responses: { 200: json('Operador atualizado', res.operator) },
    errors: ['OPERATOR_NOT_FOUND', 'LAST_OPERATOR', 'OPERATOR_SELF_CHANGE'],
  },
  {
    method: 'post',
    path: '/admin/operators/{id}/reset-access',
    operationId: 'resetOperatorAccess',
    tag: 'Operador',
    summary: 'Redefinir senha e autenticador de um operador',
    description:
      '**`temporaryPassword` só aparece nesta resposta.** Apaga o segredo TOTP (o operador cadastra o app de novo no próximo login), desbloqueia a conta e derruba as sessões e os navegadores lembrados dela.',
    security: 'admin',
    pathParams: { id: 'Id do operador' },
    responses: { 200: json('Operador e acesso novo', res.issuedAccess) },
    errors: ['OPERATOR_NOT_FOUND'],
  },

  // Operador
  {
    method: 'get',
    path: '/admin/apps',
    operationId: 'listApps',
    tag: 'Operador',
    summary: 'Listar aplicações cadastradas',
    security: 'admin',
    responses: { 200: json('Aplicações', res.appList) },
  },
  {
    method: 'post',
    path: '/admin/apps',
    operationId: 'createApp',
    tag: 'Operador',
    summary: 'Cadastrar aplicação',
    description:
      '**`apiKey` e `webhookSecret` só aparecem nesta resposta.** A chave é guardada só como hash; o segredo e o `client_secret` ficam cifrados.',
    security: 'admin',
    body: { schema: req.createApp },
    responses: { 201: json('Aplicação e credenciais', res.appCreated) },
    errors: [
      'APP_ALREADY_EXISTS',
      'BITRIX_CLIENT_ID_IN_USE',
      'TRIAL_CONFIG_INVALID',
    ],
  },
  {
    method: 'get',
    path: '/admin/apps/{appCode}',
    operationId: 'getApp',
    tag: 'Operador',
    summary: 'Detalhes de uma aplicação',
    security: 'admin',
    pathParams: { appCode: 'Código do app' },
    responses: { 200: json('Aplicação', res.app) },
    errors: ['APP_NOT_FOUND'],
  },
  {
    method: 'patch',
    path: '/admin/apps/{appCode}',
    operationId: 'updateApp',
    tag: 'Operador',
    summary: 'Alterar aplicação',
    security: 'admin',
    pathParams: { appCode: 'Código do app' },
    body: { schema: req.updateApp },
    responses: { 200: json('Aplicação atualizada', res.app) },
    errors: [
      'APP_NOT_FOUND',
      'BITRIX_CLIENT_ID_IN_USE',
      'TRIAL_CONFIG_INVALID',
    ],
  },
  {
    method: 'post',
    path: '/admin/apps/{appCode}/rotate-api-key',
    operationId: 'rotateApiKey',
    tag: 'Operador',
    summary: 'Rotacionar chave de API',
    description:
      'A chave anterior vale até `previousValidUntil` (`CREDENTIAL_ROTATION_GRACE_HOURS`). A nova só aparece nesta resposta.',
    security: 'admin',
    pathParams: { appCode: 'Código do app' },
    responses: { 200: json('Nova chave', res.apiKeyRotated) },
    errors: ['APP_NOT_FOUND'],
  },
  {
    method: 'post',
    path: '/admin/apps/{appCode}/reveal-webhook-secret',
    operationId: 'revealWebhookSecret',
    tag: 'Operador',
    summary: 'Consultar o segredo de webhook atual',
    description:
      'Devolve o segredo de webhook em uso, para quem o perdeu. Fica na auditoria com o motivo e a resposta não é guardada em cache. A chave de API não tem consulta: só existe o hash, e quem a perde rotaciona.',
    security: 'admin',
    pathParams: { appCode: 'Código do app' },
    responses: { 200: json('Segredo atual', res.webhookSecretRevealed) },
    errors: ['APP_NOT_FOUND'],
  },
  {
    method: 'post',
    path: '/admin/apps/{appCode}/rotate-webhook-secret',
    operationId: 'rotateWebhookSecret',
    tag: 'Operador',
    summary: 'Rotacionar segredo de webhook',
    description:
      'Durante a carência os webhooks levam duas assinaturas `v1=`. O novo segredo só aparece nesta resposta.',
    security: 'admin',
    pathParams: { appCode: 'Código do app' },
    responses: { 200: json('Novo segredo', res.webhookSecretRotated) },
    errors: ['APP_NOT_FOUND'],
  },
  {
    method: 'get',
    path: '/admin/catalog/products',
    operationId: 'listCatalog',
    tag: 'Operador',
    summary: 'Listar produtos e planos do catálogo',
    description:
      'Leitura fresca do portal (sem cache), com itens inativos e mal cadastrados sinalizados (`valid`, `problems`). `writable` é `false` fora de produção.',
    security: 'admin',
    responses: { 200: json('Catálogo', res.catalogView) },
  },
  {
    method: 'post',
    path: '/admin/catalog/products',
    operationId: 'createCatalogProduct',
    tag: 'Operador',
    summary: 'Criar produto',
    description: 'Só em produção (`CATALOG_READ_ONLY` nos demais ambientes).',
    security: 'admin',
    body: { schema: req.catalogProduct },
    responses: { 201: json('Produto criado', res.catalogProduct) },
    errors: ['CATALOG_READ_ONLY', 'CATALOG_WRITE_FAILED'],
  },
  {
    method: 'get',
    path: '/admin/catalog/products/{id}/usage',
    operationId: 'getCatalogProductUsage',
    tag: 'Operador',
    summary: 'Uso de um produto',
    description: 'Apps vinculados e quantidade de planos do produto.',
    security: 'admin',
    pathParams: { id: 'Id do produto no SPA' },
    responses: { 200: json('Uso do produto', res.productUsage) },
    errors: ['PRODUCT_NOT_FOUND'],
  },
  {
    method: 'patch',
    path: '/admin/catalog/products/{id}',
    operationId: 'updateCatalogProduct',
    tag: 'Operador',
    summary: 'Alterar produto',
    description:
      'Só os campos enviados mudam. Desativar (`active: false`) exige `X-Admin-Reason`. Produto com planos não muda de modelo de cobrança (`PRODUCT_IN_USE`).',
    security: 'admin',
    pathParams: { id: 'Id do produto no SPA' },
    body: { schema: req.catalogProductPatch },
    responses: { 200: json('Produto atualizado', res.catalogProduct) },
    errors: [
      'CATALOG_READ_ONLY',
      'PRODUCT_NOT_FOUND',
      'PRODUCT_IN_USE',
      'CATALOG_WRITE_FAILED',
    ],
  },
  {
    method: 'delete',
    path: '/admin/catalog/products/{id}',
    operationId: 'deleteCatalogProduct',
    tag: 'Operador',
    summary: 'Excluir produto',
    description:
      'Produto vinculado a app ou com planos não se exclui (`PRODUCT_IN_USE`, com o uso em `details`): desative-o.',
    security: 'admin',
    pathParams: { id: 'Id do produto no SPA' },
    responses: { 204: { description: 'Produto excluído' } },
    errors: [
      'CATALOG_READ_ONLY',
      'PRODUCT_NOT_FOUND',
      'PRODUCT_IN_USE',
      'CATALOG_WRITE_FAILED',
    ],
  },
  {
    method: 'post',
    path: '/admin/catalog/products/{id}/plans',
    operationId: 'createCatalogPlan',
    tag: 'Operador',
    summary: 'Criar plano de um produto',
    description:
      'Plano pago precisa de ao menos um id de preço do Stripe, que não pode estar em outro plano nem repetir entre os ambientes (`PRICE_ALREADY_USED`); `trial: true` exige os dois vazios. Produto de assinatura exige `interval`; o de compra única não tem.',
    security: 'admin',
    pathParams: { id: 'Id do produto no SPA' },
    body: { schema: req.catalogPlan },
    responses: { 201: json('Plano criado', res.catalogPlan) },
    errors: [
      'CATALOG_READ_ONLY',
      'PRODUCT_NOT_FOUND',
      'PLAN_INVALID_FOR_PRODUCT',
      'PRICE_ALREADY_USED',
      'CATALOG_WRITE_FAILED',
    ],
  },
  {
    method: 'get',
    path: '/admin/catalog/plans/{id}/usage',
    operationId: 'getCatalogPlanUsage',
    tag: 'Operador',
    summary: 'Uso de um plano',
    description:
      'Assinaturas (de todos os ambientes) e apps que o usam como plano de trial.',
    security: 'admin',
    pathParams: { id: 'Id do plano no SPA' },
    responses: { 200: json('Uso do plano', res.planUsage) },
    errors: ['PLAN_NOT_FOUND'],
  },
  {
    method: 'patch',
    path: '/admin/catalog/plans/{id}',
    operationId: 'updateCatalogPlan',
    tag: 'Operador',
    summary: 'Alterar plano',
    description:
      'Só os campos enviados mudam. Desativar (`active: false`) exige `X-Admin-Reason`. Plano em uso não troca preço, trial nem intervalo (`PLAN_IN_USE`, com o uso em `details`).',
    security: 'admin',
    pathParams: { id: 'Id do plano no SPA' },
    body: { schema: req.catalogPlanPatch },
    responses: { 200: json('Plano atualizado', res.catalogPlan) },
    errors: [
      'CATALOG_READ_ONLY',
      'PLAN_NOT_FOUND',
      'PLAN_IN_USE',
      'PLAN_INVALID_FOR_PRODUCT',
      'PRICE_ALREADY_USED',
      'CATALOG_WRITE_FAILED',
    ],
  },
  {
    method: 'delete',
    path: '/admin/catalog/plans/{id}',
    operationId: 'deleteCatalogPlan',
    tag: 'Operador',
    summary: 'Excluir plano',
    description:
      'Plano com assinatura ou usado como trial de um app não se exclui (`PLAN_IN_USE`, com o uso em `details`): desative-o.',
    security: 'admin',
    pathParams: { id: 'Id do plano no SPA' },
    responses: { 204: { description: 'Plano excluído' } },
    errors: [
      'CATALOG_READ_ONLY',
      'PLAN_NOT_FOUND',
      'PLAN_IN_USE',
      'CATALOG_WRITE_FAILED',
    ],
  },
  {
    method: 'post',
    path: '/admin/installations/{id}/trial',
    operationId: 'startTrial',
    tag: 'Operador',
    summary: 'Iniciar trial manualmente',
    description:
      'Casos excepcionais. Com trial vigente responde `TRIAL_ALREADY_USED`. O contato é opcional; quando enviado, é gravado como na solicitação do app.',
    security: 'admin',
    pathParams: installationId,
    body: { schema: req.trialRequest, required: false },
    responses: { 201: json('Trial iniciado', res.trialStarted) },
    errors: [
      'INSTALLATION_NOT_FOUND',
      'APP_NOT_FOUND',
      'TRIAL_NOT_CONFIGURED',
      'TRIAL_ALREADY_USED',
      'SUBSCRIPTION_ALREADY_EXISTS',
      'BILLING_BUSY',
    ],
  },
  {
    method: 'post',
    path: '/admin/installations/{id}/subscriptions',
    operationId: 'createManualSubscription',
    tag: 'Operador',
    summary: 'Criar assinatura manual ou bonificação',
    description:
      'Cria uma assinatura `manual` (boleto, contrato) ou uma bonificação, já `active`, no SPA 1142 e avisa o app com `subscription.activated`. Uma assinatura vigente por instalação: `active` ou `past_due` recusa com `SUBSCRIPTION_ALREADY_EXISTS` (os `details` trazem a existente); um trial em andamento é cancelado e o evento traz `previousSubscriptionId`. O fim do período é obrigatório e fica no máximo 24 meses depois do início (padrão: hoje). Na bonificação, `approvedBy` é obrigatório. Só em produção (`SUBSCRIPTIONS_READ_ONLY` nos demais ambientes). A gravação é conferida por releitura; se divergir, `SUBSCRIPTION_WRITE_FAILED` traz o id do item criado e nenhum evento sai.',
    security: 'admin',
    pathParams: installationId,
    body: { schema: req.createManualSubscription },
    responses: {
      201: json('Assinatura criada', res.manualSubscriptionCreated),
    },
    errors: [
      'INSTALLATION_NOT_FOUND',
      ['INSTALLATION_NOT_ACTIVE', 409],
      'PLAN_NOT_FOUND',
      'PLAN_INACTIVE',
      'PLAN_TYPE_MISMATCH',
      'INVALID_PERIOD',
      'SUBSCRIPTION_ALREADY_EXISTS',
      'SUBSCRIPTIONS_READ_ONLY',
      'SUBSCRIPTION_WRITE_FAILED',
      'BILLING_BUSY',
    ],
  },
  {
    method: 'get',
    path: '/admin/webhook-endpoints',
    operationId: 'listWebhookEndpoints',
    tag: 'Operador',
    summary: 'Listar destinatários de eventos',
    description:
      'Destinatários (ERP, financeiro, automações) que recebem os eventos do outbox em uma URL cadastrada. A lista traz as contagens de entregas pendentes e mortas, nunca o segredo.',
    security: 'admin',
    responses: { 200: json('Destinatários', res.webhookEndpointList) },
  },
  {
    method: 'post',
    path: '/admin/webhook-endpoints',
    operationId: 'createWebhookEndpoint',
    tag: 'Operador',
    summary: 'Cadastrar destinatário de eventos',
    description:
      'A URL precisa ser HTTPS e não pode apontar para localhost nem para endereço interno. `appCodes` vazio vale todos os apps. O destinatário só recebe os eventos gravados a partir da criação. **`secret` só aparece nesta resposta** (sem cache): é guardado cifrado e serve para verificar `X-Platform-Signature`.',
    security: 'admin',
    body: { schema: req.createWebhookEndpoint },
    responses: {
      201: json('Destinatário e segredo', res.webhookEndpointCreated),
    },
    errors: ['WEBHOOK_URL_NOT_ALLOWED', 'WEBHOOK_APP_UNKNOWN'],
  },
  {
    method: 'patch',
    path: '/admin/webhook-endpoints/{id}',
    operationId: 'updateWebhookEndpoint',
    tag: 'Operador',
    summary: 'Editar, desativar ou reativar destinatário de eventos',
    description:
      'Só o que for enviado muda. Desativar para as tentativas de entrega (as pendentes esperam e retomam na reativação, sujeitas à janela de reenvio) e exige o motivo; as demais edições e a reativação não.',
    security: 'admin',
    pathParams: { id: 'Id do destinatário' },
    body: { schema: req.updateWebhookEndpoint },
    responses: { 200: json('Destinatário', res.webhookEndpoint) },
    errors: [
      'WEBHOOK_ENDPOINT_NOT_FOUND',
      'WEBHOOK_URL_NOT_ALLOWED',
      'WEBHOOK_APP_UNKNOWN',
    ],
  },
  {
    method: 'post',
    path: '/admin/webhook-endpoints/{id}/rotate-secret',
    operationId: 'rotateWebhookEndpointSecret',
    tag: 'Operador',
    summary: 'Rotacionar o segredo de um destinatário',
    description:
      '**O segredo novo só aparece nesta resposta** (sem cache). O anterior continua assinando em paralelo até `previousValidUntil`, para o destinatário trocar sem perder eventos.',
    security: 'admin',
    pathParams: { id: 'Id do destinatário' },
    responses: {
      200: json(
        'Destinatário e segredo novo',
        res.webhookEndpointSecretRotated,
      ),
    },
    errors: ['WEBHOOK_ENDPOINT_NOT_FOUND'],
  },
  {
    method: 'get',
    path: '/admin/webhook-endpoints/{id}/deliveries',
    operationId: 'listWebhookDeliveries',
    tag: 'Operador',
    summary: 'Entregas de um destinatário, paginadas',
    description:
      'Da mais recente para a mais antiga, com as 3 tentativas mais recentes de cada entrega (status HTTP e erro). Nunca traz o corpo do evento.',
    security: 'admin',
    pathParams: { id: 'Id do destinatário' },
    query: [
      ...PAGE_QUERY,
      {
        name: 'status',
        description: 'Filtra por estado da entrega',
        enum: ['pending', 'delivered', 'dead'],
      },
    ],
    responses: { 200: json('Entregas', res.webhookDeliveryList) },
    errors: ['WEBHOOK_ENDPOINT_NOT_FOUND'],
  },
  {
    method: 'post',
    path: '/admin/webhook-endpoints/{id}/resend-dead',
    operationId: 'resendDeadWebhookDeliveries',
    tag: 'Operador',
    summary: 'Reenviar as entregas mortas de um destinatário',
    description:
      'Devolve todas as entregas `dead` do destinatário a `pending`, com janela nova. Com `dryRun` só conta e não exige motivo. Acima de 5000 entregas responde `RESEND_TOO_LARGE`.',
    security: 'admin',
    pathParams: { id: 'Id do destinatário' },
    body: { schema: req.resendDead, required: false },
    responses: {
      200: json('Resultado do reenvio', res.webhookResendDeadResult),
    },
    errors: ['WEBHOOK_ENDPOINT_NOT_FOUND', 'RESEND_TOO_LARGE'],
  },
  {
    method: 'post',
    path: '/admin/webhook-deliveries/{id}/resend',
    operationId: 'resendWebhookDelivery',
    tag: 'Operador',
    summary: 'Reenviar uma entrega a destinatário',
    description:
      'Devolve a entrega, em qualquer estado, a `pending` com janela nova; ela sai no próximo ciclo se o destinatário estiver ativo.',
    security: 'admin',
    pathParams: { id: 'Id da entrega' },
    responses: {
      200: json('Entrega reenfileirada', res.webhookDeliveryResend),
    },
    errors: ['WEBHOOK_DELIVERY_NOT_FOUND'],
  },
  {
    method: 'get',
    path: '/admin/payment-integrations',
    operationId: 'listPaymentIntegrations',
    tag: 'Operador',
    summary: 'Listar integrações de pagamento',
    description:
      'Integrações que avisam pagamentos em `POST /webhooks/payments`. A lista mostra só o prefixo da chave, nunca a chave nem o hash.',
    security: 'admin',
    responses: {
      200: json('Integrações', res.paymentIntegrationList),
    },
  },
  {
    method: 'post',
    path: '/admin/payment-integrations',
    operationId: 'createPaymentIntegration',
    tag: 'Operador',
    summary: 'Criar integração de pagamento',
    description:
      '**`apiKey` só aparece nesta resposta** (sem cache): a chave é guardada só como hash e não pode ser recuperada depois. Use-a como `Authorization: Bearer` em `POST /webhooks/payments`.',
    security: 'admin',
    body: { schema: req.createPaymentIntegration },
    responses: { 201: json('Integração e chave', res.paymentIntegrationKey) },
  },
  {
    method: 'patch',
    path: '/admin/payment-integrations/{id}',
    operationId: 'updatePaymentIntegration',
    tag: 'Operador',
    summary: 'Renomear, desativar ou reativar integração de pagamento',
    description:
      'Desativar bloqueia os avisos da integração (`INTEGRATION_INACTIVE`) sem apagar o histórico e exige o motivo; renomear e reativar não exigem.',
    security: 'admin',
    pathParams: { id: 'Id da integração' },
    body: { schema: req.updatePaymentIntegration },
    responses: { 200: json('Integração', res.paymentIntegration) },
    errors: ['PAYMENT_INTEGRATION_NOT_FOUND'],
  },
  {
    method: 'post',
    path: '/admin/payment-integrations/{id}/rotate-key',
    operationId: 'rotatePaymentIntegrationKey',
    tag: 'Operador',
    summary: 'Rotacionar a chave de uma integração de pagamento',
    description:
      '**A chave nova só aparece nesta resposta** (sem cache). A chave anterior deixa de valer imediatamente.',
    security: 'admin',
    pathParams: { id: 'Id da integração' },
    responses: {
      200: json('Integração e chave nova', res.paymentIntegrationKey),
    },
    errors: ['PAYMENT_INTEGRATION_NOT_FOUND'],
  },
  {
    method: 'post',
    path: '/admin/installations/{id}/token/refresh',
    operationId: 'forceTokenRefresh',
    tag: 'Operador',
    summary: 'Forçar a renovação do token do Bitrix',
    description:
      'Renova o token da instalação com a mesma trava e a mesma contagem de falhas da renovação agendada. A resposta traz só a nova validade e a saúde, nunca o token. Se o Bitrix recusar, `TOKEN_REFRESH_FAILED` traz o motivo em `details.reason`.',
    security: 'admin',
    pathParams: installationId,
    responses: { 200: json('Token renovado', res.tokenRefreshed) },
    errors: [
      'INSTALLATION_NOT_FOUND',
      ['INSTALLATION_NOT_ACTIVE', 409],
      'TOKEN_REFRESH_FAILED',
      'BITRIX_UNAVAILABLE',
      'TOKEN_REFRESH_BUSY',
      'AUTH_ERROR',
    ],
  },
  {
    method: 'get',
    path: '/admin/installations/{id}/attempts',
    operationId: 'listInstallAttempts',
    tag: 'Operador',
    summary: 'Passos registrados da instalação (50 mais recentes)',
    security: 'admin',
    pathParams: installationId,
    responses: { 200: json('Tentativas', res.attempts) },
    errors: ['NOT_FOUND'],
  },
  {
    method: 'get',
    path: '/admin/events',
    operationId: 'listOutboxEvents',
    tag: 'Operador',
    summary: 'Eventos enviados aos apps (outbox), paginados',
    description:
      'Do mais recente para o mais antigo, com as 3 tentativas de entrega mais recentes de cada evento.',
    security: 'admin',
    query: [
      ...PAGE_QUERY,
      {
        name: 'status',
        description: 'Filtra por status',
        enum: ['pending', 'delivered', 'dead'],
      },
      { name: 'appCode', description: 'Filtra por app' },
      {
        name: 'type',
        description: 'Tipo do evento (ex.: `subscription.renewed`)',
      },
      {
        name: 'installationId',
        description: 'Filtra por instalação',
        type: 'integer',
      },
      ...PERIOD_QUERY,
    ],
    responses: {
      200: json('Eventos com as últimas tentativas', res.outboxEvents),
    },
  },
  {
    method: 'get',
    path: '/admin/stripe-events',
    operationId: 'listStripeEvents',
    tag: 'Operador',
    summary: 'Eventos Stripe recebidos, paginados (sem payload)',
    security: 'admin',
    query: [
      ...PAGE_QUERY,
      { name: 'status', description: 'Filtra por status' },
      { name: 'type', description: 'Tipo do evento Stripe' },
      { name: 'appCode', description: 'App roteado' },
      ...PERIOD_QUERY,
    ],
    responses: { 200: json('Eventos', res.stripeEvents) },
  },
  {
    method: 'get',
    path: '/admin/stripe-events/{eventId}',
    operationId: 'getStripeEvent',
    tag: 'Operador',
    summary: 'Evento Stripe com o payload cru',
    security: 'admin',
    pathParams: { eventId: 'Id do evento no Stripe (`evt_...`)' },
    responses: { 200: json('Evento', res.stripeEvent) },
    errors: ['NOT_FOUND'],
  },
  {
    method: 'get',
    path: '/admin/audit',
    operationId: 'listAudit',
    tag: 'Operador',
    summary: 'Trilha de auditoria do backoffice, paginada',
    description:
      'Do mais recente para o mais antigo. Registra toda mutação em `/admin/*` (inclusive as negadas) e os eventos de acesso (`auth.*`). Os registros não podem ser alterados nem apagados.',
    security: 'admin',
    query: [
      ...PAGE_QUERY,
      {
        name: 'actor',
        description: '`operator:<id>`, `token:<prefixo>` ou `anonymous`',
      },
      {
        name: 'action',
        description:
          'Ex.: `POST /admin/apps/:appCode/rotate-api-key` ou `auth.login_failed`',
      },
      {
        name: 'targetType',
        description: 'Ex.: `app`, `installation`, `operator`',
      },
      { name: 'targetId', description: 'Id do alvo' },
      {
        name: 'result',
        description: 'Só sucessos ou só falhas',
        enum: ['success', 'failure'],
      },
      ...PERIOD_QUERY,
    ],
    responses: { 200: json('Registros', res.auditPage) },
  },
  {
    method: 'get',
    path: '/admin/overview',
    operationId: 'getOverview',
    tag: 'Operador',
    summary: 'Contadores do painel do backoffice',
    description:
      'Calculado só com o banco, no máximo a cada 60 s (`computedAt`). Trials que terminam em 7 dias vêm dos eventos `subscription.trial_started` sem ativação ou fim posterior.',
    security: 'admin',
    responses: { 200: json('Contadores', res.overview) },
  },
  {
    method: 'get',
    path: '/admin/installations',
    operationId: 'listAdminInstallations',
    tag: 'Operador',
    summary: 'Instalações de todos os apps, paginadas',
    security: 'admin',
    query: [
      ...PAGE_QUERY,
      { name: 'appCode', description: 'Filtra por app' },
      { name: 'status', description: 'Filtra por status da instalação' },
      {
        name: 'q',
        description:
          'Trecho do domínio ou `memberId` exato; só dígitos busca id da instalação ou `memberId`',
      },
    ],
    responses: { 200: json('Instalações', res.adminInstallations) },
  },
  {
    method: 'get',
    path: '/admin/installations/{id}',
    operationId: 'getAdminInstallation',
    tag: 'Operador',
    summary:
      'Detalhe da instalação (contato, saúde do token, eventos e assinatura)',
    description:
      'Nunca devolve tokens. A assinatura vem do portal CRMThink: se ele falhar ou passar de 3 s, `subscription` vem com `available: false` e o motivo, e o resto sai normalmente.',
    security: 'admin',
    pathParams: installationId,
    responses: { 200: json('Instalação', res.adminInstallation) },
    errors: ['INSTALLATION_NOT_FOUND'],
  },
  {
    method: 'get',
    path: '/admin/installations/{id}/timeline',
    operationId: 'getInstallationTimeline',
    tag: 'Operador',
    summary: 'Linha do tempo da instalação, paginada',
    description:
      'Junta, do mais recente para o mais antigo: tentativas de instalação, eventos enviados ao app (com as 5 últimas entregas), compras avulsas e ações de operador sobre a instalação. Sem payload completo dos eventos.',
    security: 'admin',
    pathParams: installationId,
    query: [
      ...PAGE_QUERY,
      {
        name: 'kind',
        description:
          'Tipos separados por vírgula: `install_attempt`, `event`, `purchase`, `admin_action`',
      },
      ...PERIOD_QUERY,
    ],
    responses: { 200: json('Itens', res.timeline) },
    errors: ['INSTALLATION_NOT_FOUND'],
  },
  {
    method: 'post',
    path: '/admin/events/resend',
    operationId: 'resendEvents',
    tag: 'Operador',
    summary:
      'Reenviar eventos (um `eventId` ou uma janela por app e/ou instalação)',
    description:
      'Reabre a janela de reenvio de 24 h dos eventos selecionados. O seletor por filtro aceita `appCode` e/ou `installationId` (pelo menos um). Com `dryRun: true` só responde `{ matched, sample }` (quantidade e até 5 `eventId`), sem alterar nada e sem exigir motivo. O reenvio em lote (por filtro, sem `dryRun`) exige `X-Admin-Reason` e é recusado com `RESEND_TOO_LARGE` acima de 5000 eventos.',
    security: 'admin',
    body: { schema: req.resend },
    responses: {
      200: json(
        'Quantidade reenfileirada, ou a prévia do `dryRun`',
        res.resend,
      ),
    },
    errors: [['RESEND_TOO_LARGE', 422]],
  },
  {
    method: 'post',
    path: '/admin/signing-keys/rotate',
    operationId: 'rotateSigningKey',
    tag: 'Operador',
    summary: 'Gerar nova chave de assinatura do JWT',
    description:
      'A chave entra no JWKS já, mas só passa a assinar após `leadMinutes` — tempo para os apps atualizarem o cache do JWKS.',
    security: 'admin',
    body: { schema: req.rotateSigningKey, required: false },
    responses: { 201: json('Chave criada', res.signingKey) },
  },
  {
    method: 'post',
    path: '/admin/sweeps/{kind}',
    operationId: 'runSweep',
    tag: 'Operador',
    summary: 'Rodar varredura de reconciliação agora',
    security: 'admin',
    pathParams: { kind: '`stripe` ou `spa`' },
    responses: { 200: json('Resultado da varredura', res.sweep) },
    errors: ['NOT_FOUND'],
  },

  // Aba da SPA 1060 (placement): só dentro do portal CRMThink, sem login próprio.
  {
    method: 'get',
    path: '/placement/installation',
    operationId: 'getPlacementHint',
    tag: 'Operador',
    summary: 'Aba da SPA 1060: acesso direto (só orienta)',
    description:
      'Fora do Bitrix a rota só explica como abrir a aba e nunca mostra dados de instalação.',
    security: 'none',
    responses: {
      200: { description: 'Página HTML', contentType: 'text/html' },
    },
  },
  {
    method: 'post',
    path: '/placement/installation',
    operationId: 'openPlacement',
    tag: 'Operador',
    summary: 'Abrir a aba da instalação (POST do Bitrix)',
    description:
      'Handler do placement `CRM_DYNAMIC_1060_DETAIL_TAB`, chamado pelo Bitrix ao abrir a aba. O `AUTH_ID` é validado no portal configurado (`PLACEMENT_PORTAL_DOMAIN`) com `user.current` e `user.admin`; o `DOMAIN` do corpo só é conferido, nunca usado para validar. Responde HTML: a página, ou uma mensagem em 400 (corpo incompleto), 403 (portal diferente, token recusado ou usuário sem acesso), 404 (aba desligada ou item sem instalação) e 503 (Bitrix indisponível). A página só pode ser embutida pelo portal (`frame-ancestors`).',
    security: 'none',
    body: {
      schema: req.placementOpen,
      contentType: 'application/x-www-form-urlencoded',
    },
    responses: {
      200: { description: 'Página da instalação', contentType: 'text/html' },
      400: { description: 'Corpo incompleto (HTML)', contentType: 'text/html' },
      403: { description: 'Acesso negado (HTML)', contentType: 'text/html' },
      404: {
        description: 'Aba desligada ou item sem instalação (HTML)',
        contentType: 'text/html',
      },
      503: {
        description: 'Bitrix indisponível (HTML)',
        contentType: 'text/html',
      },
    },
  },
  {
    method: 'get',
    path: '/placement/assets/app.css',
    operationId: 'getPlacementCss',
    tag: 'Operador',
    summary: 'Estilo da aba',
    security: 'none',
    responses: { 200: { description: 'CSS', contentType: 'text/css' } },
  },
  {
    method: 'get',
    path: '/placement/assets/app.js',
    operationId: 'getPlacementScript',
    tag: 'Operador',
    summary: 'Script da aba',
    security: 'none',
    responses: {
      200: { description: 'JavaScript', contentType: 'application/javascript' },
    },
  },
  {
    method: 'get',
    path: '/placement/api/installations/{id}',
    operationId: 'getPlacementInstallation',
    tag: 'Operador',
    summary: 'Aba: detalhe da instalação',
    description:
      'Mesmo conteúdo de `GET /admin/installations/{id}`, com a sessão curta da aba. Só vale para a instalação da sessão.',
    security: 'placementSession',
    pathParams: installationId,
    responses: { 200: json('Instalação', res.adminInstallation) },
    errors: ['INSTALLATION_NOT_FOUND'],
  },
  {
    method: 'get',
    path: '/placement/api/installations/{id}/billing',
    operationId: 'getPlacementBilling',
    tag: 'Operador',
    summary: 'Aba: assinaturas, compras e faturas do cliente unificado',
    description:
      'Assinaturas do SPA 1142 e, do Stripe, clientes, assinaturas, faturas e cobranças (com reembolsos) de **todos** os clientes ligados por `metadata.duplicate_of`. Só leitura. Se o Stripe falhar, `customers.status` vem `unavailable` e só o portal é devolvido. O conjunto de clientes vem de cache de ~60 s (`customers.readAt`).',
    security: 'placementSession',
    pathParams: installationId,
    responses: { 200: json('Cobrança unificada', res.placementBilling) },
    errors: ['INSTALLATION_NOT_FOUND'],
  },
  {
    method: 'get',
    path: '/placement/api/installations/{id}/timeline',
    operationId: 'getPlacementTimeline',
    tag: 'Operador',
    summary: 'Aba: linha do tempo da instalação',
    description: 'Mesmo conteúdo de `GET /admin/installations/{id}/timeline`.',
    security: 'placementSession',
    pathParams: installationId,
    query: [
      ...PAGE_QUERY,
      {
        name: 'kind',
        description:
          'Tipos separados por vírgula: `install_attempt`, `event`, `purchase`, `admin_action`',
      },
      ...PERIOD_QUERY,
    ],
    responses: { 200: json('Itens', res.timeline) },
    errors: ['INSTALLATION_NOT_FOUND', 'VALIDATION_ERROR'],
  },
  {
    method: 'post',
    path: '/placement/api/installations/{id}/trial',
    operationId: 'placementStartTrial',
    tag: 'Operador',
    summary: 'Aba: conceder trial',
    description:
      'Mesmas regras de `POST /admin/installations/{id}/trial`. Auditado com o usuário do Bitrix.',
    security: 'placementSession',
    pathParams: installationId,
    body: { schema: req.trialRequest, required: false },
    responses: { 201: json('Trial iniciado', res.trialStarted) },
    errors: [
      'INSTALLATION_NOT_FOUND',
      'APP_NOT_FOUND',
      'TRIAL_NOT_CONFIGURED',
      'TRIAL_ALREADY_USED',
      'SUBSCRIPTION_ALREADY_EXISTS',
      'BILLING_BUSY',
    ],
  },
  {
    method: 'post',
    path: '/placement/api/installations/{id}/subscriptions',
    operationId: 'placementCreateManualSubscription',
    tag: 'Operador',
    summary: 'Aba: criar assinatura manual ou bonificação',
    description:
      'Mesmas regras de `POST /admin/installations/{id}/subscriptions` (inclusive só em produção). O motivo é obrigatório e fica na auditoria.',
    security: 'placementSession',
    pathParams: installationId,
    body: { schema: req.createManualSubscription },
    responses: {
      201: json('Assinatura criada', res.manualSubscriptionCreated),
    },
    errors: [
      'INSTALLATION_NOT_FOUND',
      ['INSTALLATION_NOT_ACTIVE', 409],
      'PLAN_NOT_FOUND',
      'PLAN_INACTIVE',
      'PLAN_TYPE_MISMATCH',
      'INVALID_PERIOD',
      'SUBSCRIPTION_ALREADY_EXISTS',
      'SUBSCRIPTIONS_READ_ONLY',
      'SUBSCRIPTION_WRITE_FAILED',
      'BILLING_BUSY',
    ],
  },
  {
    method: 'post',
    path: '/placement/api/installations/{id}/token/refresh',
    operationId: 'placementForceTokenRefresh',
    tag: 'Operador',
    summary: 'Aba: forçar a renovação do token do Bitrix',
    description:
      'Mesmas regras de `POST /admin/installations/{id}/token/refresh`. Nunca devolve o token.',
    security: 'placementSession',
    pathParams: installationId,
    responses: { 200: json('Token renovado', res.tokenRefreshed) },
    errors: [
      'INSTALLATION_NOT_FOUND',
      ['INSTALLATION_NOT_ACTIVE', 409],
      'TOKEN_REFRESH_FAILED',
      'BITRIX_UNAVAILABLE',
      'TOKEN_REFRESH_BUSY',
      'AUTH_ERROR',
    ],
  },
  {
    method: 'post',
    path: '/placement/api/installations/{id}/events/{eventId}/resend',
    operationId: 'placementResendEvent',
    tag: 'Operador',
    summary: 'Aba: reenviar um evento da instalação',
    description:
      'Reabre a janela de reenvio de 24 h de um evento **desta** instalação; evento de outra instalação responde `NOT_FOUND`.',
    security: 'placementSession',
    pathParams: { ...installationId, eventId: 'Id do evento (UUID)' },
    responses: { 200: json('Evento reenfileirado', res.placementEventResend) },
    errors: ['NOT_FOUND', 'VALIDATION_ERROR'],
  },
]

export const ADMIN_TAG: Tag = 'Operador'

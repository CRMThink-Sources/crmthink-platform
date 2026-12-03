import z from 'zod'
import { ALL_EVENT_TYPES } from '@/modules/events/domain/event'
import {
  installThemeSchema,
  type RegisteredApp,
} from '@/modules/registry/domain/app'
import type { InstallationResponse } from '@/modules/installations/application/installation-queries'
import type { InstallOutcome } from '@/modules/installations/application/install-service'
import type { SessionResponse } from '@/modules/installations/application/session-service'
import type { TokenResponse } from '@/modules/installations/application/token-vault'
import type { ItemResponse } from '@/modules/billing/application/items-service'
import type { PlanResponse } from '@/modules/billing/application/plan-catalog'
import type {
  CatalogPlanView,
  CatalogProductView,
  CatalogView,
  PlanUsage,
  ProductUsage,
} from '@/modules/billing/application/catalog-admin'
import type {
  IssuedAccess,
  OperatorView,
} from '@/modules/backoffice/domain/operator'

/**
 * Schemas das respostas. Não rodam em produção: servem ao OpenAPI e aos testes de
 * integração, que conferem cada resposta com eles (`contract-check.ts`). Respostas dos
 * apps são `strictObject` — campo novo sem documentação quebra teste. `satisfies`
 * amarra ao tipo do serviço, quando ele existe.
 */

const isoDate = z.string().datetime({ offset: true })
const list = <T extends z.ZodType>(item: T) =>
  z.strictObject({ items: z.array(item) })
/** Listagem paginada por cursor do backoffice. */
const page = <T extends z.ZodType>(item: T) =>
  z.strictObject({
    items: z.array(item),
    nextCursor: z
      .string()
      .nullable()
      .describe('Envie em `cursor` para a próxima página; `null` na última'),
  })

// Infraestrutura

export const healthSchema = z.strictObject({ status: z.literal('ok') })

export const readinessSchema = z.strictObject({
  ok: z.boolean(),
  checks: z
    .object({
      database: z.string(),
      redis: z.string().optional(),
      signingKey: z.string(),
      spaConfig: z.object({
        ok: z.boolean(),
        checkedAt: isoDate.nullable(),
        problems: z.array(z.unknown()).optional(),
      }),
    })
    .describe('`"ok"` ou a mensagem de erro de cada dependência'),
})

// Instalação e sessão

export const installationStatusSchema = z.enum([
  'INSTALLING',
  'INSTALL_PENDING',
  'ACTIVE',
  'UNINSTALLED',
  'AUTH_ERROR',
])

export const installOutcomeSchema = z.strictObject({
  installationId: z.number().int(),
  status: z.enum(['ACTIVE', 'INSTALL_PENDING']),
  error: z
    .string()
    .optional()
    .describe('Motivo quando o instalador do app falhou (`INSTALL_PENDING`)'),
}) satisfies z.ZodType<InstallOutcome>

export const bitrixEventResultSchema = z.strictObject({
  handled: z.enum([
    'application-token-stored',
    'application-token-pending',
    'uninstalled',
    'already-uninstalled',
    'app-inactive',
    'ignored',
  ]),
})

export const jwksSchema = z.strictObject({
  keys: z.array(
    z
      .object({
        kty: z.literal('RSA'),
        kid: z.string(),
        alg: z.literal('RS256'),
        use: z.literal('sig').optional(),
        n: z.string(),
        e: z.string(),
      })
      .describe('Chave pública RSA (JWK)'),
  ),
})

export const sessionSchema = z.strictObject({
  token: z.string().describe('JWT RS256; validar com o JWKS, `aud` = appCode'),
  expiresAt: isoDate,
  installationId: z.number().int(),
  user: z.strictObject({
    id: z.string(),
    name: z.string(),
    isAdmin: z.boolean(),
  }),
}) satisfies z.ZodType<SessionResponse>

export const installationSchema = z.strictObject({
  installationId: z.number().int(),
  appCode: z.string(),
  memberId: z.string(),
  domain: z.string(),
  status: installationStatusSchema,
  applicationToken: z
    .string()
    .nullable()
    .describe(
      '`application_token` do Bitrix, para validar eventos que o app recebe',
    ),
}) satisfies z.ZodType<InstallationResponse>

export const installationListSchema = list(installationSchema)

export const tokenSchema = z.strictObject({
  accessToken: z.string(),
  expiresAt: isoDate,
  domain: z.string(),
  clientEndpoint: z
    .string()
    .nullable()
    .describe('Endpoint REST do portal (`https://<domínio>/rest/`)'),
}) satisfies z.ZodType<TokenResponse>

// Cobrança

const planInterval = z.enum(['monthly', 'quarterly', 'semiannual', 'yearly'])
const planType = z.enum(['subscription', 'one_time'])
const subscriptionStatus = z.enum([
  'trialing',
  'active',
  'past_due',
  'cancelled',
  'trial_expired',
])
const modality = z.enum(['stripe', 'manual'])

export const planSchema = z.strictObject({
  id: z.number().int(),
  productId: z.number().int(),
  productName: z.string(),
  name: z.string(),
  amount: z
    .number()
    .int()
    .describe(
      'Centavos, como cadastrado no CRM (o valor cobrado vem do Stripe)',
    ),
  interval: planInterval.nullable(),
  type: planType,
  trial: z.boolean(),
}) satisfies z.ZodType<PlanResponse>

export const planListSchema = list(planSchema)

export const currentSubscriptionSchema = z.strictObject({
  subscriptionId: z.number().int(),
  status: subscriptionStatus,
  modality,
  plan: z.union([
    z.strictObject({
      id: z.number().int(),
      name: z.string(),
      interval: planInterval.nullable(),
      type: planType,
      amount: z.number(),
    }),
    z
      .strictObject({ id: z.number().int() })
      .describe('Plano fora do catálogo atual: só o id'),
  ]),
  periodStart: isoDate,
  periodEnd: isoDate,
  cancelAtPeriodEnd: z.boolean(),
  trial: z.strictObject({
    used: z.boolean(),
    endsAt: isoDate.nullable(),
  }),
  version: z
    .number()
    .int()
    .describe(
      'Cresce a cada decisão; compare com `subscription.version` dos eventos',
    ),
})

export const checkoutSessionSchema = z.strictObject({
  clientSecret: z
    .string()
    .describe('Para `initEmbeddedCheckout({ clientSecret })` no frontend'),
  sessionId: z.string(),
  purchaseId: z.number().int().optional().describe('Só em `intent=purchase`'),
})

export const billingPortalSchema = z.strictObject({
  url: z.string().url().describe('Abrir em aba nova'),
})

export const changePlanResultSchema = z.union([
  z.strictObject({
    subscriptionId: z.number().int(),
    planId: z.number().int(),
    effective: z.literal('immediate'),
    remainingFraction: z
      .number()
      .describe('Fração restante do período, base da cobrança proporcional'),
  }),
  z.strictObject({
    subscriptionId: z.number().int(),
    planId: z.number().int(),
    effective: z.literal('next_period'),
    effectiveAt: isoDate,
  }),
])

export const itemSchema = z.strictObject({
  itemId: z.number().int(),
  subscriptionId: z.number().int(),
  externalRef: z.string().nullable(),
  title: z.string(),
  status: z.enum(['active', 'cancelled']),
  billable: z.boolean(),
  metadata: z.record(z.string(), z.unknown()),
  deletedAt: isoDate.nullable(),
}) satisfies z.ZodType<ItemResponse>

export const itemListSchema = list(itemSchema)

// Webhooks recebidos

export const stripeWebhookResultSchema = z.strictObject({
  received: z.literal(true),
  outcome: z.enum(['queued', 'duplicate', 'ignored']),
})

export const spaEventResultSchema = z.strictObject({ handled: z.boolean() })

// Operador

export const appSchema = z.strictObject({
  appCode: z.string(),
  name: z.string(),
  logoUrl: z.string().nullable(),
  installTheme: installThemeSchema.nullable(),
  bitrixClientId: z.string(),
  bitrixAppCode: z.string().nullable(),
  scopes: z.array(z.string()),
  installerUrl: z.string().nullable(),
  webhookUrl: z.string().nullable(),
  trialDays: z.number().int(),
  trialOnInstall: z.boolean(),
  trialPlanId: z.number().int().nullable(),
  productSpaIds: z.array(z.number().int()),
  active: z.boolean(),
}) satisfies z.ZodType<RegisteredApp>

export const appListSchema = list(appSchema)

export const appCreatedSchema = z.strictObject({
  app: appSchema,
  credentials: z.strictObject({
    apiKey: z.string(),
    webhookSecret: z.string(),
  }),
  notice: z.string(),
})

export const apiKeyRotatedSchema = z.strictObject({
  apiKey: z.string(),
  previousValidUntil: isoDate,
})

export const webhookSecretRevealedSchema = z.strictObject({
  webhookSecret: z.string().describe('Segredo de webhook atual'),
})

export const webhookSecretRotatedSchema = z.strictObject({
  webhookSecret: z.string(),
  previousValidUntil: isoDate,
})

export const trialStartedSchema = z.strictObject({
  subscriptionId: z.number().int(),
  trialEndsAt: isoDate,
})

export const webhookEndpointSchema = z.strictObject({
  id: z.number().int(),
  name: z.string(),
  url: z.string().describe('URL HTTPS que recebe os eventos'),
  eventTypes: z.array(z.enum(ALL_EVENT_TYPES)),
  appCodes: z.array(z.string()).describe('Apps de interesse; vazio = todos'),
  active: z.boolean(),
  createdAt: isoDate,
  updatedAt: isoDate,
})

export const webhookEndpointListSchema = list(
  webhookEndpointSchema.extend({
    pendingDeliveries: z.number().int(),
    deadDeliveries: z.number().int(),
  }),
)

export const webhookEndpointCreatedSchema = z.strictObject({
  endpoint: webhookEndpointSchema,
  secret: z
    .string()
    .describe('Segredo de assinatura, exibido uma única vez (sem cache)'),
  notice: z.string(),
})

export const webhookEndpointSecretRotatedSchema = z.strictObject({
  endpoint: webhookEndpointSchema,
  secret: z
    .string()
    .describe('Segredo novo, exibido uma única vez (sem cache)'),
  previousValidUntil: isoDate.describe(
    'Até quando o segredo anterior continua assinando em paralelo',
  ),
  notice: z.string(),
})

export const webhookDeliveryListSchema = page(
  z.strictObject({
    id: z.number().int(),
    eventId: z.string(),
    eventType: z.string(),
    installationId: z.number().int(),
    appCode: z.string(),
    status: z.enum(['pending', 'delivered', 'dead']),
    attempts: z.number().int(),
    nextAttemptAt: isoDate,
    deliveredAt: isoDate.nullable(),
    deadAt: isoDate.nullable(),
    createdAt: isoDate,
    attemptLog: z
      .array(
        z.strictObject({
          attempt: z.number().int(),
          statusCode: z.number().int().nullable(),
          error: z.string().nullable(),
          nextAttemptAt: isoDate.nullable(),
          deliveredAt: isoDate.nullable(),
          createdAt: isoDate,
        }),
      )
      .describe(
        'As 3 tentativas mais recentes, da mais nova para a mais antiga',
      ),
  }),
)

export const webhookDeliveryResendSchema = z.strictObject({
  id: z.number().int(),
  status: z.literal('pending'),
})

export const webhookResendDeadResultSchema = z.strictObject({
  matched: z.number().int().describe('Entregas mortas do destinatário'),
  requeued: z
    .number()
    .int()
    .describe('Quantas voltaram à fila (0 em `dryRun`)'),
})

export const paymentNoticeResultSchema = z.strictObject({
  subscriptionId: z.number().int(),
  status: z.literal('active'),
  periodStart: isoDate,
  periodEnd: isoDate,
  duplicate: z
    .boolean()
    .describe(
      '`true` quando o aviso já tinha sido aplicado: nada foi renovado de novo',
    ),
})

export const paymentIntegrationSchema = z.strictObject({
  id: z.number().int(),
  name: z.string(),
  keyPrefix: z
    .string()
    .describe('Primeiros caracteres da chave, só para identificá-la'),
  active: z.boolean(),
  lastUsedAt: isoDate.nullable(),
  createdAt: isoDate,
})

export const paymentIntegrationListSchema = list(paymentIntegrationSchema)

export const paymentIntegrationKeySchema = z.strictObject({
  integration: paymentIntegrationSchema,
  apiKey: z.string().describe('Chave completa, exibida uma única vez'),
  notice: z.string(),
})

export const manualSubscriptionCreatedSchema = z.strictObject({
  subscriptionId: z.number().int(),
  status: z.literal('active'),
  modality: z.literal('manual'),
  planId: z.number().int(),
  periodStart: isoDate,
  periodEnd: isoDate,
})

export const installAttemptListSchema = list(
  z.looseObject({
    id: z.number().int(),
    installationId: z.number().int(),
    step: z.string(),
    status: z.string(),
    error: z.string().nullable(),
    createdAt: isoDate,
  }),
)

export const outboxEventListSchema = page(
  z.looseObject({
    eventId: z.string(),
    seq: z.number().int(),
    appCode: z.string(),
    type: z.string(),
    installationId: z.number().int(),
    status: z.enum(['pending', 'delivered', 'dead']),
    attempts: z.number().int(),
    payload: z.unknown().describe('Envelope entregue ao app'),
    deliveries: z
      .array(
        z.looseObject({
          attempt: z.number().int(),
          statusCode: z.number().int().nullable(),
          error: z.string().nullable(),
        }),
      )
      .describe('Até as 3 tentativas mais recentes'),
  }),
)

export const stripeEventListSchema = page(
  z.strictObject({
    eventId: z.string(),
    type: z.string(),
    appCode: z.string().nullable(),
    status: z.string(),
    attempts: z.number().int(),
    error: z.string().nullable(),
    receivedAt: isoDate,
    processedAt: isoDate.nullable(),
  }),
)

export const resendResultSchema = z.union([
  z.strictObject({
    requeued: z.number().int().describe('Eventos recolocados na fila'),
  }),
  z
    .strictObject({
      matched: z.number().int().describe('Eventos que o filtro selecionaria'),
      sample: z.array(z.string()).max(5).describe('Até 5 `eventId` de amostra'),
    })
    .describe('Resposta do `dryRun`: nada foi alterado'),
])

export const tokenRefreshedSchema = z.strictObject({
  expiresAt: isoDate.describe('Validade do novo token'),
  health: z
    .enum(['ok', 'refresh_failing'])
    .describe('Saúde da credencial após a renovação'),
})

export const signingKeyRotatedSchema = z.strictObject({
  kid: z.string(),
  activatesAt: isoDate,
})

export const sweepResultSchema = z.strictObject({
  fixed: z.number().int(),
  errors: z.number().int(),
  checked: z.number().int().optional().describe('Só na varredura `stripe`'),
  detail: z
    .union([
      z.strictObject({ checked: z.number().int() }),
      z.strictObject({ since: isoDate }),
    ])
    .describe('`{checked}` na `stripe`; `{since}` (início da janela) na `spa`'),
})

// Backoffice: acesso e operadores

export const operatorSchema = z.strictObject({
  id: z.number().int(),
  email: z.string(),
  name: z.string(),
  role: z.enum(['viewer', 'operator']),
  active: z.boolean(),
  mustChangePassword: z
    .boolean()
    .describe('Senha provisória: só `POST /admin/auth/password` é permitido'),
  totpConfigured: z
    .boolean()
    .describe(
      '`false` até o operador cadastrar o app autenticador no primeiro login',
    ),
  lockedUntil: isoDate.nullable(),
  lastLoginAt: isoDate.nullable(),
  createdAt: isoDate,
}) satisfies z.ZodType<OperatorView>

export const operatorListSchema = list(operatorSchema)

export const issuedAccessSchema = z.strictObject({
  operator: operatorSchema,
  temporaryPassword: z
    .string()
    .describe('Senha provisória. Só aparece nesta resposta.'),
}) satisfies z.ZodType<IssuedAccess>

const authenticatedSchema = z.strictObject({
  step: z.literal('authenticated'),
  operator: operatorSchema,
  expiresAt: isoDate.describe(
    'Fim da validade máxima da sessão; antes disso ela expira após o tempo de inatividade',
  ),
})

const trustedDeviceDays = z
  .number()
  .int()
  .describe(
    'Dias em que "lembrar este navegador" dispensa o código; `0` quando o recurso está desligado',
  )

export const loginStepSchema = z.union([
  z.strictObject({
    step: z.literal('totp'),
    challenge: z
      .string()
      .describe('Desafio de uso único, válido por 5 minutos'),
    trustedDeviceDays,
  }),
  z.strictObject({
    step: z.literal('totp-setup'),
    challenge: z
      .string()
      .describe('Desafio de uso único, válido por 5 minutos'),
    secret: z
      .string()
      .describe(
        'Segredo novo em base32, só nesta resposta. Só é gravado na conta depois do primeiro código válido.',
      ),
    otpauthUri: z
      .string()
      .describe(
        'URI `otpauth://` do segredo, para o QR code do app autenticador',
      ),
    trustedDeviceDays,
  }),
  authenticatedSchema,
])

export const totpResultSchema = authenticatedSchema

export const whoAmISchema = z.union([
  z.strictObject({
    kind: z.literal('operator'),
    actor: z.string().describe('`operator:<id>`, como na auditoria'),
    role: z.enum(['viewer', 'operator']),
    operator: operatorSchema,
  }),
  z.strictObject({
    kind: z.literal('token'),
    actor: z.string().describe('`token:<prefixo>`, como na auditoria'),
    role: z.literal('operator'),
  }),
])

export const passwordChangedSchema = z.strictObject({
  operator: operatorSchema,
})

// Backoffice: leituras

const tokenHealth = z
  .enum(['ok', 'refresh_failing', 'missing'])
  .describe(
    '`missing`: sem credencial; `refresh_failing`: a última renovação falhou',
  )

const adminInstallationItem = z.strictObject({
  id: z.number().int(),
  appCode: z.string(),
  domain: z.string(),
  memberId: z.string(),
  status: installationStatusSchema,
  installedAt: isoDate,
  activatedAt: isoDate.nullable(),
  uninstalledAt: isoDate.nullable(),
  trialUsed: z.boolean(),
  tokenHealth,
})

export const adminInstallationPageSchema = page(adminInstallationItem)

export const adminInstallationDetailSchema = adminInstallationItem.extend({
  app: z
    .strictObject({
      appCode: z.string(),
      name: z.string(),
      active: z.boolean(),
    })
    .nullable(),
  spaItemId: z.number().int().nullable(),
  contact: z.unknown().nullable(),
  everActivated: z.boolean(),
  pendingReinstall: z.boolean(),
  updatedAt: isoDate,
  token: z.union([
    z.strictObject({
      health: tokenHealth,
      expiresAt: isoDate,
      refreshFailures: z.number().int(),
      lastRefreshError: z.string().nullable(),
      clientEndpoint: z.string().nullable(),
      updatedAt: isoDate,
    }),
    z.strictObject({ health: z.literal('missing') }),
  ]),
  events: z.strictObject({
    pending: z.number().int(),
    delivered: z.number().int(),
    dead: z.number().int(),
  }),
  subscription: z.union([
    z.strictObject({
      available: z.literal(true),
      current: currentSubscriptionSchema
        .nullable()
        .describe('`null`: instalação sem assinatura vigente'),
    }),
    z.strictObject({
      available: z.literal(false),
      reason: z.string(),
    }),
  ]),
})

export const timelinePageSchema = page(
  z.strictObject({
    kind: z.enum(['install_attempt', 'event', 'purchase', 'admin_action']),
    occurredAt: isoDate,
    summary: z.string(),
    ref: z.strictObject({ type: z.string(), id: z.string() }),
    data: z
      .record(z.string(), z.unknown())
      .describe(
        'Campos do tipo: etapa e erro, tipo e entregas do evento, compra, ação',
      ),
  }),
)

export const auditPageSchema = page(
  z.strictObject({
    id: z.number().int(),
    actor: z
      .string()
      .describe('`operator:<id>`, `token:<prefixo>` ou `anonymous`'),
    actorRole: z.string().nullable(),
    action: z.string(),
    targetType: z.string().nullable(),
    targetId: z.string().nullable(),
    statusCode: z.number().int().nullable(),
    errorCode: z.string().nullable(),
    summary: z.unknown().describe('Resumo com campos sensíveis mascarados'),
    ip: z.string().nullable(),
    userAgent: z.string().nullable(),
    requestId: z.string().nullable(),
    createdAt: isoDate,
  }),
)

export const overviewSchema = z.strictObject({
  computedAt: isoDate,
  installations: z.array(
    z.strictObject({
      appCode: z.string(),
      status: z.string(),
      count: z.number().int(),
    }),
  ),
  events: z.strictObject({
    byApp: z.array(
      z.strictObject({
        appCode: z.string(),
        pending: z.number().int(),
        dead: z.number().int(),
      }),
    ),
    oldestPendingAt: isoDate.nullable(),
  }),
  stripeEvents: z.strictObject({
    failed: z.number().int(),
    dead: z.number().int(),
  }),
  credentialsRefreshFailing: z.number().int(),
  trialsEndingSoon: z.strictObject({
    count: z.number().int(),
    items: z.array(
      z.strictObject({
        installationId: z.number().int(),
        appCode: z.string(),
        subscriptionId: z.number().int().nullable(),
        trialEndsAt: isoDate,
      }),
    ),
  }),
  sweeps: z.array(
    z.strictObject({
      kind: z.string(),
      startedAt: isoDate,
      finishedAt: isoDate.nullable(),
      fixed: z.number().int(),
      errors: z.number().int(),
    }),
  ),
})

export const stripeEventDetailSchema = z.strictObject({
  eventId: z.string(),
  type: z.string(),
  appCode: z.string().nullable(),
  status: z.string(),
  attempts: z.number().int(),
  error: z.string().nullable(),
  receivedAt: isoDate,
  processedAt: isoDate.nullable(),
  payload: z.unknown().describe('Evento cru do Stripe'),
})

// Catálogo (backoffice)

export const catalogPlanSchema = z.strictObject({
  id: z.number().int().describe('Id do item no SPA de planos'),
  productId: z.number().int(),
  name: z.string(),
  amount: z.number().int().describe('Centavos'),
  interval: z.enum(['monthly', 'quarterly', 'semiannual', 'yearly']).nullable(),
  isTrial: z
    .boolean()
    .describe('Plano sem id de preço em nenhum ambiente é o de trial'),
  active: z.boolean(),
  priceHomolog: z.string().nullable(),
  priceProduction: z.string().nullable(),
  valid: z
    .boolean()
    .describe(
      '`false` quando o cadastro no portal está incompleto ou inconsistente',
    ),
  problems: z.array(z.string()).describe('Motivos de `valid:false`, em pt-BR'),
}) satisfies z.ZodType<CatalogPlanView>

export const catalogProductSchema = z.strictObject({
  id: z.number().int().describe('Id do item no SPA de produtos'),
  name: z.string(),
  billingModel: z
    .string()
    .describe(
      'Id de enum cru do portal (ex.: `13605`); vazio se o produto não tem modelo',
    ),
  billingModelKey: z
    .enum(['standard', 'per_unit', 'one_time'])
    .nullable()
    .describe(
      'Valor simbólico aceito por `POST`/`PATCH` (`billingModel`); `null` quando o id cru não é um modelo conhecido',
    ),
  kind: z.enum(['subscription', 'one_time']).nullable(),
  active: z.boolean(),
  valid: z.boolean(),
  problems: z.array(z.string()),
  apps: z.array(z.string()).describe('Apps vinculados ao produto'),
  plans: z.array(catalogPlanSchema),
}) satisfies z.ZodType<CatalogProductView>

export const catalogViewSchema = z.strictObject({
  writable: z
    .boolean()
    .describe(
      '`true` só em produção: nos demais ambientes o catálogo é leitura',
    ),
  products: z.array(catalogProductSchema),
  orphanPlans: z
    .array(catalogPlanSchema)
    .describe('Planos cujo produto não existe: sempre `valid:false`'),
}) satisfies z.ZodType<CatalogView>

export const productUsageSchema = z.strictObject({
  apps: z.array(z.string()),
  plans: z.number().int(),
}) satisfies z.ZodType<ProductUsage>

export const planUsageSchema = z.strictObject({
  subscriptions: z.strictObject({
    total: z.number().int(),
    active: z.number().int(),
  }),
  trialOfApps: z.array(z.string()),
}) satisfies z.ZodType<PlanUsage>

// Aba da SPA 1060 (placement)

export const placementBillingSchema = z.strictObject({
  customers: z.strictObject({
    status: z
      .enum(['ok', 'no_customer', 'unavailable'])
      .describe(
        '`no_customer`: nenhuma assinatura da instalação passou pelo Stripe; `unavailable`: o Stripe falhou ou limitou as chamadas',
      ),
    readAt: isoDate
      .nullable()
      .describe('Quando o Stripe foi consultado (cache de ~60 s)'),
    originalId: z
      .string()
      .nullable()
      .describe('Raiz da cadeia de `duplicate_of`'),
    warnings: z.array(
      z.enum([
        'customer_not_found',
        'original_not_found',
        'cycle',
        'truncated',
      ]),
    ),
    items: z.array(
      z.strictObject({
        id: z.string(),
        email: z.string().nullable(),
        name: z.string().nullable(),
        duplicateOf: z
          .string()
          .nullable()
          .describe('`metadata.duplicate_of` do cliente no Stripe'),
        isSeed: z.boolean().describe('É o cliente ligado à instalação'),
        dashboardUrl: z.string().url(),
      }),
    ),
  }),
  portalSubscriptions: z
    .array(
      z.strictObject({
        id: z.number().int(),
        status: z.string(),
        modality: z.string(),
        planId: z.number().int(),
        planName: z
          .string()
          .nullable()
          .describe('Nome do plano no catálogo; nulo se não existe mais'),
        productName: z.string().nullable(),
        periodStart: isoDate,
        periodEnd: isoDate,
        cancelAtPeriodEnd: z.boolean(),
        gatewaySubscriptionId: z.string().nullable(),
      }),
    )
    .describe('Assinaturas do SPA 1142, da mais nova para a mais antiga'),
  availablePlans: z
    .array(
      z.strictObject({
        id: z.number().int(),
        productId: z.number().int(),
        productName: z.string(),
        name: z.string(),
        amount: z.number().int(),
        interval: z
          .enum(['monthly', 'quarterly', 'semiannual', 'yearly'])
          .nullable(),
        type: z.enum(['subscription', 'one_time']),
        trial: z.boolean(),
      }),
    )
    .describe('Planos ativos do app da instalação (para nova assinatura)'),
  stripeSubscriptions: z.array(
    z.strictObject({
      id: z.string(),
      customerId: z.string(),
      status: z.string(),
      periodEnd: isoDate.nullable(),
      cancelAtPeriodEnd: z.boolean(),
    }),
  ),
  invoices: z.array(
    z.strictObject({
      id: z.string(),
      customerId: z.string(),
      number: z.string().nullable(),
      status: z.string().nullable(),
      amountPaid: z.number().int(),
      currency: z.string(),
      createdAt: isoDate,
      hostedUrl: z.string().nullable(),
    }),
  ),
  charges: z
    .array(
      z.strictObject({
        id: z.string(),
        customerId: z.string(),
        amount: z.number().int(),
        amountRefunded: z.number().int(),
        currency: z.string(),
        paid: z.boolean(),
        description: z.string().nullable(),
        invoiceId: z.string().nullable(),
        createdAt: isoDate,
      }),
    )
    .describe(
      'Compras avulsas e cobranças de fatura; `amountRefunded > 0` indica reembolso',
    ),
})

export const placementEventResendSchema = z.strictObject({
  requeued: z
    .number()
    .int()
    .describe('Eventos reenfileirados (0 ou 1: o evento da rota)'),
})

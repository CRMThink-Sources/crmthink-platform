import express, {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express'
import z from 'zod'
import type { Db } from '@/shared/infra/prisma'
import {
  asyncHandler,
  badRequest,
  forbidden,
  HttpError,
  notFound,
  unauthorized,
} from '@/shared/http/errors'
import type { AdminAudit } from '@/modules/backoffice/application/audit'
import {
  tokenHealth,
  type InstallationReads,
} from '@/modules/backoffice/application/installation-reads'
import { readReason, requestMeta } from '@/modules/backoffice/http/gate'
import type { EventDelivery } from '@/modules/events/event-delivery'
import type { TokenVault } from '@/modules/installations/application/token-vault'
import {
  createManualSubscriptionSchema,
  type ManualSubscriptionService,
} from '@/modules/billing/application/manual-subscription-service'
import {
  trialRequestSchema,
  type TrialService,
} from '@/modules/billing/application/trial-service'
import {
  placementOpenSchema,
  type PlacementAuth,
} from '../application/placement-auth'
import type { PlacementBilling } from '../application/placement-billing'
import type {
  PlacementSession,
  PlacementSessions,
} from '../application/placement-session'
import { PLACEMENT_CSS, PLACEMENT_JS } from './placement-assets'
import { renderPlacementMessage, renderPlacementPage } from './placement-page'
import { isPlacementHighImpact, matchPlacementAction } from './placement-policy'

export type PlacementRoutesDeps = {
  portalDomain: string
  auth: PlacementAuth
  sessions: PlacementSessions
  audit: AdminAudit
  reads: InstallationReads
  billing: PlacementBilling
  trials: TrialService
  manualSubscriptions: ManualSubscriptionService
  vault: TokenVault
  delivery: EventDelivery
  db: Db
}

const SESSION_KEY = 'placementSession'

/** Só o portal CRMThink embute a página; nada além do próprio host carrega recurso. */
export const placementCsp = (portalDomain: string): string =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "connect-src 'self'",
    "img-src 'self' data:",
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors https://${portalDomain}`,
  ].join('; ')

function bearer(header: string | undefined): string | null {
  const match = /^Bearer\s+(.+)$/i.exec(header ?? '')
  return match?.[1]?.trim() || null
}

/** Texto para quem abriu a aba, por código (a mensagem técnica fica no log). */
function friendly(error: HttpError): string {
  switch (error.code) {
    case 'PLACEMENT_FORBIDDEN':
      return 'Seu usuário não tem acesso a esta página.'
    case 'BITRIX_UNAVAILABLE':
      return 'O Bitrix24 não respondeu. Reabra a aba em instantes.'
    case 'PLACEMENT_DISABLED':
      return 'Esta aba não está ativada nesta plataforma.'
    case 'BITRIX_TOKEN_REJECTED':
      // A mensagem traz o código do Bitrix (ex.: insufficient_scope = falta o escopo
      // `user_basic` no app local; depois de incluir, reinstale o app).
      return `${error.message}. Se for insufficient_scope, inclua o escopo user_basic no app local e reinstale-o.`
    case 'APP_INACTIVE':
      return 'O aplicativo não está cadastrado ou ativo na plataforma (confira PLACEMENT_APP_CODE e o cadastro do app).'
    case 'TOKEN_APP_MISMATCH':
      return 'O client_id do app no Bitrix não é o cadastrado na plataforma para este aplicativo.'
    case 'PLACEMENT_DOMAIN_NOT_ALLOWED':
      return 'Esta página só abre dentro do portal CRMThink configurado.'
    default:
      return `Não foi possível confirmar o acesso pelo portal CRMThink. Reabra a aba no Bitrix24. (código: ${error.code})`
  }
}

/** Caminho completo da requisição, sem a query (estável em qualquer ponto da cadeia). */
const pathOf = (req: Request): string => req.originalUrl.split('?')[0] ?? ''

const sessionOf = (res: Response): PlacementSession =>
  res.locals[SESSION_KEY] as PlacementSession

/** Grava a auditoria da ação quando a resposta termina, com o status real. */
function auditOnFinish(
  req: Request,
  res: Response,
  audit: AdminAudit,
  installationId: string,
): void {
  const json = res.json.bind(res)
  res.json = body => {
    const code = (body as { error?: { code?: unknown } } | undefined)?.error
      ?.code
    if (typeof code === 'string') res.locals.errorCode = code
    return json(body)
  }
  res.on('finish', () => {
    const session = sessionOf(res)
    const matched = matchPlacementAction(req.method, pathOf(req))
    void audit.record({
      ...requestMeta(req, res),
      actor: `bitrix:${session.userId}`,
      actorRole: 'operator',
      action: matched?.action ?? `${req.method} ${pathOf(req)}`,
      targetType: 'installation',
      targetId: installationId,
      statusCode: res.statusCode,
      errorCode: (res.locals.errorCode as string | undefined) ?? null,
      reason: (res.locals.auditReason as string | undefined) ?? null,
      summary: { via: 'placement', userName: session.name },
    })
  })
}

/**
 * Aba da SPA 1060. Nenhuma rota daqui usa a sessão do backoffice: a identidade vem do
 * token do Bitrix validado no portal (`PlacementAuth`) e a sessão curta da página só
 * vale para a instalação para a qual foi emitida.
 */
export function placementRoutes(deps: PlacementRoutesDeps): Router {
  const router = Router()
  const csp = placementCsp(deps.portalDomain)

  router.use('/placement', (_req, res, next) => {
    res.setHeader('Content-Security-Policy', csp)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    next()
  })

  router.get('/placement/assets/app.css', (_req, res) => {
    res.type('text/css').send(PLACEMENT_CSS)
  })
  router.get('/placement/assets/app.js', (_req, res) => {
    res.type('application/javascript').send(PLACEMENT_JS)
  })

  // GET direto (fora do Bitrix): só orienta, nunca mostra dados.
  router.get('/placement/installation', (_req, res) => {
    res
      .type('html')
      .send(
        renderPlacementMessage(
          'Instalação',
          'Abra esta página pela aba da instalação no SPA 1060, dentro do Bitrix24.',
        ),
      )
  })

  router.post(
    '/placement/installation',
    express.urlencoded({ extended: false, limit: '32kb' }),
    asyncHandler(async (req, res) => {
      // O Bitrix manda o DOMAIN na query do manipulador; o corpo vale se trouxer um.
      const parsed = placementOpenSchema.safeParse({
        ...(typeof req.query.DOMAIN === 'string'
          ? { DOMAIN: req.query.DOMAIN }
          : {}),
        ...req.body,
      })
      if (!parsed.success) {
        res
          .status(400)
          .type('html')
          .send(
            renderPlacementMessage(
              'Instalação',
              'Requisição incompleta. Reabra a aba no Bitrix24.',
              'bad',
            ),
          )
        return
      }
      try {
        const opened = await deps.auth.open(parsed.data, requestMeta(req, res))
        if (opened.status === 'installation_not_found') {
          res
            .status(404)
            .type('html')
            .send(
              renderPlacementMessage(
                'Instalação não encontrada',
                'Este item da SPA 1060 não está vinculado a uma instalação.',
              ),
            )
          return
        }
        if (opened.status === 'setup') {
          const { bind } = opened
          const text =
            bind.status === 'failed'
              ? `O Bitrix recusou o registro da aba (${bind.code}). Confira se o app tem o escopo "placement" e reabra.`
              : bind.status === 'already_bound'
                ? 'A aba "Instalação CRMThink" já está registrada. Abra um item da SPA 1060 para usá-la.'
                : 'Aba "Instalação CRMThink" registrada. Abra um item da SPA 1060 para usá-la.'
          res
            .type('html')
            .send(
              renderPlacementMessage(
                'Configuração da aba',
                text,
                bind.status === 'failed' ? 'bad' : 'ok',
              ),
            )
          return
        }
        res.type('html').send(
          renderPlacementPage({
            installationId: opened.installation.installationId,
            token: opened.token,
            expiresAt: opened.expiresAt,
            userName: opened.user.name,
          }),
        )
      } catch (error) {
        if (!(error instanceof HttpError)) throw error
        res
          .status(error.status)
          .type('html')
          .send(
            renderPlacementMessage(
              'Acesso não confirmado',
              friendly(error),
              error.status >= 500 ? 'bad' : 'warn',
            ),
          )
      }
    }),
  )

  // ─── API da página (JSON, sessão curta em `Authorization`) ───
  const api = Router()
  api.use('/placement/api', express.json({ limit: '32kb' }))

  const requireSession: RequestHandler = asyncHandler(
    async (req: Request, res: Response, next: NextFunction) => {
      const token = bearer(req.headers.authorization)
      if (!token) throw unauthorized('Sessão da página ausente')
      res.locals[SESSION_KEY] = await deps.sessions.verify(token)
      const session = sessionOf(res)
      const installationId = req.params.id ?? ''
      const mutating = req.method !== 'GET'
      // O ator já é conhecido: tudo que muda algo fica na trilha, inclusive o negado.
      if (mutating) auditOnFinish(req, res, deps.audit, installationId)
      if (String(session.installationId) !== installationId) {
        throw forbidden(
          'PLACEMENT_SESSION_MISMATCH',
          'A sessão desta página é de outra instalação',
        )
      }
      if (mutating) {
        const reason = readReason(req)
        if (reason) res.locals.auditReason = reason
        else if (isPlacementHighImpact(req.method, pathOf(req))) {
          throw badRequest(
            'REASON_REQUIRED',
            'Esta ação exige um motivo (header X-Admin-Reason)',
          )
        }
      }
      next()
    },
  )
  const base = '/placement/api/installations/:id'
  api.use(base, requireSession)

  const installationId = (req: Request): number => Number(req.params.id)

  api.get(
    base,
    asyncHandler(async (req, res) => {
      res.json(await deps.reads.detail(installationId(req)))
    }),
  )

  api.get(
    `${base}/billing`,
    asyncHandler(async (req, res) => {
      res.json(await deps.billing.forInstallation(installationId(req)))
    }),
  )

  api.get(
    `${base}/timeline`,
    asyncHandler(async (req, res) => {
      res.json(await deps.reads.timeline(installationId(req), req.query))
    }),
  )

  api.post(
    `${base}/trial`,
    asyncHandler(async (req, res) => {
      const body: unknown = req.body
      const hasBody =
        typeof body === 'object' &&
        body !== null &&
        Object.keys(body).length > 0
      const { subscription } = await deps.trials.request(
        { kind: 'operator' },
        installationId(req),
        hasBody ? trialRequestSchema.parse(body) : undefined,
      )
      res.status(201).json({
        subscriptionId: subscription.id,
        trialEndsAt: subscription.periodEnd.toISOString(),
      })
    }),
  )

  api.post(
    `${base}/subscriptions`,
    asyncHandler(async (req, res) => {
      const session = sessionOf(res)
      const subscription = await deps.manualSubscriptions.create(
        installationId(req),
        createManualSubscriptionSchema.parse(req.body),
        {
          actor: `bitrix:${session.userId}`,
          reason: String(res.locals.auditReason ?? ''),
        },
      )
      res.status(201).json({
        subscriptionId: subscription.id,
        status: subscription.status,
        modality: subscription.modality,
        planId: subscription.planId,
        periodStart: subscription.periodStart.toISOString(),
        periodEnd: subscription.periodEnd.toISOString(),
      })
    }),
  )

  api.post(
    `${base}/token/refresh`,
    asyncHandler(async (req, res) => {
      const credential = await deps.vault.forceRefresh(installationId(req))
      res.json({
        expiresAt: credential.expiresAt.toISOString(),
        health: tokenHealth(credential),
      })
    }),
  )

  api.post(
    `${base}/events/:eventId/resend`,
    asyncHandler(async (req, res) => {
      const eventId = z.uuid().parse(req.params.eventId)
      // O evento tem de ser desta instalação: a sessão não autoriza mexer em outras.
      const event = await deps.db.outboxEvent.findFirst({
        where: { eventId, installationId: installationId(req) },
        select: { eventId: true },
      })
      if (!event) throw notFound('NOT_FOUND')
      const requeued = await deps.delivery.resend({ eventId })
      res.json({ requeued })
    }),
  )

  router.use(api)
  return router
}

import z from 'zod'
import { normalizeBitrixDomain } from '@/shared/bitrix/normalize'
import { forbidden, notFound } from '@/shared/http/errors'
import type { AppRegistry } from '@/modules/registry/app-registry'
import type { AdminAudit } from '@/modules/backoffice/application/audit'
import type { BitrixAuthVerifier } from '@/modules/installations/application/bitrix-auth-verifier'
import type {
  InstallationDirectory,
  InstallationView,
} from '@/modules/installations/ports'
import type { PlacementSessions } from './placement-session'
import type { PlacementBinder, PlacementBindResult } from './placement-binder'

export type PlacementConfig = {
  /** Portal fixo; o token só vale nele e o `DOMAIN` do POST é ignorado. */
  portalDomain: string
  /** `appCode` do app Bitrix interno dono do placement. Vazio desliga a aba. */
  appCode: string
  /** Vazio: qualquer administrador do portal. */
  allowedUserIds: string[]
}

/**
 * O que o Bitrix manda no POST ao abrir a aba. Só estes campos são lidos; o resto
 * (inclusive `REFRESH_ID`) é descartado. `PLACEMENT_OPTIONS` chega como texto JSON.
 */
export const placementOpenSchema = z.object({
  AUTH_ID: z.string().min(1),
  DOMAIN: z.string().min(1),
  PLACEMENT_OPTIONS: z.string().optional(),
})

export type PlacementOpen = z.infer<typeof placementOpenSchema>

/** Id do item da SPA no `PLACEMENT_OPTIONS` (`ID`; `ENTITY_ID` por tolerância). */
export function spaItemIdOf(options: string | undefined): number | null {
  if (!options) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(options)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const record = parsed as Record<string, unknown>
  const raw = record.ID ?? record.ENTITY_ID ?? record.entityId
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

/** IP, user-agent e request id da requisição, para a auditoria. */
export type RequestMeta = {
  ip: string | null
  userAgent: string | null
  requestId: string | null
}

export type PlacementOpened =
  | {
      status: 'ready'
      token: string
      expiresAt: Date
      user: { id: string; name: string }
      installation: InstallationView
    }
  | { status: 'installation_not_found' }
  /** App aberto pelo menu (sem item da SPA): registra a aba e informa o resultado. */
  | {
      status: 'setup'
      user: { id: string; name: string }
      bind: PlacementBindResult
    }

/**
 * Entrada do placement: nada que venha do navegador vale como identidade. O token é
 * conferido no portal CRMThink (`user.current`/`user.admin`), no domínio da
 * configuração, e só então sai a sessão curta da página.
 */
export class PlacementAuth {
  constructor(
    private readonly config: PlacementConfig,
    private readonly registry: AppRegistry,
    private readonly verifier: BitrixAuthVerifier,
    private readonly installations: InstallationDirectory,
    private readonly sessions: PlacementSessions,
    private readonly audit: AdminAudit,
    private readonly binder: PlacementBinder,
  ) {}

  get enabled(): boolean {
    return this.config.appCode !== ''
  }

  async open(
    input: PlacementOpen,
    meta: RequestMeta = { ip: null, userAgent: null, requestId: null },
  ): Promise<PlacementOpened> {
    if (!this.enabled) throw notFound('PLACEMENT_DISABLED')

    // O domínio do POST é só conferido; a validação do token usa o do portal fixo.
    if (normalizeBitrixDomain(input.DOMAIN) !== this.config.portalDomain) {
      throw forbidden(
        'PLACEMENT_DOMAIN_NOT_ALLOWED',
        'Esta página só abre dentro do portal CRMThink',
      )
    }
    const app = await this.registry.get(this.config.appCode)
    if (!app?.active)
      throw forbidden('APP_INACTIVE', 'Aplicativo não encontrado ou inativo')

    const user = await this.verifier.verifyUser(
      app,
      this.config.portalDomain,
      input.AUTH_ID,
    )
    const listed =
      this.config.allowedUserIds.length === 0 ||
      this.config.allowedUserIds.includes(user.userId)
    if (!user.isAdmin || !listed) {
      // Identidade confirmada pelo portal, mas sem acesso: fica registrado quem tentou.
      await this.audit.record({
        ...meta,
        actor: `bitrix:${user.userId}`,
        actorRole: null,
        action: 'placement.open_denied',
        statusCode: 403,
        errorCode: 'PLACEMENT_FORBIDDEN',
        summary: { userName: user.name, isAdmin: user.isAdmin },
      })
      throw forbidden(
        'PLACEMENT_FORBIDDEN',
        'Seu usuário não tem acesso a esta página',
      )
    }

    const spaItemId = spaItemIdOf(input.PLACEMENT_OPTIONS)
    if (spaItemId === null) {
      const bind = await this.binder.ensure(input.AUTH_ID)
      await this.audit.record({
        ...meta,
        actor: `bitrix:${user.userId}`,
        actorRole: 'operator',
        action: 'placement.setup',
        statusCode: bind.status === 'failed' ? 502 : 200,
        errorCode: bind.status === 'failed' ? bind.code : null,
        summary: { via: 'placement', userName: user.name, result: bind.status },
      })
      return {
        status: 'setup',
        user: { id: user.userId, name: user.name },
        bind,
      }
    }
    const installation = await this.installations.findBySpaItemId(spaItemId)
    if (!installation) return { status: 'installation_not_found' }

    const { token, expiresAt } = await this.sessions.sign({
      userId: user.userId,
      name: user.name,
      installationId: installation.installationId,
    })
    return {
      status: 'ready',
      token,
      expiresAt,
      user: { id: user.userId, name: user.name },
      installation,
    }
  }
}

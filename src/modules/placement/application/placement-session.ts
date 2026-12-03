import { createHmac } from 'node:crypto'
import { jwtVerify, SignJWT } from 'jose'
import type { Clock } from '@/shared/clock'
import { unauthorized } from '@/shared/http/errors'

/** Audiência própria: o token não vale em nenhuma outra rota nem para os apps. */
const AUDIENCE = 'crmthink.placement'

export type PlacementSession = {
  /** Id do usuário do Bitrix que abriu a aba. */
  userId: string
  name: string
  /** Instalação a que a sessão está presa. */
  installationId: number
  expiresAt: Date
}

/**
 * Sessão curta da página do placement. HS256 com uma chave derivada de
 * `TOKEN_ENCRYPTION_KEY` (só a plataforma verifica; não passa pelo JWKS dos apps).
 * Vai em cabeçalho `Authorization`, nunca em cookie: sem cookie não há CSRF.
 */
export class PlacementSessions {
  private readonly key: Uint8Array

  constructor(
    tokenEncryptionKey: string,
    private readonly issuer: string,
    private readonly ttlMs: number,
    private readonly clock: Clock,
  ) {
    this.key = createHmac('sha256', Buffer.from(tokenEncryptionKey, 'base64'))
      .update('placement-session:v1')
      .digest()
  }

  async sign(input: {
    userId: string
    name: string
    installationId: number
  }): Promise<{ token: string; expiresAt: Date }> {
    const issuedAt = Math.floor(this.clock.now().getTime() / 1000)
    const expiresAt = new Date(this.clock.now().getTime() + this.ttlMs)
    const token = await new SignJWT({
      name: input.name,
      installationId: input.installationId,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(input.userId)
      .setIssuer(this.issuer)
      .setAudience(AUDIENCE)
      .setIssuedAt(issuedAt)
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(this.key)
    return { token, expiresAt }
  }

  /** Sessão válida ou 401. Não diz por que falhou (expirada, adulterada, outra audiência). */
  async verify(token: string): Promise<PlacementSession> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
        issuer: this.issuer,
        audience: AUDIENCE,
        currentDate: this.clock.now(),
      })
      const installationId = payload.installationId
      if (
        typeof payload.sub !== 'string' ||
        typeof installationId !== 'number' ||
        typeof payload.exp !== 'number'
      )
        throw new Error('claims incompletas')
      return {
        userId: payload.sub,
        name: typeof payload.name === 'string' ? payload.name : '',
        installationId,
        expiresAt: new Date(payload.exp * 1000),
      }
    } catch {
      throw unauthorized('Sessão da página inválida ou expirada')
    }
  }
}

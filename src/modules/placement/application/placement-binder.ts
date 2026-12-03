import { isBitrixApiError } from '@/shared/bitrix/bitrix-errors'
import type { BitrixClientFactory } from '@/modules/installations/application/bitrix-auth-verifier'

/** Rótulo da aba no card dos itens da SPA 1060. */
export const PLACEMENT_TAB_TITLE = 'Instalação CRMThink'

type Bound = { placement?: string; handler?: string }

export type PlacementBindResult =
  | { status: 'bound'; replaced: number }
  | { status: 'already_bound' }
  /** O Bitrix recusou (ex.: escopo `placement` faltando no app). */
  | { status: 'failed'; code: string }

/**
 * Registra a aba da SPA 1060 no portal com o token do administrador que abriu o app
 * pelo menu (o `placement.bind` só vale em contexto de aplicação, e antes da aba
 * existir não há outro jeito de obter esse token). Idempotente: confere
 * `placement.get`, troca um handler antigo do mesmo placement e não duplica.
 */
export class PlacementBinder {
  constructor(
    private readonly portalDomain: string,
    /** Id do tipo de SPA das instalações (`spaConfig.entityTypes.installation`). */
    private readonly installationEntityTypeId: number,
    private readonly publicBaseUrl: string,
    private readonly clientFor: BitrixClientFactory,
  ) {}

  get placementCode(): string {
    return `CRM_DYNAMIC_${this.installationEntityTypeId}_DETAIL_TAB`
  }

  get handlerUrl(): string {
    return `${this.publicBaseUrl.replace(/\/+$/, '')}/placement/installation`
  }

  async ensure(accessToken: string): Promise<PlacementBindResult> {
    const client = this.clientFor(this.portalDomain, accessToken)
    try {
      const listed = await client.call<unknown>('placement.get')
      const mine = (Array.isArray(listed) ? (listed as Bound[]) : []).filter(
        item => item.placement === this.placementCode,
      )
      if (mine.some(item => item.handler === this.handlerUrl))
        return { status: 'already_bound' }
      for (const item of mine) {
        await client.call('placement.unbind', {
          PLACEMENT: this.placementCode,
          HANDLER: item.handler,
        })
      }
      await client.call('placement.bind', {
        PLACEMENT: this.placementCode,
        HANDLER: this.handlerUrl,
        TITLE: PLACEMENT_TAB_TITLE,
      })
      return { status: 'bound', replaced: mine.length }
    } catch (error) {
      if (isBitrixApiError(error)) return { status: 'failed', code: error.code }
      throw error
    }
  }
}

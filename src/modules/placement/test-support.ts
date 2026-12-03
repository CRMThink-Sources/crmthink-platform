import { http } from '@/test/app'
import { installedGptMaker } from '@/test/billing-helpers'
import { createHarness, type Harness } from '@/test/harness'

export const APP = 'crmthink.internal'
export const CLIENT_ID = 'local.internal'
export const PORTAL = 'crmthink.bitrix24.com.br'

/** Plataforma com a aba ligada, uma instalação do GPTMaker e o app interno cadastrado. */
export async function setup(
  env: Record<string, string> = {},
  overrides: Record<string, unknown> = {},
) {
  const h = createHarness({ env: { PLACEMENT_APP_CODE: APP, ...env } })
  const { installationId } = await installedGptMaker(h, overrides)
  await h.container.registry.create({
    appCode: APP,
    name: 'CRMThink interno',
    bitrixClientId: CLIENT_ID,
    bitrixClientSecret: 'secret-internal',
    scopes: ['crm'],
    installerUrl: 'https://internal.test/installer',
    webhookUrl: 'https://internal.test/events',
    productSpaIds: [10],
    trialDays: 0,
    trialOnInstall: false,
    active: true,
  })
  const view = await h.container.queries.owned(
    'crmthink.gptmaker',
    installationId,
  )
  return { h, installationId, spaItemId: view.spaItemId as number }
}

/** Usuário do portal CRMThink com token aceito pelo app interno. */
export function bitrixUser(
  h: Harness,
  token: string,
  options: { admin?: boolean; id?: string; name?: string } = {},
) {
  h.portal.clientIdByToken.set(token, CLIENT_ID)
  if (options.admin !== false) h.portal.admins.add(token)
  h.portal.userByToken.set(token, {
    ID: options.id ?? '42',
    NAME: options.name ?? 'Ana',
    LAST_NAME: 'Suporte',
    UF_DEPARTMENT: [1],
  })
}

/** Corpo que o Bitrix manda ao abrir a aba do item da SPA. */
export const placementPost = (
  token: string,
  spaItemId: number,
  domain = PORTAL,
) => ({
  AUTH_ID: token,
  DOMAIN: domain,
  PLACEMENT_OPTIONS: JSON.stringify({ ID: String(spaItemId) }),
})

/** Abre a aba como o Bitrix e devolve a sessão curta embutida na página. */
export async function openPage(
  h: Harness,
  token: string,
  spaItemId: number,
): Promise<string> {
  const res = await http(h)
    .post('/placement/installation')
    .type('form')
    .send(placementPost(token, spaItemId))
  const match = /data-session="([^"]+)"/.exec(res.text)
  if (res.status !== 200 || !match)
    throw new Error(`aba não abriu: ${res.status}`)
  return match[1] as string
}

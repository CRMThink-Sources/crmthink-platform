/**
 * Política das ações da aba (rotas de escrita de `/placement/api`): alvo e se exigem
 * motivo. Fonte única para o middleware e para o contrato OpenAPI (`build.ts` mostra o
 * motivo); `placement-policy.test.ts` garante que toda rota de escrita tem entrada.
 * Não importa nada de propósito, como `backoffice/http/policy.ts`.
 */

export type PlacementPolicy = {
  /** Ação de alto impacto: exige `X-Admin-Reason` (400 `REASON_REQUIRED` sem ele). */
  highImpact: boolean
}

/** Chave: `MÉTODO /caminho` no formato do Express (`:param`). */
export const PLACEMENT_POLICIES: Record<string, PlacementPolicy> = {
  'POST /placement/api/installations/:id/trial': { highImpact: false },
  // Cria cobrança fora do Stripe (boleto, bonificação): sempre com motivo.
  'POST /placement/api/installations/:id/subscriptions': { highImpact: true },
  'POST /placement/api/installations/:id/token/refresh': { highImpact: false },
  'POST /placement/api/installations/:id/events/:eventId/resend': {
    highImpact: false,
  },
}

type Compiled = { method: string; segments: string[]; action: string }

const COMPILED: Compiled[] = Object.keys(PLACEMENT_POLICIES).map(action => {
  const [method = '', path = ''] = action.split(' ')
  return { method, segments: path.split('/'), action }
})

/** Casa método e caminho reais com uma política; a ação não leva valores dos parâmetros. */
export function matchPlacementAction(
  method: string,
  path: string,
): { action: string; policy: PlacementPolicy } | null {
  const segments = path.replace(/\/+$/, '').split('/')
  for (const compiled of COMPILED) {
    if (compiled.method !== method.toUpperCase()) continue
    if (compiled.segments.length !== segments.length) continue
    const ok = compiled.segments.every(
      (pattern, i) => pattern.startsWith(':') || pattern === segments[i],
    )
    if (ok)
      return {
        action: compiled.action,
        policy: PLACEMENT_POLICIES[compiled.action] as PlacementPolicy,
      }
  }
  return null
}

export function isPlacementHighImpact(method: string, path: string): boolean {
  return matchPlacementAction(method, path)?.policy.highImpact ?? false
}

/** Motivo como o contrato OpenAPI o descreve (`{id}` no caminho, em vez de `:id`). */
export function placementReasonOf(
  method: string,
  openApiPath: string,
): 'always' | 'optional' | null {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) return null
  const policy = matchPlacementAction(
    method,
    openApiPath.replace(/\{([^}]+)\}/g, 'x'),
  )?.policy
  if (!policy) return null
  return policy.highImpact ? 'always' : 'optional'
}

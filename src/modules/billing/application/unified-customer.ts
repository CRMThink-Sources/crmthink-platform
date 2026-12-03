import type { Clock } from '@/shared/clock'
import type { JsonCache } from '@/shared/infra/cache'
import type { GatewayCustomer, PaymentGateway } from '../ports/payment-gateway'

/** Quantos níveis de `duplicate_of` seguimos para cima e quantos clientes no máximo. */
export const MAX_CHAIN_DEPTH = 5
export const MAX_UNIFIED_CUSTOMERS = 25
const CACHE_TTL_SECONDS = 60
const cacheKey = (seedId: string) => `billing:unified-customer:v1:${seedId}`

export type UnifiedCustomerWarning =
  /** O cliente da instalação não existe (mais) no gateway. */
  | 'customer_not_found'
  /** `duplicate_of` aponta para um cliente inexistente ou apagado. */
  | 'original_not_found'
  /** Cadeia de `duplicate_of` que volta para si mesma. */
  | 'cycle'
  /** Limite de profundidade ou de clientes atingido: o conjunto pode estar incompleto. */
  | 'truncated'

export type UnifiedCustomer = {
  id: string
  email: string | null
  name: string | null
  /** Id do cliente original, quando este é duplicata. */
  duplicateOf: string | null
  /** É o cliente consultado (o da instalação). */
  isSeed: boolean
}

export type UnifiedCustomerSet = {
  /** Cliente da instalação primeiro; os demais pela ordem em que foram achados. */
  customers: UnifiedCustomer[]
  /** Raiz da cadeia de `duplicate_of`; `null` se o cliente não foi encontrado. */
  originalId: string | null
  warnings: UnifiedCustomerWarning[]
  /** Quando o gateway foi consultado (o resultado vem de cache curto). */
  readAt: string
}

/**
 * Resolve o "cliente unificado": o cliente da instalação, o original apontado por
 * `metadata.duplicate_of` (seguindo a cadeia) e todas as duplicatas dele. Só lê o
 * gateway; nunca grava `duplicate_of`.
 */
export class UnifiedCustomerService {
  constructor(
    private readonly gateway: PaymentGateway,
    private readonly cache: JsonCache,
    private readonly clock: Clock,
  ) {}

  /** Descarta o resultado em cache (depois de uma ação que muda cliente/assinatura). */
  async invalidate(seedId: string): Promise<void> {
    await this.cache.del(cacheKey(seedId))
  }

  async resolve(seedId: string): Promise<UnifiedCustomerSet> {
    const cached = await this.cache.get<UnifiedCustomerSet>(cacheKey(seedId))
    if (cached) return cached
    const resolved = await this.compute(seedId)
    await this.cache.set(cacheKey(seedId), resolved, CACHE_TTL_SECONDS)
    return resolved
  }

  private async compute(seedId: string): Promise<UnifiedCustomerSet> {
    const warnings = new Set<UnifiedCustomerWarning>()
    const known = new Map<string, GatewayCustomer>()
    const order: string[] = []
    const add = (customer: GatewayCustomer): boolean => {
      if (known.has(customer.id)) return false
      known.set(customer.id, customer)
      order.push(customer.id)
      return true
    }
    const readAt = this.clock.now().toISOString()
    const done = (originalId: string | null): UnifiedCustomerSet => ({
      customers: order.map(id => {
        const customer = known.get(id) as GatewayCustomer
        return {
          id,
          email: customer.email,
          name: customer.name,
          duplicateOf: customer.duplicateOf,
          isSeed: id === seedId,
        }
      }),
      originalId,
      warnings: [...warnings],
      readAt,
    })

    const seed = await this.gateway.getCustomer(seedId)
    if (!seed) {
      warnings.add('customer_not_found')
      return done(null)
    }
    add(seed)

    // Para cima: cliente → original → original do original…
    let root = seed
    let depth = 0
    while (root.duplicateOf) {
      if (known.has(root.duplicateOf)) {
        warnings.add('cycle')
        break
      }
      if (depth >= MAX_CHAIN_DEPTH) {
        warnings.add('truncated')
        break
      }
      const parent = await this.gateway.getCustomer(root.duplicateOf)
      if (!parent) {
        warnings.add('original_not_found')
        break
      }
      add(parent)
      root = parent
      depth++
    }

    // Para baixo: as duplicatas de cada cliente do conjunto (conjunto cresce enquanto lê).
    for (let i = 0; i < order.length; i++) {
      const id = order[i] as string
      const duplicates = await this.gateway.findCustomersDuplicateOf(id)
      for (const duplicate of duplicates) {
        if (known.has(duplicate.id)) continue
        if (order.length >= MAX_UNIFIED_CUSTOMERS) {
          warnings.add('truncated')
          break
        }
        add(duplicate)
      }
    }

    return done(root.id)
  }
}

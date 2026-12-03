import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryJsonCache } from '@/shared/infra/cache'
import { FakeClock, FakeGateway } from '@/test/fakes'
import {
  MAX_CHAIN_DEPTH,
  MAX_UNIFIED_CUSTOMERS,
  UnifiedCustomerService,
} from './application/unified-customer'

describe('cliente unificado (duplicate_of)', () => {
  let gateway: FakeGateway
  let clock: FakeClock
  let service: UnifiedCustomerService

  beforeEach(() => {
    gateway = new FakeGateway()
    clock = new FakeClock()
    service = new UnifiedCustomerService(gateway, new MemoryJsonCache(), clock)
  })

  const ids = (set: { customers: Array<{ id: string }> }) =>
    set.customers.map(c => c.id).sort()

  it('instalação no cliente duplicado: inclui o original', async () => {
    gateway.addCustomer('cus_A')
    gateway.addCustomer('cus_B', { duplicateOf: 'cus_A' })
    const set = await service.resolve('cus_B')
    expect(ids(set)).toEqual(['cus_A', 'cus_B'])
    expect(set.originalId).toBe('cus_A')
    expect(set.customers[0]).toMatchObject({ id: 'cus_B', isSeed: true })
    expect(set.warnings).toEqual([])
  })

  it('instalação no cliente original: inclui as duplicatas', async () => {
    gateway.addCustomer('cus_A')
    gateway.addCustomer('cus_B', { duplicateOf: 'cus_A' })
    gateway.addCustomer('cus_C', { duplicateOf: 'cus_A' })
    const set = await service.resolve('cus_A')
    expect(ids(set)).toEqual(['cus_A', 'cus_B', 'cus_C'])
    expect(set.originalId).toBe('cus_A')
  })

  it('cliente sem duplicidade fica sozinho', async () => {
    gateway.addCustomer('cus_A')
    const set = await service.resolve('cus_A')
    expect(ids(set)).toEqual(['cus_A'])
    expect(set.warnings).toEqual([])
  })

  it('cadeia B → A, C → B: tudo no mesmo conjunto', async () => {
    gateway.addCustomer('cus_A')
    gateway.addCustomer('cus_B', { duplicateOf: 'cus_A' })
    gateway.addCustomer('cus_C', { duplicateOf: 'cus_B' })
    const set = await service.resolve('cus_C')
    expect(ids(set)).toEqual(['cus_A', 'cus_B', 'cus_C'])
    expect(set.originalId).toBe('cus_A')
  })

  it('ciclo termina e sinaliza', async () => {
    gateway.addCustomer('cus_A', { duplicateOf: 'cus_B' })
    gateway.addCustomer('cus_B', { duplicateOf: 'cus_A' })
    const set = await service.resolve('cus_A')
    expect(ids(set)).toEqual(['cus_A', 'cus_B'])
    expect(set.warnings).toContain('cycle')
  })

  it('duplicate_of apontando para si mesmo é ciclo', async () => {
    gateway.addCustomer('cus_A', { duplicateOf: 'cus_A' })
    const set = await service.resolve('cus_A')
    expect(ids(set)).toEqual(['cus_A'])
    expect(set.warnings).toContain('cycle')
  })

  it('original inexistente: só o que existe, com aviso', async () => {
    gateway.addCustomer('cus_B', { duplicateOf: 'cus_gone' })
    const set = await service.resolve('cus_B')
    expect(ids(set)).toEqual(['cus_B'])
    expect(set.warnings).toEqual(['original_not_found'])
    expect(set.originalId).toBe('cus_B')
  })

  it('cliente da instalação inexistente', async () => {
    const set = await service.resolve('cus_missing')
    expect(set.customers).toEqual([])
    expect(set.originalId).toBeNull()
    expect(set.warnings).toEqual(['customer_not_found'])
  })

  it('cadeia acima do limite de profundidade é cortada e sinalizada', async () => {
    const total = MAX_CHAIN_DEPTH + 3
    for (let i = 0; i < total; i++) {
      gateway.addCustomer(`cus_${i}`, {
        duplicateOf: i + 1 < total ? `cus_${i + 1}` : null,
      })
    }
    const set = await service.resolve('cus_0')
    expect(set.warnings).toContain('truncated')
    expect(set.customers.length).toBe(MAX_CHAIN_DEPTH + 1)
  })

  it('muitas duplicatas: corta no limite e sinaliza', async () => {
    gateway.addCustomer('cus_A')
    for (let i = 0; i < MAX_UNIFIED_CUSTOMERS + 5; i++) {
      gateway.addCustomer(`cus_d${i}`, { duplicateOf: 'cus_A' })
    }
    const set = await service.resolve('cus_A')
    expect(set.customers.length).toBe(MAX_UNIFIED_CUSTOMERS)
    expect(set.warnings).toContain('truncated')
  })

  it('resultado em cache curto; invalidate força nova leitura', async () => {
    gateway.addCustomer('cus_A')
    const first = await service.resolve('cus_A')
    const reads = gateway.customerReads
    clock.advance(30_000)
    expect(await service.resolve('cus_A')).toEqual(first)
    expect(gateway.customerReads).toBe(reads)

    gateway.addCustomer('cus_B', { duplicateOf: 'cus_A' })
    await service.invalidate('cus_A')
    expect(ids(await service.resolve('cus_A'))).toEqual(['cus_A', 'cus_B'])
  })

  it('só lê: nunca altera clientes no gateway', async () => {
    gateway.addCustomer('cus_A')
    gateway.addCustomer('cus_B', { duplicateOf: 'cus_A' })
    const before = structuredClone([...gateway.customers.values()])
    await service.resolve('cus_B')
    expect([...gateway.customers.values()]).toEqual(before)
    expect(gateway.checkouts).toEqual([])
  })

  it('falha do Stripe propaga para quem decide degradar', async () => {
    gateway.customerError = new Error('stripe fora do ar')
    await expect(service.resolve('cus_A')).rejects.toThrow('stripe fora')
  })
})

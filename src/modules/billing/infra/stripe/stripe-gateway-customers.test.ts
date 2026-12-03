import Stripe from 'stripe'
import { describe, expect, it } from 'vitest'
import { StripePaymentGateway } from './stripe-gateway'

type Calls = { searches: string[]; retrieved: string[] }

function gatewayWith(
  customers: Record<string, Record<string, unknown>>,
  calls: Calls = { searches: [], retrieved: [] },
) {
  const stripe = {
    customers: {
      async retrieve(id: string) {
        calls.retrieved.push(id)
        const found = customers[id]
        if (!found) {
          throw new Stripe.errors.StripeInvalidRequestError({
            type: 'invalid_request_error',
            code: 'resource_missing',
            message: 'No such customer',
          })
        }
        return found
      },
      async *search(params: { query: string }) {
        calls.searches.push(params.query)
        for (const customer of Object.values(customers)) {
          const meta = customer.metadata as Record<string, string> | undefined
          if (
            !customer.deleted &&
            params.query.includes(`'${meta?.duplicate_of}'`)
          )
            yield customer
        }
      },
    },
  } as unknown as Stripe
  return { gateway: new StripePaymentGateway('', '', stripe), calls }
}

const customer = (id: string, metadata: Record<string, string> = {}) => ({
  id,
  email: `${id}@x.com`,
  name: null,
  created: 1_700_000_000,
  metadata,
})

describe('StripePaymentGateway: clientes', () => {
  it('lê duplicate_of do metadado', async () => {
    const { gateway } = gatewayWith({
      cus_B: customer('cus_B', { duplicate_of: 'cus_A' }),
    })
    expect(await gateway.getCustomer('cus_B')).toMatchObject({
      id: 'cus_B',
      duplicateOf: 'cus_A',
    })
  })

  it('sem metadado, duplicateOf é null', async () => {
    const { gateway } = gatewayWith({ cus_A: customer('cus_A') })
    expect((await gateway.getCustomer('cus_A'))?.duplicateOf).toBeNull()
  })

  it('ignora duplicate_of fora do formato de id de cliente', async () => {
    const { gateway } = gatewayWith({
      cus_B: customer('cus_B', { duplicate_of: "x' OR metadata['a']:'b" }),
    })
    expect((await gateway.getCustomer('cus_B'))?.duplicateOf).toBeNull()
  })

  it('cliente inexistente ou apagado vira null', async () => {
    const { gateway } = gatewayWith({
      cus_D: { ...customer('cus_D'), deleted: true },
    })
    expect(await gateway.getCustomer('cus_missing')).toBeNull()
    expect(await gateway.getCustomer('cus_D')).toBeNull()
  })

  it('id fora do formato nem chega ao Stripe', async () => {
    const { gateway, calls } = gatewayWith({})
    expect(await gateway.getCustomer("cus_1' OR 1=1")).toBeNull()
    expect(await gateway.findCustomersDuplicateOf("cus_1'")).toEqual([])
    expect(calls.retrieved).toEqual([])
    expect(calls.searches).toEqual([])
  })

  it('busca as duplicatas pelo metadado', async () => {
    const { gateway, calls } = gatewayWith({
      cus_A: customer('cus_A'),
      cus_B: customer('cus_B', { duplicate_of: 'cus_A' }),
    })
    const found = await gateway.findCustomersDuplicateOf('cus_A')
    expect(found.map(c => c.id)).toEqual(['cus_B'])
    expect(calls.searches).toEqual([`metadata['duplicate_of']:'cus_A'`])
  })
})

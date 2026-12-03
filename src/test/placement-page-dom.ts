import { runInNewContext } from 'node:vm'

/**
 * DOM mínimo para executar o script da aba da SPA 1060 nos testes: só o que ele usa
 * (`createElement`, `createTextNode`, `appendChild`, `replaceChildren`, atributos,
 * cliques). O `fetch` é um dublê controlado pelo teste.
 */
export class FakeNode {
  children: FakeNode[] = []
  attributes: Record<string, string> = {}
  className = ''
  disabled = false
  value = ''
  private listeners: Array<() => void> = []
  private text: string | null = null
  constructor(readonly tagName: string) {}

  set textContent(value: string) {
    this.children = []
    this.text = value
  }
  get textContent(): string {
    return this.text ?? this.children.map(child => child.textContent).join('')
  }
  setAttribute(name: string, value: string) {
    this.attributes[name] = value
    if (name === 'value') this.value = value
  }
  getAttribute(name: string) {
    return this.attributes[name] ?? null
  }
  appendChild(child: FakeNode) {
    this.children.push(child)
    return child
  }
  replaceChildren(...nodes: FakeNode[]) {
    this.text = null
    this.children = nodes
  }
  addEventListener(_type: string, listener: () => void) {
    this.listeners.push(listener)
  }
  click() {
    if (this.disabled) return
    this.listeners.forEach(listener => listener())
  }
  find(predicate: (node: FakeNode) => boolean): FakeNode[] {
    return [
      ...(predicate(this) ? [this] : []),
      ...this.children.flatMap(child => child.find(predicate)),
    ]
  }
  findByText(tag: string, text: string): FakeNode {
    const found = this.find(
      node => node.tagName === tag && node.textContent === text,
    )[0]
    if (!found) throw new Error(`<${tag}> "${text}" não encontrado`)
    return found
  }
}

export type FakeFetch = (
  url: string,
  init: {
    method?: string
    headers?: Record<string, string>
    body?: string
  },
) => Promise<{ status: number; ok: boolean; body: unknown }>

export function loadPlacementPage(
  html: string,
  script: string,
  fetchImpl: FakeFetch,
) {
  const attribute = (name: string) =>
    new RegExp(`${name}="([^"]*)"`).exec(html)?.[1] ?? ''
  const body = new FakeNode('body')
  for (const name of ['data-installation', 'data-session', 'data-expires'])
    body.setAttribute(name, attribute(name))
  const app = new FakeNode('div')
  const document = {
    body,
    title: '',
    getElementById: (id: string) => (id === 'app' ? app : null),
    createElement: (tag: string) => new FakeNode(tag),
    createTextNode: (text: string) => {
      const node = new FakeNode('#text')
      node.textContent = text
      return node
    },
  }
  const fetch = async (
    url: string,
    init: { method?: string; headers?: Record<string, string>; body?: string },
  ) => {
    const res = await fetchImpl(url, init)
    return {
      status: res.status,
      ok: res.ok,
      json: async () => res.body,
    }
  }
  runInNewContext(script, {
    document,
    fetch,
    Intl,
    Date,
    Promise,
    Number,
    String,
    Object,
    Error,
    JSON,
    encodeURIComponent,
  })
  return { app, document }
}

/** Espera a condição ficar verdadeira (as chamadas da página são assíncronas). */
export async function until(condition: () => boolean, attempts = 200) {
  for (let i = 0; i < attempts; i++) {
    if (condition()) return
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  throw new Error('condição não atendida a tempo')
}

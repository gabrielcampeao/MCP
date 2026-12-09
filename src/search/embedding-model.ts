import { checkWebAddress } from '../web-address.ts'

export type EmbeddingOptions = { url: string; model: string; key?: string; prefix?: string }

type Reply = { data?: { index: number; embedding: number[] }[] }

const requestTimeout = 120_000

export class EmbeddingModel {
  readonly id: string
  readonly #address: string
  readonly #model: string
  readonly #key: string
  readonly #prefix: string

  constructor({ url, model, key = '', prefix = '' }: EmbeddingOptions) {
    if (!model) throw new Error('Set EMBED_MODEL to the name of the embedding model')
    this.#address = checkWebAddress('EMBED_URL', url)
    this.#model = model
    this.#key = key
    this.#prefix = prefix
    this.id = `${this.#address} ${model}`
  }

  async embedQuestion(question: string): Promise<Float32Array> {
    const [vector = new Float32Array()] = await this.embedTexts([this.#prefix + question])
    return vector
  }

  async embedTexts(texts: string[]): Promise<Float32Array[]> {
    const response = await this.#request(texts)
    if (!response.ok) throw new Error(`The embedding model answered ${response.status}`)
    const { data = [] } = (await response.json().catch(() => {
      throw new Error('The embedding model did not answer with JSON')
    })) as Reply
    if (data.length !== texts.length) {
      const counts = `Sent ${texts.length} text(s) to the embedding model and got ${data.length}`
      throw new Error(`${counts} back`)
    }
    return data
      .sort((first, second) => first.index - second.index)
      .map(({ embedding }) => toUnitVector(embedding))
  }

  #request(input: string[]): Promise<Response> {
    const headers = new Headers({ 'content-type': 'application/json' })
    if (this.#key) headers.set('authorization', `Bearer ${this.#key}`)
    return fetch(`${this.#address}/embeddings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: this.#model, input }),
      redirect: 'manual',
      signal: AbortSignal.timeout(requestTimeout)
    }).catch(() => {
      throw new Error(`Cannot reach the embedding model at ${new URL(this.#address).host}`)
    })
  }
}

function toUnitVector(values: unknown): Float32Array {
  if (!Array.isArray(values) || !values.every(Number.isFinite)) {
    throw new Error('The embedding model answered with something that is not a list of numbers')
  }
  const length = Math.hypot(...values) || 1
  return Float32Array.from(values, value => value / length)
}

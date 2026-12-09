import { digest } from '../digest.ts'
import { EmbeddingModel, type EmbeddingOptions } from './embedding-model.ts'
import { VectorCache } from './vector-cache.ts'

const textsPerRequest = 16

export class MeaningSearch {
  readonly #model: EmbeddingModel
  readonly #cache: VectorCache
  readonly #digests = new WeakMap<string[], string[]>()
  #vectors = new Map<string, Float32Array>()
  #queue: Promise<void>

  constructor(options: EmbeddingOptions & { cacheFolder?: string }) {
    this.#model = new EmbeddingModel(options)
    this.#cache = new VectorCache(this.#model.id, options.cacheFolder)
    this.#queue = this.#cache.load().then(vectors => {
      this.#vectors = vectors
    })
  }

  static fromEnvironment(): MeaningSearch | undefined {
    const { EMBED_URL, EMBED_MODEL = '', EMBED_KEY, EMBED_PREFIX } = process.env
    if (!EMBED_URL) return undefined
    const options = { url: EMBED_URL, model: EMBED_MODEL, key: EMBED_KEY, prefix: EMBED_PREFIX }
    return new MeaningSearch(options)
  }

  learn(texts: string[]): Promise<void> {
    return this.#enqueue(() => this.#learnMissing(texts))
  }

  async score(question: string, texts: string[]): Promise<number[]> {
    const wanted = await this.#model.embedQuestion(question)
    await this.#enqueue(() => this.#learnMissing(texts, wanted.length))
    return this.#identify(texts).map(id => multiply(wanted, this.#vectors.get(id)))
  }

  #enqueue(work: () => Promise<void>): Promise<void> {
    const next = this.#queue.catch(() => {}).then(work)
    this.#queue = next
    return next
  }

  async #learnMissing(texts: string[], vectorLength?: number): Promise<void> {
    const missing = new Map<string, string>()
    for (const [position, id] of this.#identify(texts).entries()) {
      const vector = this.#vectors.get(id)
      const isUsable = vector && (!vectorLength || vector.length === vectorLength)
      if (!isUsable) missing.set(id, texts[position] ?? '')
    }
    const waiting = [...missing]
    for (let start = 0; start < waiting.length; start += textsPerRequest) {
      await this.#learnBatch(waiting.slice(start, start + textsPerRequest))
    }
  }

  async #learnBatch(batch: [string, string][]): Promise<void> {
    const vectors = await this.#model.embedTexts(batch.map(([, text]) => text))
    const learned = new Map<string, Float32Array>()
    for (const [position, [id]] of batch.entries()) {
      learned.set(id, vectors[position] ?? new Float32Array())
    }
    for (const [id, vector] of learned) this.#vectors.set(id, vector)
    await this.#cache.save(learned)
  }

  #identify(texts: string[]): string[] {
    const known = this.#digests.get(texts)
    if (known) return known
    const ids = texts.map(digest)
    this.#digests.set(texts, ids)
    return ids
  }
}

function multiply(first: Float32Array, second: Float32Array = new Float32Array()): number {
  let sum = 0
  for (let index = 0; index < first.length; index++) {
    sum += (first[index] ?? 0) * (second[index] ?? 0)
  }
  return sum
}

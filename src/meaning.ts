import { createHash } from 'node:crypto'
import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { webAddress } from './address.ts'

export type Meaning = {
  learn(texts: string[]): Promise<void>
  similar(query: string, texts: string[]): Promise<number[]>
}
type Options = { url: string; model: string; key?: string; prefix?: string; cache?: string }
type Reply = { data?: { index: number; embedding: number[] }[] }

const partPattern = /[\s\S]{1,2000}(?!\S)|\S{2000}/gu
const partsPerRequest = 16
const requestTimeout = 120_000

const parts = (text: string) => text.match(partPattern) ?? []
const digest = (text: string) => createHash('sha256').update(text).digest('hex')

function normalize(values: number[]) {
  const length = Math.hypot(...values) || 1
  return Float32Array.from(values, value => value / length)
}

function dot(a: Float32Array, b: Float32Array) {
  let sum = 0
  for (let index = 0; index < a.length; index++) sum += (a[index] ?? 0) * (b[index] ?? 0)
  return sum
}

export function meaningFromEnvironment(): Meaning | undefined {
  const { EMBED_URL, EMBED_MODEL, EMBED_KEY, EMBED_PREFIX } = process.env
  return EMBED_URL ? openMeaning({ url: EMBED_URL, model: EMBED_MODEL ?? '', key: EMBED_KEY, prefix: EMBED_PREFIX }) : undefined
}

export function openMeaning({ url, model, key, prefix = '', cache = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'mcp-fieldnotes') }: Options): Meaning {
  const address = webAddress('EMBED_URL', url)
  if (!model) throw new Error('Set EMBED_MODEL to the name of the embedding model')
  const file = join(cache, `${digest(`${address} ${model}`).slice(0, 16)}.txt`)
  const known = new Map<string, Float32Array>()
  let saving = true
  let learning: Promise<void> = load()

  function stopSaving(error: Error) {
    saving = false
    console.error(`Cannot use the cache, so the vectors stay in memory: ${error.message}`)
  }

  async function load() {
    const text = await readFile(file, 'utf8').catch(error => {
      if (error.code !== 'ENOENT') stopSaving(error)
      return ''
    })
    for (const line of text.split('\n')) {
      const [, id, data] = line.match(/^([0-9a-f]{64}) ([\w+/]+=*)$/) ?? []
      const bytes = Buffer.from(data ?? '', 'base64')
      if (id && bytes.length && bytes.length % 4 === 0) known.set(id, new Float32Array(new Uint8Array(bytes).buffer))
    }
  }

  async function save(lines: string[]) {
    if (!saving) return
    try {
      await mkdir(cache, { recursive: true, mode: 0o700 })
      await appendFile(file, `\n${lines.join('\n')}\n`, { mode: 0o600 })
    } catch (error) {
      stopSaving(error as Error)
    }
  }

  async function embed(input: string[]): Promise<Float32Array[]> {
    const response = await fetch(`${address}/embeddings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key && { authorization: `Bearer ${key}` }) },
      body: JSON.stringify({ model, input }),
      redirect: 'manual',
      signal: AbortSignal.timeout(requestTimeout)
    }).catch(() => {
      throw new Error(`Cannot reach the embedding model at ${new URL(address).host}`)
    })
    if (!response.ok) throw new Error(`The embedding model answered ${response.status}`)
    const { data = [] } = (await response.json().catch(() => {
      throw new Error('The embedding model did not answer with JSON')
    })) as Reply
    if (data.length !== input.length) throw new Error(`Sent ${input.length} text(s) to the embedding model and got ${data.length} back`)
    return data
      .sort((a, b) => a.index - b.index)
      .map(({ embedding }) => {
        if (!Array.isArray(embedding) || !embedding.every(Number.isFinite)) throw new Error('The embedding model answered with something that is not a list of numbers')
        return normalize(embedding)
      })
  }

  async function learnMissing(texts: string[], size?: number) {
    const missing = new Map<string, string>()
    for (const part of texts.flatMap(parts)) {
      const id = digest(part)
      const vector = known.get(id)
      if (!vector || (size && vector.length !== size)) missing.set(id, part)
    }
    const waiting = [...missing]
    for (let start = 0; start < waiting.length; start += partsPerRequest) {
      const batch = waiting.slice(start, start + partsPerRequest)
      const vectors = await embed(batch.map(([, part]) => part))
      await save(batch.map(([id], index) => {
        const vector = vectors[index] ?? new Float32Array()
        known.set(id, vector)
        return `${id} ${Buffer.from(vector.buffer).toString('base64')}`
      }))
    }
  }

  function learn(texts: string[], size?: number) {
    const next = learning.catch(() => {}).then(() => learnMissing(texts, size))
    learning = next
    return next
  }

  return {
    learn: texts => learn(texts),
    async similar(query, texts) {
      const [wanted = new Float32Array()] = await embed([prefix + query])
      await learn(texts, wanted.length)
      return texts.map(text => Math.max(0, ...parts(text).map(part => dot(wanted, known.get(digest(part)) ?? new Float32Array()))))
    }
  }
}

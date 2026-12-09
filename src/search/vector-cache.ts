import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { digest } from '../digest.ts'

const entry = /^([0-9a-f]{64}) ([\w+/]+=*)$/

export class VectorCache {
  readonly #folder: string
  readonly #file: string
  #isWritable = true

  constructor(modelId: string, folder = defaultFolder()) {
    this.#folder = folder
    this.#file = join(folder, `${digest(modelId).slice(0, 16)}.txt`)
  }

  async load(): Promise<Map<string, Float32Array>> {
    const vectors = new Map<string, Float32Array>()
    const text = await readFile(this.#file, 'utf8').catch(error => {
      if (error.code !== 'ENOENT') this.#stopWriting(error)
      return ''
    })
    for (const line of text.split('\n')) {
      const [, id = '', encoded = ''] = line.match(entry) ?? []
      const bytes = Buffer.from(encoded, 'base64')
      const isWhole = bytes.length > 0 && bytes.length % Float32Array.BYTES_PER_ELEMENT === 0
      if (id && isWhole) vectors.set(id, new Float32Array(new Uint8Array(bytes).buffer))
    }
    return vectors
  }

  async save(vectors: Map<string, Float32Array>): Promise<void> {
    if (!this.#isWritable) return
    const lines = [...vectors].map(([id, vector]) => {
      return `${id} ${Buffer.from(vector.buffer).toString('base64')}`
    })
    try {
      await mkdir(this.#folder, { recursive: true, mode: 0o700 })
      await appendFile(this.#file, `\n${lines.join('\n')}\n`, { mode: 0o600 })
    } catch (error) {
      this.#stopWriting(error as Error)
    }
  }

  #stopWriting({ message }: Error) {
    this.#isWritable = false
    console.error(`Cannot use the cache, so the vectors stay in memory: ${message}`)
  }
}

function defaultFolder(): string {
  return join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'mcp-fieldnotes')
}

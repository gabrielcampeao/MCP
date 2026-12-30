import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

type NoteSection = { note: string; line: number }
type Message = {
  id?: number
  method?: string
  params?: {
    name?: string
    arguments?: Record<string, unknown>
    inputResponses?: { save: { action: string } }
  }
  result?: {
    resultType?: string
    tools?: { name: string }[]
    content?: { text: string }[]
    structuredContent?: { results: NoteSection[] }
    inputRequests?: { save: { params: { message: string } } }
  }
}
export type Entry = { ms: number; from: 'client' | 'server'; message: Message }

const repository = join(import.meta.dirname, '..', '..')
const captures = join(repository, 'docs', 'captures')
const benchmark = join(repository, 'benchmark')

export function readScreen(name: string): Promise<string> {
  return readFile(join(captures, `${name}.txt`), 'utf8')
}

export async function readCapture<Content = Entry[]>(name: string): Promise<Content> {
  return JSON.parse(await readFile(join(captures, `${name}.json`), 'utf8'))
}

export async function readBenchmark<Content>(...path: string[]): Promise<Content> {
  return JSON.parse(await readFile(join(benchmark, ...path), 'utf8'))
}

export function describe({ message }: Entry): string {
  return message.method ?? message.result?.resultType ?? 'result'
}

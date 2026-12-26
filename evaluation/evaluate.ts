import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { answer } from '../src/agent.ts'
import { checkModel, complete } from '../src/model.ts'
import { openNotebook } from '../src/notebook.ts'

type Question = { ask: string; expect: string[] | null; kind?: string }
type Outcome = { verdict: 'right' | 'declined' | 'wrong' | 'failed'; tokens: number; text: string }
type Way = (question: string) => Promise<{ text: string; tokens: number }>

const root = join(import.meta.dirname, '..')
const dead = /Cannot reach the (embedding )?model/
const refusal =
  /\b(no|not|cannot|don't|doesn't|can't|isn't|aren't)\b.{0,80}\b(know|cover|mention|contain|include|provide|specif|state|say|list|information|found|available|given|disclose|record|detail)/is
const refusalInPortuguese = /\b(não|nenhum\w*)\b.{0,80}(\bsei\b|cobr|mencion|cont[eê]m|inclu|fornec|especific|diz|inform|encontr|dispon|registr|consta|detalh|acesso)/is

function judge({ expect }: Question, text: string): Outcome['verdict'] {
  if (expect?.every(pattern => new RegExp(pattern, 'i').test(text))) return 'right'
  if (!refusal.test(text) && !refusalInPortuguese.test(text)) return 'wrong'
  return expect ? 'declined' : 'right'
}

const direct = (system: string): Way => async question => {
  const { message, usage } = await complete([{ role: 'system', content: system }, { role: 'user', content: question }])
  return { text: message.content?.trim() ?? '', tokens: usage.prompt_tokens }
}

function interval(right: number, total: number) {
  const z = 1.96
  const share = right / total
  const center = share + (z * z) / (2 * total)
  const reach = z * Math.sqrt((share * (1 - share)) / total + (z * z) / (4 * total * total))
  return [center - reach, center + reach].map(value => Math.round((100 * value) / (1 + (z * z) / total)))
}

function chance(onlyFirst: number, onlySecond: number) {
  const total = onlyFirst + onlySecond
  let combinations = 1
  let sum = 0
  for (let hits = 0; hits <= Math.min(onlyFirst, onlySecond); hits++) {
    sum += combinations
    combinations = (combinations * (total - hits)) / (hits + 1)
  }
  return Math.min(1, (2 * sum) / 2 ** total)
}

async function connect(folder: string, env: Record<string, string> = {}) {
  const client = new Client({ name: 'evaluation', version: '1.0.0' }, { versionNegotiation: { mode: { pin: '2026-07-28' } } })
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(root, 'src', 'main.ts'), '--notes', folder], env }))
  return client
}

const throughServer = (client: Client): Way => async question => {
  const { text, tokensRead } = await answer(client, question)
  return { text, tokens: tokensRead }
}

async function paste(folder: string) {
  const notebook = await openNotebook(folder)
  const names = (await notebook.list()).map(note => note.name)
  return (await Promise.all(names.map(async name => `${name}\n\n${await notebook.read(name)}`))).join('\n\n')
}

async function withMeaning(folder: string) {
  const { EMBED_URL = '', EMBED_MODEL = '', EMBED_KEY = '', EMBED_PREFIX = '' } = process.env
  if (!EMBED_URL || !EMBED_MODEL) throw new Error('Set EMBED_URL and EMBED_MODEL to an embedding model')
  const client = await connect(folder, { EMBED_URL, EMBED_MODEL, EMBED_KEY, EMBED_PREFIX, XDG_CACHE_HOME: join(import.meta.dirname, 'data') })
  const call = client.callTool.bind(client)
  const notices: unknown[] = []
  client.callTool = async (...request: Parameters<typeof call>) => {
    const result = await call(...request)
    const { notice } = (result.structuredContent ?? {}) as { notice?: string }
    if (notice) notices.push(notice)
    return result
  }
  const way = throughServer(client)
  const watched: Way = async question => {
    const outcome = await way(question)
    if (notices.length) throw new Error(`Cannot reach the embedding model: ${notices[0]}`)
    return outcome
  }
  return { client, way: watched }
}

checkModel()
const name = process.argv[2] ?? 'notes'
const alone = direct('Answer in one or two sentences. If you do not know the answer, say that you do not know.')
const official = name.startsWith('docs')
const folder = official ? join(import.meta.dirname, 'data', 'docs') : join(root, 'notes')
const questions: Question[] = JSON.parse(await readFile(join(import.meta.dirname, name, 'questions.json'), 'utf8'))
const plain = await connect(folder)
const clients = [plain]
const ways: Record<string, Way> = { alone }
const pairs: [string, string][] = []

if (official) {
  const { client, way } = await withMeaning(folder)
  clients.push(client)
  Object.assign(ways, { words: throughServer(plain), both: way })
  pairs.push(['words', 'alone'], ['both', 'words'])
} else {
  ways.pasted = direct(`Answer in one or two sentences, using only the notes below. If the notes do not cover it, say so.\n\n${await paste(folder)}`)
  ways.server = throughServer(plain)
  pairs.push(['server', 'alone'], ['server', 'pasted'])
}

const outcomes: Record<string, Outcome[]> = {}
for (const [way, ask] of Object.entries(ways)) {
  const list: Outcome[] = (outcomes[way] = [])
  for (const question of questions) {
    try {
      const { text, tokens } = await ask(question.ask)
      list.push({ verdict: judge(question, text), tokens, text })
    } catch (error) {
      const { message } = error as Error
      if (dead.test(message)) throw error
      console.error(message)
      list.push({ verdict: 'failed', tokens: 0, text: message.split(':', 1).join() })
    }
    console.error(`${way} ${list.length} of ${questions.length}: ${list.at(-1)?.verdict}`)
  }
}
for (const client of clients) await client.close()

const kinds = [...new Set(questions.map(({ kind }) => kind ?? ''))]
const count = (list: Outcome[], verdict: string, wanted: (question: Question) => boolean) =>
  questions.filter((question, index) => wanted(question) && list[index]?.verdict === verdict).length
const tally = (list: Outcome[], answerable: boolean) =>
  Object.fromEntries(['right', 'declined', 'wrong', 'failed'].map(verdict => [verdict, count(list, verdict, ({ expect }) => Boolean(expect) === answerable)]))

const summary = Object.entries(outcomes).map(([way, list]) => {
  const right = count(list, 'right', () => true)
  return {
    way,
    right,
    total: list.length,
    interval: interval(right, list.length),
    answerable: tally(list, true),
    unanswerable: tally(list, false),
    ...(kinds.length > 1 && { rightByKind: Object.fromEntries(kinds.map(kind => [kind, count(list, 'right', question => question.kind === kind)])) }),
    tokensPerQuestion: Math.round(list.reduce((sum, outcome) => sum + outcome.tokens, 0) / list.length)
  }
})
const comparisons = pairs.map(([first, second]) => {
  const wins = (a: string, b: string) => questions.filter((_, index) => outcomes[a]?.[index]?.verdict === 'right' && outcomes[b]?.[index]?.verdict !== 'right').length
  const [onlyFirst, onlySecond] = [wins(first, second), wins(second, first)]
  return { first, second, onlyFirst, onlySecond, p: chance(onlyFirst, onlySecond) }
})
const answers = questions.map(({ ask }, index) => ({ ask, ...Object.fromEntries(Object.entries(outcomes).map(([way, list]) => [way, list[index]])) }))
await writeFile(join(import.meta.dirname, name, 'results.json'), `${JSON.stringify({ model: process.env.MODEL_NAME, summary, comparisons, answers }, null, 2)}\n`)
console.log(JSON.stringify({ summary, comparisons }, null, 2))

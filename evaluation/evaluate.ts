import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { answer } from '../src/agent.ts'
import { checkModel, complete } from '../src/model.ts'
import { openNotebook } from '../src/notebook.ts'

type Question = { ask: string; expect: string[] | null }
type Outcome = { verdict: 'right' | 'declined' | 'wrong'; tokens: number; text: string }
type Way = (question: string) => Promise<{ text: string; tokens: number }>

const root = join(import.meta.dirname, '..')
const refusal =
  /\b(no|not|cannot|don't|doesn't|can't|isn't|aren't)\b.{0,80}\b(know|cover|mention|contain|include|provide|specif|state|say|list|information|found|available|given|disclose|record|detail)/is

function judge({ expect }: Question, text: string): Outcome['verdict'] {
  if (expect?.every(pattern => new RegExp(pattern, 'i').test(text))) return 'right'
  if (!refusal.test(text)) return 'wrong'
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

checkModel()
const questions: Question[] = JSON.parse(await readFile(join(import.meta.dirname, 'questions.json'), 'utf8'))
const notebook = await openNotebook(join(root, 'notes'))
const names = (await notebook.list()).map(note => note.name)
const everything = (await Promise.all(names.map(async name => `${name}\n\n${await notebook.read(name)}`))).join('\n\n')
const client = new Client({ name: 'evaluation', version: '1.0.0' }, { versionNegotiation: { mode: { pin: '2026-07-28' } } })
await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(root, 'src', 'main.ts'), '--notes', join(root, 'notes')] }))

const ways: Record<string, Way> = {
  alone: direct('Answer in one or two sentences. If you do not know the answer, say that you do not know.'),
  pasted: direct(`Answer in one or two sentences, using only the notes below. If the notes do not cover it, say so.\n\n${everything}`),
  server: async question => {
    const { text, tokensRead } = await answer(client, question)
    return { text, tokens: tokensRead }
  }
}

const outcomes: Record<string, Outcome[]> = {}
for (const [name, way] of Object.entries(ways)) {
  outcomes[name] = []
  for (const question of questions) {
    const { text, tokens } = await way(question.ask).catch(error => ({ text: `Error: ${error.message}`, tokens: 0 }))
    outcomes[name].push({ verdict: judge(question, text), tokens, text })
  }
}
await client.close()

const summary = Object.entries(outcomes).map(([way, list]) => {
  const tally = (verdict: string, answerable: boolean) => list.filter((outcome, index) => outcome.verdict === verdict && Boolean(questions[index]?.expect) === answerable).length
  const right = tally('right', true) + tally('right', false)
  return {
    way,
    right,
    total: list.length,
    interval: interval(right, list.length),
    answerable: { right: tally('right', true), declined: tally('declined', true), wrong: tally('wrong', true) },
    unanswerable: { right: tally('right', false), wrong: tally('wrong', false) },
    tokensPerQuestion: Math.round(list.reduce((sum, outcome) => sum + outcome.tokens, 0) / list.length)
  }
})
const compare = (first: string, second: string) => {
  const wins = (a: string, b: string) => questions.filter((_, index) => outcomes[a]?.[index]?.verdict === 'right' && outcomes[b]?.[index]?.verdict !== 'right').length
  return { first, second, onlyFirst: wins(first, second), onlySecond: wins(second, first), p: chance(wins(first, second), wins(second, first)) }
}
const comparisons = [compare('server', 'alone'), compare('server', 'pasted')]
const answers = questions.map(({ ask }, index) => ({ ask, ...Object.fromEntries(Object.entries(outcomes).map(([way, list]) => [way, list[index]])) }))
await writeFile(join(import.meta.dirname, 'results.json'), `${JSON.stringify({ model: process.env.MODEL_NAME, summary, comparisons, answers }, null, 2)}\n`)
console.log(JSON.stringify({ summary, comparisons }, null, 2))

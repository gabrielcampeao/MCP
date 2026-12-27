import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ChatModel } from '../../src/host/chat-model.ts'
import { type Hit, NoteLibrary } from '../../src/notes/note-library.ts'
import { MeaningSearch } from '../../src/search/meaning-search.ts'
import { mark, type Question } from '../shared/marking.ts'
import { dataFolder, officialPages } from '../shared/paths.ts'
import { saveReport } from '../shared/report.ts'
import { exactMcNemar, mean, wilsonInterval } from '../shared/statistics.ts'
import { countTokens } from '../shared/tokens.ts'
import { type Format, formats } from './formats.ts'
import { readPageTable } from './table.ts'
import { isRight, writeTableQuestions } from './table-questions.ts'

type Attempt = { reply: string; isRight: boolean; tokens: number }
type Attempts = Record<string, Attempt[]>

const baseline: Format = 'json'
const tableRules = 'Answer with the value only, without any explanation.'
const searchRules =
  'Answer in one or two sentences, using only the search results below. If they do not cover the question, say so.'

process.env.XDG_CACHE_HOME = dataFolder
const model = ChatModel.fromEnvironment()

async function ask(rules: string, data: string, question: string): Promise<string> {
  const conversation = [
    { role: 'system', content: rules },
    { role: 'user', content: `${data}\n\nQuestion: ${question}` }
  ]
  try {
    const { message } = await model.complete(conversation)
    return message.content?.trim() ?? ''
  } catch (error) {
    const { message } = error as Error
    if (message.startsWith('Cannot reach')) throw error
    return `[failed] ${message.split(':', 1)}`
  }
}

function fence(format: string, data: string): string {
  return `\`\`\`${format.replace('indented ', '')}\n${data}\n\`\`\``
}

async function measureTable() {
  const pages = await readPageTable()
  const questions = writeTableQuestions(pages)
  const attempts: Attempts = {}
  for (const [format, write] of Object.entries(formats)) {
    const data = write({ pages })
    const tokens = await countTokens(data)
    attempts[format] = []
    for (const question of questions) {
      const reply = await ask(tableRules, fence(format, data), question.ask)
      attempts[format].push({ reply, isRight: isRight(question, reply), tokens })
    }
    console.error(`table, ${format}: done`)
  }
  const kinds = questions.map(({ kind }) => kind)
  return { rows: pages.length, ...summarize(attempts, kinds), questions, attempts }
}

async function measureSearch() {
  const meaning = MeaningSearch.fromEnvironment()
  if (!meaning) throw new Error('Set EMBED_URL and EMBED_MODEL to an embedding model')
  const library = await NoteLibrary.open(officialPages, { meaning, patience: 120_000 })
  await library.prepare()
  const questions = await readQuestions('docs-2')
  const attempts: Attempts = {}
  for (const question of questions) {
    const { hits, notice } = await library.search(question.ask)
    if (notice) throw new Error(notice)
    for (const [format, data] of writeSearchResults(hits)) {
      const reply = await ask(searchRules, data, question.ask)
      const tokens = await countTokens(data)
      attempts[format] ??= []
      attempts[format].push({ reply, isRight: mark(question, reply) === 'right', tokens })
    }
    console.error(`search, question ${attempts[baseline]?.length} of ${questions.length}`)
  }
  const kinds = questions.map(({ kind }) => kind ?? '')
  return { ...summarize(attempts, kinds), questions: questions.map(({ ask }) => ask), attempts }
}

function writeSearchResults(hits: Hit[]): [string, string][] {
  const text = hits.map(({ note, line, text }) => `${note}, line ${line}\n${text}`).join('\n\n')
  const structured = Object.entries(formats).map(([format, write]): [string, string] => {
    return [format, fence(format, write({ results: hits }))]
  })
  return [...structured, ['text', text]]
}

function summarize(attempts: Attempts, kinds: string[]) {
  const summary = Object.entries(attempts).map(([format, list]) => {
    const right = list.filter(({ isRight }) => isRight).length
    const rightByKind = Object.fromEntries(
      [...new Set(kinds)].map(kind => [
        kind,
        list.filter(({ isRight }, position) => isRight && kinds[position] === kind).length
      ])
    )
    return {
      format,
      tokens: Math.round(mean(list.map(({ tokens }) => tokens))),
      right,
      total: list.length,
      interval: wilsonInterval(right, list.length),
      rightByKind,
      againstJson: compare(attempts[baseline] ?? [], list)
    }
  })
  return { summary }
}

function compare(first: Attempt[], second: Attempt[]) {
  const onlyJson = first.filter((attempt, at) => attempt.isRight && !second[at]?.isRight).length
  const onlyThis = second.filter((attempt, at) => attempt.isRight && !first[at]?.isRight).length
  return { onlyJson, onlyThis, p: exactMcNemar(onlyJson, onlyThis) }
}

async function readQuestions(name: string): Promise<Question[]> {
  const file = join(import.meta.dirname, '..', 'answers', name, 'questions.json')
  return JSON.parse(await readFile(file, 'utf8'))
}

const table = await measureTable()
const search = await measureSearch()
const target = join(import.meta.dirname, 'results.json')
await saveReport(target, { model: model.name, table, search })
console.log(JSON.stringify({ table: table.summary, search: search.summary }, null, 2))

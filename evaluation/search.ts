import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { meaningFromEnvironment } from '../src/meaning.ts'
import { openNotebook } from '../src/notebook.ts'
import { blend, byWords, order, pieces, words } from '../src/ranking.ts'

type Text = { _id: string; title?: string; text: string }
type Question = { kind: string; ask: string; evidence?: string[] }

const data = join(import.meta.dirname, 'data')
process.env.XDG_CACHE_HOME = data
const meaning = meaningFromEnvironment()
if (!meaning) throw new Error('Set EMBED_URL and EMBED_MODEL to an embedding model')
const { learn, similar } = meaning

const read = async (...path: string[]) => (await readFile(join(...path), 'utf8')).trim()
const lines = async (...path: string[]) => (await read(data, ...path)).split('\n').map(line => JSON.parse(line) as Text)
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
const round = (value: number) => Number(value.toFixed(3))
const gain = (grades: number[]) => grades.reduce((sum, grade, position) => sum + grade / Math.log2(position + 2), 0)

function byPosition(lists: number[][]) {
  const total = new Array<number>(lists[0]?.length ?? 0).fill(0)
  for (const list of lists) for (const [position, index] of order(list).entries()) total[index] = (total[index] ?? 0) + 1 / (61 + position)
  return total
}

function asInThePaper(shared: number[], near: number[]) {
  const [mostShared, nearest] = [Math.max(...shared) || 1, Math.max(...near)]
  return blend(shared.map(score => score / mostShared), near.map(score => (score + 1) / (nearest + 1)))
}

async function searcher(name: string, texts: string[]) {
  const entries = texts.map(text => ({ terms: words(text) }))
  for (let start = 0; start < texts.length; start += 256) {
    await learn(texts.slice(start, start + 256))
    console.error(`${name}: ${Math.min(start + 256, texts.length)} of ${texts.length} pieces read`)
  }
  return async (question: string): Promise<[string, number[]][]> => {
    const shared = byWords(question, entries)
    const near = await similar(question, texts)
    const ways = { words: shared, meaning: near, position: byPosition([shared, near]), paper: asInThePaper(shared, near), server: blend(shared, near) }
    return Object.entries(ways).map(([way, scores]) => [way, order(scores)])
  }
}

function difference(before: number[], after: number[]) {
  const gaps = after.map((value, index) => value - (before[index] ?? 0))
  const center = mean(gaps)
  const reach = 1.96 * Math.sqrt(gaps.reduce((sum, gap) => sum + (gap - center) ** 2, 0) / (gaps.length - 1) / gaps.length)
  return { difference: round(center), interval: [round(center - reach), round(center + reach)] }
}

async function measureDocs(rounds: string[]) {
  let texts: string[] = []
  const notebook = await openNotebook(join(data, 'docs'), { meaning: { learn: async list => void (texts = list), similar } })
  await notebook.prepare()
  const search = await searcher('docs', texts)
  const reports = []
  for (const name of rounds) {
    const questions = (JSON.parse(await read(import.meta.dirname, name, 'questions.json')) as Question[]).filter(({ evidence }) => evidence)
    const inFirstFive: Record<string, Record<string, number>> = {}
    for (const { kind, ask, evidence = [] } of questions) {
      for (const [way, ranking] of await search(ask)) {
        const found = ranking.slice(0, 5).some(index => evidence.every(pattern => new RegExp(pattern, 'i').test(texts[index] ?? '')))
        const tally = (inFirstFive[way] ??= {})
        tally[kind] = (tally[kind] ?? 0) + Number(found)
      }
    }
    reports.push({ name, pieces: texts.length, questions: questions.length, inFirstFive })
  }
  return reports
}

async function measureCollection(name: string) {
  const corpus = await lines(name, 'corpus.jsonl')
  const entries = corpus.flatMap(({ _id, title, text }) => pieces(text, title).map(piece => ({ owner: _id, text: piece })))
  const search = await searcher(name, entries.map(({ text }) => text))
  const judged = new Map<string, Map<string, number>>()
  for (const line of (await read(data, name, 'qrels', 'test.tsv')).split('\n').slice(1)) {
    const [query = '', text = '', grade] = line.trim().split('\t')
    if (Number(grade) > 0) judged.set(query, (judged.get(query) ?? new Map()).set(text, Number(grade)))
  }
  const scores: Record<string, number[]> = {}
  for (const { _id, text } of await lines(name, 'queries.jsonl')) {
    const grades = judged.get(_id)
    if (!grades) continue
    const best = gain([...grades.values()].sort((a, b) => b - a).slice(0, 10))
    for (const [way, ranking] of await search(text)) {
      const found = [...new Set(ranking.map(index => entries[index]?.owner ?? ''))].slice(0, 10)
      ;(scores[way] ??= []).push(gain(found.map(id => grades.get(id) ?? 0)) / best)
    }
  }
  const { server = [], ...others } = scores
  return {
    name,
    texts: corpus.length,
    pieces: entries.length,
    questions: server.length,
    ndcg: Object.fromEntries(Object.entries(scores).map(([way, list]) => [way, round(mean(list))])),
    serverAgainst: Object.fromEntries(Object.entries(others).map(([way, list]) => [way, difference(list, server)]))
  }
}

const reports: object[] = await measureDocs(['docs', 'docs-2'])
for (const name of ['scifact', 'nfcorpus']) reports.push(await measureCollection(name))
await mkdir(join(import.meta.dirname, 'search'), { recursive: true })
await writeFile(join(import.meta.dirname, 'search', 'results.json'), `${JSON.stringify({ model: process.env.EMBED_MODEL, reports }, null, 2)}\n`)
console.log(JSON.stringify(reports, null, 2))

import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { meaningFromEnvironment } from '../src/meaning.ts'
import { openNotebook } from '../src/notebook.ts'
import { byWords, merge, order, words } from '../src/ranking.ts'

const benchmarks = ['scifact', 'nfcorpus']
const depth = 10
const data = join(import.meta.dirname, 'data')
process.env.XDG_CACHE_HOME = data

const lines = async (name: string) =>
  (await readFile(join(data, name), 'utf8'))
    .trim()
    .split('\n')
    .map(line => JSON.parse(line) as { _id: string; title?: string; text: string })
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
const round = (value: number) => Number(value.toFixed(3))
const gain = (grades: number[]) => grades.slice(0, depth).reduce((sum, grade, position) => sum + grade / Math.log2(position + 2), 0)

function difference(before: number[], after: number[]) {
  const gaps = after.map((value, index) => value - (before[index] ?? 0))
  const center = mean(gaps)
  const reach = 1.96 * Math.sqrt(gaps.reduce((sum, gap) => sum + (gap - center) ** 2, 0) / (gaps.length - 1) / gaps.length)
  return { difference: round(center), interval: [round(center - reach), round(center + reach)] }
}

async function measure(name: string) {
  const corpus = await lines(`${name}/corpus.jsonl`)
  const texts = corpus.map(({ title = '', text }) => `${title}\n\n${text}`.trim())
  const entries = texts.map(text => ({ terms: words(text) }))
  const judged = new Map<string, Map<string, number>>()
  for (const line of (await readFile(join(data, name, 'qrels', 'test.tsv'), 'utf8')).trim().split('\n').slice(1)) {
    const [query = '', text = '', grade] = line.trim().split('\t')
    if (Number(grade) > 0) judged.set(query, (judged.get(query) ?? new Map()).set(text, Number(grade)))
  }
  const queries = (await lines(`${name}/queries.jsonl`)).filter(({ _id }) => judged.has(_id))

  for (let start = 0; start < texts.length; start += 256) {
    await meaning.learn(texts.slice(start, start + 256))
    console.error(`${new Date().toISOString()} ${name}: ${Math.min(start + 256, texts.length)} of ${texts.length} texts`)
  }

  const scores: Record<string, { ndcg: number[]; recall: number[] }> = {}
  for (const { _id, text } of queries) {
    const grades = judged.get(_id) ?? new Map<string, number>()
    const [shared, near] = [byWords(text, entries), await meaning.similar(text, texts)]
    for (const [way, list] of Object.entries({ words: shared, meaning: near, both: merge([shared, near]) })) {
      const found = order(list).slice(0, depth).map(index => grades.get(corpus[index]?._id ?? '') ?? 0)
      const { ndcg, recall } = (scores[way] ??= { ndcg: [], recall: [] })
      ndcg.push(gain(found) / gain([...grades.values()].sort((a, b) => b - a)))
      recall.push(found.filter(Boolean).length / grades.size)
    }
  }
  const { words: base, ...others } = scores
  return {
    benchmark: name,
    texts: texts.length,
    queries: queries.length,
    ways: Object.fromEntries(Object.entries(scores).map(([way, { ndcg, recall }]) => [way, { ndcg: round(mean(ndcg)), recall: round(mean(recall)) }])),
    againstWords: Object.fromEntries(Object.entries(others).map(([way, { ndcg }]) => [way, difference(base?.ndcg ?? [], ndcg)]))
  }
}

async function measureDocs() {
  const questions = (JSON.parse(await readFile(join(import.meta.dirname, 'docs', 'questions.json'), 'utf8')) as { kind: string; ask: string; evidence?: string[] }[]).filter(({ evidence }) => evidence)
  const found: Record<string, Record<string, number>> = {}
  for (const [way, options] of Object.entries({ words: {}, both: { meaning } })) {
    const notebook = await openNotebook(join(data, 'docs'), options)
    await notebook.prepare()
    const tally: Record<string, number> = (found[way] = {})
    for (const { kind, ask, evidence = [] } of questions) {
      const { hits, notice } = await notebook.search(ask)
      if (notice) throw new Error(notice)
      const hit = hits.some(({ text }) => evidence.every(pattern => new RegExp(pattern, 'i').test(text)))
      tally[kind] = (tally[kind] ?? 0) + Number(hit)
    }
  }
  return { benchmark: 'docs', questions: questions.length, rightSectionInFirstFive: found }
}

const meaning = meaningFromEnvironment() ?? (() => { throw new Error('Set EMBED_URL and EMBED_MODEL to an embedding model') })()
const results: object[] = [await measureDocs()]
for (const name of benchmarks) results.push(await measure(name))
await writeFile(join(import.meta.dirname, 'search', 'results.json'), `${JSON.stringify({ model: process.env.EMBED_MODEL, depth, results }, null, 2)}\n`)
console.log(JSON.stringify(results, null, 2))

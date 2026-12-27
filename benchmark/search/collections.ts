import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { MeaningSearch } from '../../src/search/meaning-search.ts'
import { splitPassages } from '../../src/search/passages.ts'
import { readJsonLines } from '../shared/lines.ts'
import { dataFolder } from '../shared/paths.ts'
import { mean, pairedDifference } from '../shared/statistics.ts'
import { prepareRanker } from './rankings.ts'

type Document = { _id: string; title?: string; text: string }
type Grades = Map<string, number>

const depth = 10

export async function measureCollection(name: string, meaning: MeaningSearch) {
  const documents = await readJsonLines<Document>(join(dataFolder, name, 'corpus.jsonl'))
  const passages = documents.flatMap(({ _id, title, text }) =>
    splitPassages(text, title).map(passage => ({ owner: _id, text: passage }))
  )
  const texts = passages.map(({ text }) => text)
  const rank = await prepareRanker(name, texts, meaning)
  const gradesByQuery = await readGrades(name)
  const scoresByWay: Record<string, number[]> = {}
  for (const { _id, text } of await readJsonLines<Document>(
    join(dataFolder, name, 'queries.jsonl')
  )) {
    const grades = gradesByQuery.get(_id)
    if (!grades) continue
    for (const [way, ranking] of Object.entries(await rank(text))) {
      const owners = ranking.map(position => passages[position]?.owner ?? '')
      scoresByWay[way] ??= []
      scoresByWay[way].push(measureGain(owners, grades))
    }
  }
  const { server = [], ...others } = scoresByWay
  return {
    name,
    documents: documents.length,
    passages: passages.length,
    queries: server.length,
    ndcg: mapValues(scoresByWay, scores => round(mean(scores))),
    serverMinusOther: mapValues(others, scores => {
      const { difference, interval } = pairedDifference(scores, server)
      return { difference: round(difference), interval: interval.map(round) }
    })
  }
}

async function readGrades(name: string): Promise<Map<string, Grades>> {
  const table = await readFile(join(dataFolder, name, 'qrels', 'test.tsv'), 'utf8')
  const gradesByQuery = new Map<string, Grades>()
  for (const line of table.trim().split('\n').slice(1)) {
    const [query = '', document = '', grade] = line.trim().split('\t')
    if (Number(grade) <= 0) continue
    const grades = gradesByQuery.get(query) ?? new Map()
    gradesByQuery.set(query, grades.set(document, Number(grade)))
  }
  return gradesByQuery
}

function measureGain(owners: string[], grades: Grades): number {
  const found = [...new Set(owners)].slice(0, depth).map(owner => grades.get(owner) ?? 0)
  const best = [...grades.values()].sort((first, second) => second - first).slice(0, depth)
  return discount(found) / discount(best)
}

function discount(grades: number[]): number {
  return grades.reduce((sum, grade, rank) => sum + grade / Math.log2(rank + 2), 0)
}

function mapValues<Value, Result>(
  record: Record<string, Value>,
  change: (value: Value) => Result
): Record<string, Result> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, change(value)]))
}

function round(value: number): number {
  return Number(value.toFixed(3))
}

import type { MeaningSearch } from '../../src/search/meaning-search.ts'
import { blendScores, rankPositions } from '../../src/search/ranking.ts'
import { WordIndex } from '../../src/search/word-index.ts'
import { SqliteIndex } from './sqlite-index.ts'

export type Rankings = Record<string, number[]>
export type Ranker = (question: string) => Promise<Rankings>

const textsAtOnce = 256
const depth = 100
const rankOffset = 60

export async function prepareRanker(
  name: string,
  texts: string[],
  meaning: MeaningSearch
): Promise<Ranker> {
  for (let start = 0; start < texts.length; start += textsAtOnce) {
    await meaning.learn(texts.slice(start, start + textsAtOnce))
    console.error(`${name}: ${Math.min(start + textsAtOnce, texts.length)} of ${texts.length}`)
  }
  const wordIndex = new WordIndex(texts)
  const sqliteIndex = new SqliteIndex(texts)
  return async question => {
    const byWords = wordIndex.score(question)
    const byMeaning = await meaning.score(question, texts)
    const scores = {
      sqlite: sqliteIndex.score(question),
      words: byWords,
      meaning: byMeaning,
      reciprocalRank: sumReciprocalRanks([byWords, byMeaning]),
      scaledSum: sumScaledScores(byWords, byMeaning),
      server: blendScores(byWords, byMeaning)
    }
    return Object.fromEntries(
      Object.entries(scores).map(([way, values]) => [way, rankPositions(values)])
    )
  }
}

function sumReciprocalRanks(lists: number[][]): number[] {
  const total = new Array<number>(lists[0]?.length ?? 0).fill(0)
  for (const list of lists) {
    for (const [rank, position] of rankPositions(list).slice(0, depth).entries()) {
      total[position] = (total[position] ?? 0) + 1 / (rankOffset + rank + 1)
    }
  }
  return total
}

function sumScaledScores(byWords: number[], byMeaning: number[]): number[] {
  const highestByWords = Math.max(...byWords) || 1
  const highestByMeaning = Math.max(...byMeaning)
  return blendScores(
    byWords.map(score => score / highestByWords),
    byMeaning.map(score => (score + 1) / (highestByMeaning + 1))
  )
}

const termSaturation = 1.2
const lengthPenalty = 0.75
const rankDamping = 60
const longestRanking = 100

export const fold = (text: string) => text.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC').toLowerCase()
export const words = (text: string): string[] => fold(text).match(/[\p{L}\p{M}\p{N}]+/gu) ?? []

export function byWords(query: string, entries: { terms: string[] }[]): number[] {
  const wanted = [...new Set(words(query))]
  const average = entries.reduce((sum, entry) => sum + entry.terms.length, 0) / entries.length
  const weights = wanted.map(word => {
    const holders = entries.filter(entry => entry.terms.includes(word)).length
    return Math.log(1 + (entries.length - holders + 0.5) / (holders + 0.5))
  })
  return entries.map(({ terms }) => {
    const damping = termSaturation * (1 - lengthPenalty + (lengthPenalty * terms.length) / average)
    return wanted.reduce((sum, word, index) => {
      const count = terms.filter(term => term === word).length
      return sum + ((weights[index] ?? 0) * count * (termSaturation + 1)) / (count + damping)
    }, 0)
  })
}

export const order = (scores: number[]) =>
  scores
    .map((score, index) => ({ score, index }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ index }) => index)

export function merge(lists: number[][]): number[] {
  const merged = new Array<number>(lists[0]?.length ?? 0).fill(0)
  for (const scores of lists) {
    for (const [position, index] of order(scores).slice(0, longestRanking).entries()) merged[index] = (merged[index] ?? 0) + 1 / (rankDamping + position + 1)
  }
  return merged
}

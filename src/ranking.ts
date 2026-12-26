const termSaturation = 1.2
const lengthPenalty = 0.75
const meaningWeight = 0.8

export const fold = (text: string) => text.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC').toLowerCase()
export const words = (text: string): string[] => fold(text).match(/[\p{L}\p{M}\p{N}]+/gu) ?? []

export function pieces(text: string, title = '', heading = ''): string[] {
  const cut = (text.match(/[\s\S]{1000,2000}(?!\S)|[\s\S]{1,2000}/gu) ?? []).map(piece => piece.trim()).filter(Boolean)
  return cut.map((piece, index) => {
    const places = index ? new Set([title, heading]) : title === heading ? [] : [title]
    return [...places, piece].filter(Boolean).join('\n\n')
  })
}

export function byWords(query: string, entries: { terms: string[] }[]): number[] {
  const wanted = [...new Set(words(query))]
  const average = entries.reduce((sum, entry) => sum + entry.terms.length, 0) / entries.length
  const weights = wanted.map(word => {
    const holders = entries.filter(entry => entry.terms.includes(word)).length
    return Math.log(1 + (entries.length - holders + 0.5) / (holders + 0.5))
  })
  const highest = weights.reduce((sum, weight) => sum + weight * (termSaturation + 1), 0) || 1
  return entries.map(({ terms }) => {
    const damping = termSaturation * (1 - lengthPenalty + (lengthPenalty * terms.length) / average)
    const score = wanted.reduce((sum, word, index) => {
      const count = terms.filter(term => term === word).length
      return sum + ((weights[index] ?? 0) * count * (termSaturation + 1)) / (count + damping)
    }, 0)
    return score / highest
  })
}

export const blend = (words: number[], meaning: number[]) => words.map((score, index) => (1 - meaningWeight) * score + meaningWeight * (meaning[index] ?? 0))

export const order = (scores: number[]) =>
  scores
    .map((score, index) => ({ score, index }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ index }) => index)

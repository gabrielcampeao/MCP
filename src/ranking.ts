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

export function byWords(query: string, texts: string[]): number[] {
  const wanted = [...new Set(words(query))]
  const found = texts.map(text => {
    const terms = words(text)
    return { length: terms.length, counts: wanted.map(word => terms.filter(term => term === word).length) }
  })
  const average = found.reduce((sum, { length }) => sum + length, 0) / texts.length || 1
  const weights = wanted.map((_, index) => {
    const holders = found.filter(({ counts }) => counts[index]).length
    return Math.log(1 + (texts.length - holders + 0.5) / (holders + 0.5))
  })
  const highest = weights.reduce((sum, weight) => sum + weight * (termSaturation + 1), 0) || 1
  return found.map(({ length, counts }) => {
    const damping = termSaturation * (1 - lengthPenalty + (lengthPenalty * length) / average)
    return counts.reduce((sum, count, index) => sum + ((weights[index] ?? 0) * count * (termSaturation + 1)) / (count + damping), 0) / highest
  })
}

export const blend = (words: number[], meaning: number[]) => words.map((score, index) => (1 - meaningWeight) * score + meaningWeight * (meaning[index] ?? 0))

export const order = (scores: number[]) =>
  scores
    .map((score, index) => ({ score, index }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ index }) => index)

import { splitWords } from './words.ts'

const termSaturation = 1.2
const lengthPenalty = 0.75

export class WordIndex {
  readonly #postings = new Map<string, number[]>()
  readonly #lengths: number[] = []
  readonly #averageLength: number

  constructor(texts: string[]) {
    let totalLength = 0
    for (const [position, text] of texts.entries()) {
      const words = splitWords(text)
      this.#lengths.push(words.length)
      totalLength += words.length
      this.#add(position, words)
    }
    this.#averageLength = totalLength / texts.length || 1
  }

  score(query: string): number[] {
    const scores = new Array<number>(this.#lengths.length).fill(0)
    let highestScore = 0
    for (const word of new Set(splitWords(query))) {
      const postings = this.#postings.get(word) ?? []
      const rarity = this.#measureRarity(postings.length / 2)
      highestScore += rarity * (termSaturation + 1)
      for (let entry = 0; entry < postings.length; entry += 2) {
        const position = postings[entry] ?? 0
        const count = postings[entry + 1] ?? 0
        const damping = this.#measureDamping(position)
        const gain = (rarity * count * (termSaturation + 1)) / (count + damping)
        scores[position] = (scores[position] ?? 0) + gain
      }
    }
    return scores.map(score => score / (highestScore || 1))
  }

  #add(position: number, words: string[]) {
    const counts = new Map<string, number>()
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1)
    for (const [word, count] of counts) {
      const postings = this.#postings.get(word)
      if (postings) postings.push(position, count)
      else this.#postings.set(word, [position, count])
    }
  }

  #measureRarity(holders: number): number {
    const total = this.#lengths.length
    return Math.log(1 + (total - holders + 0.5) / (holders + 0.5))
  }

  #measureDamping(position: number): number {
    const length = this.#lengths[position] ?? 0
    return termSaturation * (1 - lengthPenalty + (lengthPenalty * length) / this.#averageLength)
  }
}

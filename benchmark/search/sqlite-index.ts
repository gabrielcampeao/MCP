import { DatabaseSync } from 'node:sqlite'
import { splitWords } from '../../src/search/words.ts'

export class SqliteIndex {
  readonly #database = new DatabaseSync(':memory:')
  readonly #size: number

  constructor(texts: string[]) {
    this.#size = texts.length
    this.#database.exec('CREATE VIRTUAL TABLE passages USING fts5(text)')
    const insert = this.#database.prepare('INSERT INTO passages (rowid, text) VALUES (?, ?)')
    this.#database.exec('BEGIN')
    for (const [position, text] of texts.entries()) insert.run(position, text)
    this.#database.exec('COMMIT')
  }

  score(query: string): number[] {
    const scores = new Array<number>(this.#size).fill(0)
    const words = [...new Set(splitWords(query))].map(word => `"${word}"`)
    if (words.length === 0) return scores
    const rows = this.#database
      .prepare('SELECT rowid, -bm25(passages) AS score FROM passages WHERE passages MATCH ?')
      .all(words.join(' OR ')) as { rowid: number; score: number }[]
    for (const { rowid, score } of rows) scores[rowid] = score
    return scores
  }
}

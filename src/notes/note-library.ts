import type { MeaningSearch } from '../search/meaning-search.ts'
import { blendScores, rankPositions } from '../search/ranking.ts'
import { foldText, splitWords } from '../search/words.ts'
import { cleanText } from './clean-text.ts'
import { parseSections, sectionText, selectSections, shortenTitle } from './markdown.ts'
import { NoteIndex, type Passage, type Snapshot } from './note-index.ts'
import { isMissing, NotesFolder } from './notes-folder.ts'

export type Note = { name: string; title: string }
export type Draft = { name: string; text: string }
export type Hit = Passage & { score: number }
export type SearchResult = { hits: Hit[]; notice?: string }

type Options = { meaning?: MeaningSearch; patience?: number }

const reservedOnWindows = /^(con|prn|aux|nul|com\d|lpt\d)$/
const maxFileNameLength = 80

export class NoteLibrary {
  readonly #folder: NotesFolder
  readonly #index: NoteIndex
  readonly #meaning: MeaningSearch | undefined
  readonly #patience: number

  private constructor(folder: NotesFolder, { meaning, patience = 20_000 }: Options) {
    this.#folder = folder
    this.#index = new NoteIndex(folder)
    this.#meaning = meaning
    this.#patience = patience
  }

  static async open(path: string, options: Options = {}): Promise<NoteLibrary> {
    return new NoteLibrary(await NotesFolder.open(path), options)
  }

  get searchesByMeaning(): boolean {
    return this.#meaning !== undefined
  }

  async prepare(): Promise<void> {
    const { texts } = await this.#index.current()
    await this.#meaning?.learn(texts)
  }

  async list(): Promise<Note[]> {
    const { notes } = await this.#index.current()
    return notes
      .filter(({ problem }) => !problem)
      .map(({ file, title }) => ({ name: file.name, title }))
  }

  async read(name: string, heading?: string): Promise<string> {
    const text = await this.#readWhole(name)
    if (!heading) return text.trim()
    const wanted = foldText(shortenTitle(heading))
    const sections = selectSections(parseSections(text), found => foldText(found) === wanted)
    if (sections.length === 0) throw new Error(`No heading "${heading}" in ${name}`)
    return sections.map(sectionText).join('\n\n')
  }

  async search(query: string, limit = 5): Promise<SearchResult> {
    const snapshot = await this.#index.current()
    const { scores, warning } = await this.#score(query, snapshot)
    const hits: Hit[] = []
    for (const position of rankPositions(scores).slice(0, limit)) {
      const passage = snapshot.passages[position]
      if (passage) hits.push({ ...passage, score: roundScore(scores[position] ?? 0) })
    }
    const notice = [warning, describeGaps(snapshot)].filter(Boolean).join(' ')
    return notice ? { hits, notice } : { hits }
  }

  draft(title: string, body: string): Draft {
    const heading = cleanText(title).replace(/\s+/g, ' ').trim()
    return { name: toFileName(heading), text: `# ${heading}\n\n${cleanText(body).trim()}\n` }
  }

  async has(draft: Draft): Promise<boolean> {
    const file = await this.#folder.findIgnoringCase(draft.name)
    if (!file) return false
    const savedText = await this.#folder.read(file).catch(() => undefined)
    if (savedText === draft.text) return true
    throw new Error(`${draft.name} already exists`)
  }

  async add(draft: Draft): Promise<void> {
    if (await this.has(draft)) return
    try {
      await this.#folder.create(draft.name, draft.text)
    } catch (error) {
      const wasTaken = (error as NodeJS.ErrnoException).code === 'EEXIST'
      if (!wasTaken || !(await this.has(draft))) throw error
    }
    void this.#index.refresh()
  }

  async #readWhole(name: string): Promise<string> {
    const text =
      (await this.#readListed(name, await this.#index.current())) ??
      (await this.#readListed(name, await this.#index.refresh()))
    if (text === undefined) throw new Error(`No note named "${name}"`)
    return text
  }

  async #readListed(name: string, { notes }: Snapshot): Promise<string | undefined> {
    const file = notes.find(({ file }) => file.name === name)?.file
    if (!file) return undefined
    return this.#folder.read(file).catch(error => {
      if (isMissing(error)) return undefined
      throw error
    })
  }

  async #score(query: string, { texts, words }: Snapshot) {
    const wordScores = words.score(query)
    if (!this.#meaning) return { scores: wordScores }
    try {
      const meaningScores = await withDeadline(this.#meaning.score(query, texts), this.#patience)
      return { scores: blendScores(wordScores, meaningScores) }
    } catch (error) {
      const warning = `These results match words only. ${(error as Error).message}.`
      return { scores: wordScores, warning }
    }
  }
}

function describeGaps({ skippedNotes, closedFolders }: Snapshot): string {
  const gaps = [count(skippedNotes, 'note'), count(closedFolders, 'folder')].filter(Boolean)
  if (gaps.length === 0) return ''
  return `Left out of this search: ${gaps.join(' and ')}, too large or not readable.`
}

function count(amount: number, unit: string): string {
  return amount > 0 ? `${amount} ${unit}${amount === 1 ? '' : 's'}` : ''
}

function roundScore(score: number): number {
  return Number(score.toPrecision(4))
}

function toFileName(title: string): string {
  const name = splitWords(title).join('-').slice(0, maxFileNameLength).replace(/-$/, '')
  if (!name) throw new Error('The title needs letters or digits')
  if (reservedOnWindows.test(name)) throw new Error(`"${name}" is a reserved file name on Windows`)
  return `${name}.md`
}

async function withDeadline<Result>(work: Promise<Result>, patience: number): Promise<Result> {
  const { promise: deadline, reject } = Promise.withResolvers<never>()
  const timer = setTimeout(() => {
    reject(new Error('The embedding model is still reading the notes'))
  }, patience)
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer))
}

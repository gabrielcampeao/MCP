import { splitPassages } from '../search/passages.ts'
import { WordIndex } from '../search/word-index.ts'
import { findTitle, hasBody, parseSections, sectionText } from './markdown.ts'
import { isMissing, mapInBatches, type NoteFile, type NotesFolder } from './notes-folder.ts'

export type Passage = { note: string; heading: string; line: number; text: string }

type IndexedNote = {
  file: NoteFile
  title: string
  passages: Passage[]
  isFinal: boolean
  problem?: string
}

export type Snapshot = {
  notes: IndexedNote[]
  passages: Passage[]
  texts: string[]
  words: WordIndex
  skippedNotes: number
  closedFolders: number
}

const refreshInterval = 1_000
const maxPassagesPerNote = 10_000

export class NoteIndex {
  readonly #folder: NotesFolder
  #snapshot = buildSnapshot([])
  #latest: Promise<Snapshot> = Promise.resolve(this.#snapshot)
  #waiting: Promise<Snapshot> | undefined
  #runningRefreshes = 0
  #refreshedAt = Number.NEGATIVE_INFINITY

  constructor(folder: NotesFolder) {
    this.#folder = folder
  }

  current(): Promise<Snapshot> {
    const isFresh = performance.now() - this.#refreshedAt < refreshInterval
    return this.#runningRefreshes > 0 || isFresh ? this.#latest : this.refresh()
  }

  refresh(): Promise<Snapshot> {
    if (this.#waiting) return this.#waiting
    this.#runningRefreshes++
    const earlierRefresh = this.#latest.catch(() => {})
    this.#latest = earlierRefresh
      .then(() => {
        this.#waiting = undefined
        return this.#scan()
      })
      .finally(() => {
        this.#runningRefreshes--
        this.#refreshedAt = performance.now()
      })
    this.#waiting = this.#latest
    this.#latest.catch(() => {})
    return this.#latest
  }

  async #scan(): Promise<Snapshot> {
    const before = this.#snapshot.notes
    const knownNotes = new Map(before.map(note => [note.file.path, note]))
    const { files, closedFolders } = await this.#folder.listFiles()
    const found = await mapInBatches(files, file => this.#load(file, knownNotes.get(file.path)))
    const notes = found.filter(note => note !== undefined)
    const isUnchanged =
      closedFolders === this.#snapshot.closedFolders &&
      notes.length === before.length &&
      notes.every((note, position) => note === before[position])
    if (!isUnchanged) this.#snapshot = buildSnapshot(notes, closedFolders)
    return this.#snapshot
  }

  async #load(file: NoteFile, known?: IndexedNote): Promise<IndexedNote | undefined> {
    if (known?.isFinal && known.file.version === file.version) return known
    try {
      const text = await this.#folder.read(file)
      return { file, isFinal: file.isSettled, ...parseNote(file.name, text) }
    } catch (error) {
      if (isMissing(error)) return undefined
      const { code, message } = error as NodeJS.ErrnoException
      const isFinal = file.isSettled && !code
      if (known?.problem === message && known.isFinal === isFinal) return known
      return { file, isFinal, title: file.name, passages: [], problem: message }
    }
  }
}

function parseNote(name: string, text: string) {
  const sections = parseSections(text)
  const title = findTitle(text, sections) || name
  const passages: Passage[] = []
  for (const section of sections.filter(hasBody)) {
    const { heading, line } = section
    for (const passage of splitPassages(sectionText(section), title, heading)) {
      passages.push({ note: name, heading, line, text: passage })
    }
    if (passages.length > maxPassagesPerNote) throw new Error('The note has too many sections')
  }
  return { title, passages }
}

function buildSnapshot(notes: IndexedNote[], closedFolders = 0): Snapshot {
  const passages = notes.flatMap(note => note.passages)
  const texts = passages.map(passage => passage.text)
  const skippedNotes = notes.filter(note => note.problem).length
  return { notes, passages, texts, words: new WordIndex(texts), skippedNotes, closedFolders }
}

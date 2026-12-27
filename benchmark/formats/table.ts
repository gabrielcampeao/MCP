import { parseSections } from '../../src/notes/markdown.ts'
import { NoteLibrary } from '../../src/notes/note-library.ts'
import { splitWords } from '../../src/search/words.ts'
import { officialPages } from '../shared/paths.ts'

export type Page = { page: string; title: string; headings: number; words: number }

export async function readPageTable(): Promise<Page[]> {
  const library = await NoteLibrary.open(officialPages)
  const pages: Page[] = []
  for (const { name, title } of await library.list()) {
    const text = await library.read(name)
    const headings = parseSections(text).filter(({ heading }) => heading).length
    pages.push({ page: name, title, headings, words: splitWords(text).length })
  }
  return pages
}

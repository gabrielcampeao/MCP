import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NoteLibrary } from '../../src/notes/note-library.ts'
import { readJsonLines, toJsonLines } from '../shared/lines.ts'
import { dataFolder, officialPages, repositoryNotes } from '../shared/paths.ts'

export type LoadFolder = { name: string; path: string; notes: number; queries: string }

type Text = { _id: string; title?: string; text: string }

const workFolder = join(dataFolder, 'load')
const answersFolder = join(import.meta.dirname, '..', 'answers')
const collections = ['scifact', 'nfcorpus']
const safeId = /^[\w-]+$/

export async function prepareFolders(): Promise<LoadFolder[]> {
  await mkdir(workFolder, { recursive: true })
  const abstracts = join(workFolder, 'abstracts')
  const abstractQueries: string[] = []
  for (const collection of collections) {
    await writeAbstracts(collection, join(abstracts, collection))
    const queries = await readJsonLines<Text>(join(dataFolder, collection, 'queries.jsonl'))
    abstractQueries.push(...queries.map(({ text }) => text.slice(0, 500)))
  }
  return Promise.all([
    describe('notes', repositoryNotes, await readQuestions('notes')),
    describe('documentation', officialPages, await readQuestions('docs', 'docs-2')),
    describe('abstracts', abstracts, abstractQueries)
  ])
}

export async function copyFolder({ path }: LoadFolder, name: string): Promise<string> {
  const copy = join(workFolder, name)
  await cp(path, copy, { recursive: true })
  return copy
}

export async function writeWorkFile(name: string, content: string): Promise<string> {
  const path = join(workFolder, name)
  await writeFile(path, content)
  return path
}

async function describe(name: string, path: string, queries: string[]): Promise<LoadFolder> {
  const library = await NoteLibrary.open(path)
  const { length } = await library.list()
  const rows = toJsonLines(queries.map(query => ({ query })))
  return { name, path, notes: length, queries: await writeWorkFile(`${name}.ndjson`, rows) }
}

async function readQuestions(...sets: string[]): Promise<string[]> {
  const files = sets.map(set => readFile(join(answersFolder, set, 'questions.json'), 'utf8'))
  const questions: { ask: string }[] = (await Promise.all(files)).flatMap(text => JSON.parse(text))
  return questions.map(({ ask }) => ask)
}

async function writeAbstracts(collection: string, target: string) {
  await mkdir(target, { recursive: true })
  const texts = await readJsonLines<Text>(join(dataFolder, collection, 'corpus.jsonl'))
  for (const { _id, title, text } of texts) {
    if (!safeId.test(_id)) throw new Error(`${collection} has an id that cannot be a file name`)
    await writeFile(join(target, `${_id}.md`), title ? `# ${title}\n\n${text}\n` : `${text}\n`)
  }
}

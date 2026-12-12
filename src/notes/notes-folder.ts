import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, link, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import { cleanText } from './clean-text.ts'

export type NoteFile = {
  name: string
  path: string
  size: number
  isSettled: boolean
  version: string
}

export type FolderListing = { files: NoteFile[]; closedFolders: number }

const noteExtension = /\.mdx?$/
const maxNoteSize = 4_000_000
const timestampDoubt = 2_000

export class NotesFolder {
  readonly #root: string

  private constructor(root: string) {
    this.#root = root
  }

  static async open(path: string): Promise<NotesFolder> {
    const root = resolve(path)
    const info = await stat(root).catch(() => undefined)
    if (!info?.isDirectory()) throw new Error(`Not a folder: ${root}`)
    return new NotesFolder(root)
  }

  async listFiles(): Promise<FolderListing> {
    const found = { paths: [], closedFolders: 0 }
    await this.#collect(this.#root, found).catch(hidePath)
    const files = await mapInBatches(found.paths, path => this.#describe(path))
    return {
      files: files.filter(file => file !== undefined).sort(byName),
      closedFolders: found.closedFolders
    }
  }

  async read({ name, path, size }: NoteFile): Promise<string> {
    if (size > maxNoteSize) throw new Error(`${name} is larger than ${maxNoteSize} bytes`)
    return cleanText(await readFile(path, 'utf8').catch(hidePath))
  }

  async findIgnoringCase(name: string): Promise<NoteFile | undefined> {
    const entries = await readdir(this.#root).catch(hidePath)
    const entry = entries.find(entry => entry.toLowerCase() === name.toLowerCase())
    return entry ? this.#describe(join(this.#root, entry)) : undefined
  }

  async create(name: string, text: string): Promise<void> {
    const target = join(this.#root, name)
    const draft = join(this.#root, `.${randomUUID()}.tmp`)
    try {
      await writeFile(draft, text, { flag: 'wx' })
      await publishDraft(draft, target)
    } catch (error) {
      hidePath(error as NodeJS.ErrnoException)
    } finally {
      await rm(draft, { force: true }).catch(() => {})
    }
  }

  async #collect(folder: string, found: { paths: string[]; closedFolders: number }) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
      const path = join(folder, entry.name)
      if (entry.isFile() && noteExtension.test(entry.name)) found.paths.push(path)
      if (!entry.isDirectory()) continue
      await this.#collect(path, found).catch(error => {
        if (!isMissing(error)) found.closedFolders++
      })
    }
  }

  async #describe(path: string): Promise<NoteFile | undefined> {
    const name = this.#nameOf(path)
    try {
      const { size, mtimeMs, ctimeMs, ino } = await stat(path)
      const isSettled = [mtimeMs, ctimeMs].every(isFarFromNow)
      return { name, path, size, isSettled, version: [size, mtimeMs, ctimeMs, ino].join(' ') }
    } catch (error) {
      if (isMissing(error)) return undefined
      return { name, path, size: 0, isSettled: false, version: '' }
    }
  }

  #nameOf(path: string): string {
    const name = relative(this.#root, path).split(sep).join('/')
    return cleanText(name).replace(/\s/g, ' ')
  }
}

export function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT'
}

export async function mapInBatches<Item, Result>(
  items: Item[],
  work: (item: Item) => Promise<Result>
): Promise<Result[]> {
  const batchSize = 64
  const results: Result[] = []
  for (let start = 0; start < items.length; start += batchSize) {
    const batch = items.slice(start, start + batchSize)
    results.push(...(await Promise.all(batch.map(work))))
  }
  return results
}

async function publishDraft(draft: string, target: string) {
  try {
    await link(draft, target)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw error
    await copyFile(draft, target, constants.COPYFILE_EXCL)
  }
}

function hidePath({ code }: NodeJS.ErrnoException): never {
  throw Object.assign(new Error(`Cannot use the notes folder: ${code}`), { code })
}

function isFarFromNow(time: number): boolean {
  return Math.abs(Date.now() - time) > timestampDoubt
}

function byName(first: NoteFile, second: NoteFile): number {
  return first.name < second.name ? -1 : 1
}

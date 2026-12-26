import { readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import type { Meaning } from './meaning.ts'
import { plain } from './plain.ts'
import { blend, byWords, fold, order, pieces, words } from './ranking.ts'

export type Note = { name: string; title: string }
export type Hit = { note: string; heading: string; line: number; score: number; text: string }
export type Notebook = {
  byMeaning: boolean
  list(): Promise<Note[]>
  read(name: string, heading?: string): Promise<string>
  search(query: string, limit?: number): Promise<{ hits: Hit[]; notice?: string }>
  prepare(): Promise<void>
  draft(title: string, body: string): Promise<{ name: string; text: string }>
  add(title: string, body: string): Promise<string>
}

type Source = { name: string; path: string }
type Section = { heading: string; level: number; line: number; lines: string[] }

const reservedNames = /^(con|prn|aux|nul|com\d|lpt\d)$/
const header = /^---\n([\s\S]*?)\n---(?:\n|$)/

const short = (text: string) => [...text.slice(0, 400)].slice(0, 200).join('')

function split(text: string): Section[] {
  const sections: Section[] = [{ heading: '', level: 0, line: 1, lines: [] }]
  const headerEnd = (text.match(header)?.[0] ?? '').split('\n').length - 1
  let fence = ''
  for (const [index, line] of text.split('\n').entries()) {
    const marker = index < headerEnd ? null : line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
    const title = fence || index < headerEnd ? null : line.match(/^(#{1,6})\s+([^\s].*)$/)
    if (marker?.[1]) {
      if (!fence) {
        if (marker[1].startsWith('~') || !marker[2]?.includes('`')) fence = marker[1]
      } else if (marker[1].startsWith(fence) && !marker[2]?.trim()) fence = ''
    }
    if (title?.[1] && title[2]) sections.push({ heading: short(title[2].trimEnd().replace(/(?<!\s)\s+#+$/, '')), level: title[1].length, line: index + 1, lines: [line] })
    else sections.at(-1)?.lines.push(line)
  }
  return sections.filter(section => section.lines.some(line => line.trim()))
}

const hidePath = ({ code }: NodeJS.ErrnoException): never => {
  throw Object.assign(new Error(`Cannot use the notes folder: ${code}`), { code })
}

function titleOf(text: string, sections: Section[], name: string) {
  const [, value = ''] = text.match(header)?.[1]?.match(/^title:(.*)$/m) ?? []
  const [, double, single, bare = ''] = value.slice(0, 400).trim().match(/^(?:"([^"]+)"|'([^']+)'|([^\s"'>|#].*?))(?:\s+#.*)?$/) ?? []
  return short((double ?? single ?? bare).trim()) || sections.find(section => section.heading)?.heading || name
}

const hasText = (section: Section) => section.lines.slice(section.level ? 1 : 0).some(line => line.trim())

function slug(title: string) {
  const name = words(title).join('-').slice(0, 80).replace(/-$/, '')
  if (!name) throw new Error('The title needs letters or digits')
  if (reservedNames.test(name)) throw new Error(`"${name}" is a reserved file name on Windows`)
  return `${name}.md`
}

export async function openNotebook(folder: string, options: { meaning?: Meaning; patience?: number } = {}): Promise<Notebook> {
  const { meaning, patience = 20_000 } = options
  const root = resolve(folder)
  const isFolder = await stat(root).then(info => info.isDirectory(), () => false)
  if (!isFolder) throw new Error(`Not a folder: ${root}`)

  async function files(folder = root): Promise<Source[]> {
    const found: Source[] = []
    for (const entry of await readdir(folder, { withFileTypes: true }).catch(hidePath)) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
      const path = join(folder, entry.name)
      if (entry.isDirectory()) found.push(...(await files(path)))
      else if (entry.isFile() && /\.mdx?$/.test(entry.name)) found.push({ name: plain(relative(root, path).split(sep).join('/')).replace(/\s/g, ' '), path })
    }
    return found.sort((a, b) => (a.name < b.name ? -1 : 1))
  }

  const load = async (path: string) => plain(await readFile(path, 'utf8').catch(hidePath))
  const loadIfThere = (path: string) =>
    load(path).catch(error => {
      if (error.code === 'ENOENT') return ''
      throw error
    })

  async function sections() {
    const pages = await Promise.all(
      (await files()).map(async ({ name: note, path }) => {
        const page = await loadIfThere(path)
        const found = split(page)
        const title = titleOf(page, found, note)
        return found.filter(hasText).flatMap(({ heading, line, lines }) =>
          pieces(lines.join('\n').trim(), title, heading).map(text => ({ note, heading, line, text }))
        )
      })
    )
    return pages.flat()
  }

  async function soon<T>(work: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('The embedding model is still reading the notes')), patience)
    })
    return Promise.race([work, late]).finally(() => clearTimeout(timer))
  }

  async function draft(title: string, body: string) {
    const heading = plain(title).replace(/\s+/g, ' ').trim()
    const name = slug(heading)
    if ((await readdir(root).catch(hidePath)).some(entry => entry.toLowerCase() === name)) throw new Error(`${name} already exists`)
    return { name, text: `# ${heading}\n\n${plain(body).trim()}\n` }
  }

  return {
    byMeaning: Boolean(meaning),

    async list() {
      return Promise.all(
        (await files()).map(async ({ name, path }) => {
          const page = await loadIfThere(path)
          return { name, title: titleOf(page, split(page), name) }
        })
      )
    },

    async read(name, heading) {
      const { path } = (await files()).find(file => file.name === name) ?? {}
      if (!path) throw new Error(`No note named "${name}"`)
      const text = await load(path)
      if (!heading) return text.trim()
      const wanted = fold(short(heading))
      const sections = split(text)
      const parts = sections.flatMap((section, start) => {
        if (fold(section.heading) !== wanted) return []
        let end = start + 1
        while ((sections[end]?.level ?? 0) > section.level) end++
        return sections.slice(start, end)
      })
      if (!parts.length) throw new Error(`No heading "${heading}" in ${name}`)
      return [...new Set(parts)].map(part => part.lines.join('\n').trim()).join('\n\n')
    },

    async search(query, limit = 5) {
      const entries = await sections()
      const texts = entries.map(entry => entry.text)
      const scores = byWords(query, texts)
      const show = (scores: number[]) =>
        order(scores)
          .slice(0, limit)
          .flatMap(index => {
            const entry = entries[index]
            return entry ? [{ ...entry, score: Number((scores[index] ?? 0).toPrecision(4)) }] : []
          })
      if (!meaning) return { hits: show(scores) }
      try {
        const near = await soon(meaning.similar(query, texts))
        return { hits: show(blend(scores, near)) }
      } catch (error) {
        return { hits: show(scores), notice: `These results match words only. ${(error as Error).message}.` }
      }
    },

    async prepare() {
      await meaning?.learn((await sections()).map(entry => entry.text))
    },

    draft,

    async add(title, body) {
      const { name, text } = await draft(title, body)
      await writeFile(join(root, name), text, { flag: 'wx' }).catch(error => {
        throw error.code === 'EEXIST' ? new Error(`${name} already exists`) : hidePath(error)
      })
      return name
    }
  }
}

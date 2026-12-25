import { readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import { plain } from './plain.ts'

export type Note = { name: string; title: string }
export type Hit = { note: string; heading: string; line: number; score: number; text: string }
export type Notebook = {
  list(): Promise<Note[]>
  read(name: string, heading?: string): Promise<string>
  headings(name: string): Promise<string[]>
  search(query: string, limit?: number): Promise<Hit[]>
  draft(title: string, body: string): Promise<{ name: string; text: string }>
  add(title: string, body: string): Promise<string>
}

type Section = { heading: string; level: number; line: number; lines: string[] }

const reservedNames = /^(con|prn|aux|nul|com\d|lpt\d)$/
const termSaturation = 1.2
const lengthPenalty = 0.75

const fold = (text: string) => text.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC').toLowerCase()
const words = (text: string): string[] => fold(text).match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
const clean = (text: string) => text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')

function split(text: string): Section[] {
  const sections: Section[] = [{ heading: '', level: 0, line: 1, lines: [] }]
  let fence = ''
  for (const [index, line] of text.split('\n').entries()) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
    const title = fence ? null : line.match(/^(#{1,6})\s+([^\s].*)$/)
    if (marker?.[1]) {
      if (!fence) {
        if (marker[1].startsWith('~') || !marker[2]?.includes('`')) fence = marker[1]
      } else if (marker[1].startsWith(fence) && !marker[2]?.trim()) fence = ''
    }
    if (title?.[1] && title[2]) sections.push({ heading: title[2].trimEnd().replace(/(?<!\s)\s+#+$/, ''), level: title[1].length, line: index + 1, lines: [line] })
    else sections.at(-1)?.lines.push(line)
  }
  return sections.filter(section => section.lines.some(line => line.trim()))
}

const hasText = (section: Section) => section.lines.slice(section.level ? 1 : 0).some(line => line.trim())

function slug(title: string) {
  const name = words(title).join('-').slice(0, 80).replace(/-$/, '')
  if (!name) throw new Error('The title needs letters or digits')
  if (reservedNames.test(name)) throw new Error(`"${name}" is a reserved file name on Windows`)
  return `${name}.md`
}

export async function openNotebook(folder: string): Promise<Notebook> {
  const root = resolve(folder)
  const isFolder = await stat(root).then(info => info.isDirectory(), () => false)
  if (!isFolder) throw new Error(`Not a folder: ${root}`)

  async function names(folder = root): Promise<string[]> {
    const found: string[] = []
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
      const path = join(folder, entry.name)
      if (entry.isDirectory()) found.push(...(await names(path)))
      else if (entry.isFile() && entry.name.endsWith('.md')) found.push(relative(root, path).split(sep).join('/'))
    }
    return found.sort()
  }

  const load = async (name: string) => clean(await readFile(join(root, name), 'utf8'))
  const open = async (name: string) => {
    if (!(await names()).includes(name)) throw new Error(`No note named "${name}"`)
    return load(name)
  }
  const loadIfThere = (name: string) =>
    load(name).catch(error => {
      if (error.code === 'ENOENT') return ''
      throw error
    })

  async function draft(title: string, body: string) {
    const heading = plain(title).replace(/\s+/g, ' ').trim()
    const name = slug(heading)
    if ((await readdir(root)).some(entry => entry.toLowerCase() === name)) throw new Error(`${name} already exists`)
    return { name, text: `# ${heading}\n\n${plain(body).trim()}\n` }
  }

  return {
    async list() {
      return Promise.all(
        (await names()).map(async name => ({ name, title: split(await loadIfThere(name)).find(section => section.heading)?.heading ?? name }))
      )
    },

    async read(name, heading) {
      const text = await open(name)
      if (!heading) return text.trim()
      const sections = split(text)
      const parts = sections.flatMap((section, start) => {
        if (fold(section.heading) !== fold(heading)) return []
        const length = sections.slice(start + 1).findIndex(next => next.level <= section.level)
        return sections.slice(start, length < 0 ? undefined : start + 1 + length)
      })
      if (!parts.length) throw new Error(`No heading "${heading}" in ${name}`)
      return [...new Set(parts)].map(part => part.lines.join('\n').trim()).join('\n\n')
    },

    async headings(name) {
      return split(await open(name)).map(section => section.heading).filter(Boolean)
    },

    async search(query, limit = 5) {
      const wanted = [...new Set(words(query))]
      const entries = (
        await Promise.all(
          (await names()).map(async note =>
            split(await loadIfThere(note)).filter(hasText).map(section => {
              const text = section.lines.join('\n').trim()
              return { note, heading: section.heading, line: section.line, text, terms: words(text) }
            })
          )
        )
      ).flat()
      const average = entries.reduce((sum, entry) => sum + entry.terms.length, 0) / entries.length
      const weights = new Map(
        wanted.map(word => {
          const holders = entries.filter(entry => entry.terms.includes(word)).length
          return [word, Math.log(1 + (entries.length - holders + 0.5) / (holders + 0.5))]
        })
      )
      return entries
        .map(({ terms, ...entry }) => {
          const damping = termSaturation * (1 - lengthPenalty + (lengthPenalty * terms.length) / average)
          const score = wanted.reduce((sum, word) => {
            const count = terms.filter(term => term === word).length
            return sum + ((weights.get(word) ?? 0) * count * (termSaturation + 1)) / (count + damping)
          }, 0)
          return { ...entry, score: Number(score.toFixed(3)) }
        })
        .filter(entry => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
    },

    draft,

    async add(title, body) {
      const { name, text } = await draft(title, body)
      await writeFile(join(root, name), text, { flag: 'wx' }).catch(error => {
        throw error.code === 'EEXIST' ? new Error(`${name} already exists`) : error
      })
      return name
    }
  }
}

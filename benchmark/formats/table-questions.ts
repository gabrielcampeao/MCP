import { digest } from '../../src/digest.ts'
import type { Page } from './table.ts'

export type TableQuestion = { kind: string; ask: string; expect: string }

const amount = 20

export function writeTableQuestions(pages: Page[]): TableQuestion[] {
  return [
    ...draw('number', pages, ({ page }) => page).map(({ page, words }) => ({
      kind: 'find a number',
      ask: `How many words does the page ${page} have?`,
      expect: String(words)
    })),
    ...draw('text', pages, ({ page }) => page).map(({ page, title }) => ({
      kind: 'find a text',
      ask: `What is the title of the page ${page}?`,
      expect: title
    })),
    ...draw('reverse', keepUniqueTitles(pages), ({ page }) => page).map(({ page, title }) => ({
      kind: 'find the row',
      ask: `Which page has the title "${title}"?`,
      expect: page
    })),
    ...draw('compare', pairUp(pages), ([{ page }]) => page).map(([first, second]) => ({
      kind: 'compare two rows',
      ask: `Which page has more words, ${first.page} or ${second.page}?`,
      expect: first.words > second.words ? first.page : second.page
    })),
    ...draw('count', listFolders(pages), folder => folder).map(folder => ({
      kind: 'count rows',
      ask: `How many pages have a name that starts with ${folder}?`,
      expect: String(pages.filter(({ page }) => page.startsWith(folder)).length)
    }))
  ]
}

export function isRight({ kind, expect }: TableQuestion, reply: string): boolean {
  const isNumber = kind === 'find a number' || kind === 'count rows'
  if (isNumber) return reply.replaceAll(',', '').match(/\d+/g)?.at(-1) === expect
  const value = reply.replace(/^[\s"'`]+|[\s"'`.]+$/g, '')
  return value.toLowerCase() === expect.toLowerCase()
}

function draw<Item>(purpose: string, items: Item[], name: (item: Item) => string): Item[] {
  const ticket = (item: Item) => digest(`fieldnotes formats ${purpose} ${name(item)}`)
  return items.toSorted((a, b) => (ticket(a) < ticket(b) ? -1 : 1)).slice(0, amount)
}

function keepUniqueTitles(pages: Page[]): Page[] {
  const titles = pages.map(({ title }) => title)
  return pages.filter(({ title }) => titles.indexOf(title) === titles.lastIndexOf(title))
}

function pairUp(pages: Page[]): [Page, Page][] {
  const half = Math.floor(pages.length / 2)
  return pages.slice(0, half).flatMap((first, position): [Page, Page][] => {
    const second = pages[position + half]
    return second && second.words !== first.words ? [[first, second]] : []
  })
}

function listFolders(pages: Page[]): string[] {
  return [...new Set(pages.map(({ page }) => page.slice(0, page.lastIndexOf('/') + 1)))]
}

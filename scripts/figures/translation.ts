import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export type Language = 'en' | 'pt'

const number = /\d[\d.,]*\d|\d/g
const dictionaryFile = join(import.meta.dirname, 'portuguese.json')
const dictionary: Record<string, string> = JSON.parse(await readFile(dictionaryFile, 'utf8'))

export function translate(value: string, language: Language): string {
  const translated = translateIfKnown(value, language)
  if (translated === undefined) throw new Error(`No translation for "${value}"`)
  return translated
}

export function translateIfKnown(value: string, language: Language): string | undefined {
  if (language === 'en') return value
  const numbers = value.match(number) ?? []
  const known = dictionary[value.replace(number, '#')]
  return known?.replace(/#/g, () => swapSeparators(numbers.shift() ?? ''))
}

export function formatMonth(date: string, language: Language): string {
  const locale = language === 'pt' ? 'pt-BR' : 'en-US'
  const options = { month: 'short', year: 'numeric', timeZone: 'UTC' } as const
  const parts = new Date(`${date}-01`).toLocaleDateString(locale, options)
  const [name, year] = parts.replace('. de', '').split(' ')
  return `${name} ${year}`
}

function swapSeparators(value: string): string {
  return value.replace(/[.,]/g, mark => (mark === '.' ? ',' : '.'))
}

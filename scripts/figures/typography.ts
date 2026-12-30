import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'

export type Anchor = 'start' | 'middle' | 'end'
export type TextStyle = {
  size?: number
  color?: string
  weight?: 400 | 600 | 800
  anchor?: Anchor
  mono?: boolean
}

const files = [
  'SchibstedGrotesk-Regular.ttf',
  'SchibstedGrotesk-SemiBold.ttf',
  'SchibstedGrotesk-ExtraBold.ttf',
  'RedHatMono-Medium.ttf'
]
const widths = new Map<string, number>()

export const font = {
  loadSystemFonts: false,
  fontFiles: files.map(file => join(import.meta.dirname, '..', 'fonts', file))
}

export function writeText(x: number, y: number, value: string, style: TextStyle): string {
  const { size = 18, color = '#000000', weight = 400, anchor = 'start', mono = false } = style
  const family = mono ? 'Red Hat Mono' : 'Schibsted Grotesk'
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}" xml:space="preserve">${escapeMarkup(value)}</text>`
}

export function measureText(value: string, style: TextStyle): number {
  const markup = writeText(0, 50, value, { ...style, anchor: 'start' })
  const known = widths.get(markup)
  if (known !== undefined) return known
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="99">${markup}</svg>`
  const width = new Resvg(svg, { font }).getBBox()?.width ?? 0
  widths.set(markup, width)
  return width
}

export function wrapText(value: string, width: number, style: TextStyle): string[] {
  const rows: string[] = []
  let row = ''
  for (const word of value.split(' ')) {
    const longer = row ? `${row} ${word}` : word
    if (row && measureText(longer, style) > width) {
      rows.push(row)
      row = word
    } else row = longer
  }
  return [...rows, row]
}

function escapeMarkup(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

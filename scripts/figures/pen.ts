import { colors } from './palette.ts'
import { type Language, translate, translateIfKnown } from './translation.ts'
import { type Anchor, measureText, type TextStyle, wrapText, writeText } from './typography.ts'

export type Shape = string | Shape[]
export type Line = TextStyle & { value: string; raw?: boolean }
export type Pen = ReturnType<typeof createPen>
export type Drawing = { height: number; draw: (pen: Pen) => Shape }
type Point = [x: number, y: number]
type Stroke = { color?: string; thick?: number; fill?: string }

export const width = 880
export const margin = 24
export const inner = width - margin * 2
const leading = 1.26

export function createPen(language: Language) {
  const say = ({ value, mono, raw }: Line) => {
    if (raw) return value
    return mono ? (translateIfKnown(value, language) ?? value) : translate(value, language)
  }

  const text = (x: number, y: number, value: string, style: Omit<Line, 'value'> = {}) =>
    writeText(x, y, say({ value, ...style }), { color: colors.ink, ...style })

  const label = (x: number, y: number, room: number, lines: Line[], anchor: Anchor = 'start') => {
    let baseline = y
    return lines.flatMap(line => {
      const { size = 17 } = line
      return wrapText(say(line), room, { ...line, size }).map(value => {
        const wide = measureText(value, { ...line, size })
        if (wide > room + 1) throw new Error(`"${value}" is ${wide} wide, has ${room}`)
        const row = writeText(x, baseline, value, { color: colors.ink, ...line, size, anchor })
        baseline += size * leading
        return row
      })
    })
  }

  return { language, text, label }
}

export function stroke(path: string, style: Stroke = {}): string {
  const { color = colors.ink, thick = 2.4, fill = 'none' } = style
  return `<path d="${path}" fill="${fill}" stroke="${color}" stroke-width="${thick}" stroke-linecap="round" stroke-linejoin="round"/>`
}

export function dot(x: number, y: number, radius: number, color: string): string {
  return `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}"/>`
}

export function arrow([x1, y1]: Point, [x2, y2]: Point, color = colors.ink, bend = 0): string {
  const length = Math.hypot(x2 - x1, y2 - y1)
  const [cx, cy] = [
    (x1 + x2) / 2 + ((y2 - y1) / length) * bend,
    (y1 + y2) / 2 - ((x2 - x1) / length) * bend
  ]
  const angle = Math.atan2(y2 - cy, x2 - cx)
  const wing = (turn: number) =>
    `${x2 - 12 * Math.cos(angle + turn)} ${y2 - 12 * Math.sin(angle + turn)}`
  return stroke(`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}M${wing(0.5)}L${x2} ${y2}L${wing(-0.5)}`, {
    color
  })
}

export function compose(shape: Shape): string {
  const parts = flatten(shape)
  const isText = (part: string) => part.startsWith('<text')
  const drawn = parts.filter(part => !isText(part)).join('')
  return `<g filter="url(#hand)">${drawn}</g>${parts.filter(isText).join('')}`
}

function flatten(shape: Shape): string[] {
  return Array.isArray(shape) ? shape.flatMap(flatten) : [shape]
}

import { colors } from '../palette.ts'
import { type Drawing, stroke, width } from '../pen.ts'
import { readScreen } from '../records.ts'

const columns = 80

const screen = async (name: string, command: string): Promise<Drawing> => {
  const typed = wrap(`$ ${command}`)
  const printed = wrap((await readScreen(name)).trim())
  const rule = typed.length * 25 + 32
  const height = rule + printed.length * 25 + 40
  const [right, bottom] = [width - 4, height - 4]
  return {
    height,
    draw: pen => {
      const write = (rows: string[], top: number, color: string) =>
        rows.map((value, index) =>
          pen.text(28, top + index * 25, value, { size: 16.5, mono: true, color })
        )
      return [
        stroke(
          `M16 4H${right - 12}Q${right} 4 ${right} 16V${bottom - 12}Q${right} ${bottom} ${right - 12} ${bottom}H16Q4 ${bottom} 4 ${bottom - 12}V16Q4 4 16 4ZM4 ${rule}H${right}`
        ),
        write(typed, 35, colors.app),
        write(printed, rule + 32, colors.ink)
      ]
    }
  }
}

function wrap(value: string): string[] {
  return value.split('\n').flatMap(paragraph => {
    const rows = ['']
    for (const word of paragraph.split(' ')) {
      const row = rows.at(-1) ?? ''
      if (row && row.length + word.length + 1 > columns) rows.push(word)
      else rows[rows.length - 1] = row ? `${row} ${word}` : word
    }
    return rows
  })
}

export const question = await screen(
  'question',
  'npm run ask -- "When did OpenAI announce support for MCP, and in which product first?"'
)
export const approval = await screen(
  'approval',
  'npm run ask -- --write \'Use add_note to save a note titled "Reading list" with the body "Start with ReAct, then MCPTox."\''
)

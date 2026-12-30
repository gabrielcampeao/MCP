import { colors } from '../palette.ts'
import { arrow, type Drawing, dot, inner, margin, stroke, width } from '../pen.ts'
import { readBenchmark } from '../records.ts'
import { formatMonth } from '../translation.ts'
import { measureText } from '../typography.ts'

type Way = 'alone' | 'words' | 'both'
type Summary = { way: Way; right: number; total: number; rightByKind: Record<string, number> }
type Event = [date: string, name: string, note: string]

const { ink, muted, faint, app, server, paper } = colors
const answers = ['answers', 'docs-2'] as const
const { summary } = await readBenchmark<{ summary: Summary[] }>(...answers, 'results.json')
const asked = await readBenchmark<{ kind: string }[]>(...answers, 'questions.json')
const agents: Event[] = [
  ['2022-10', 'ReAct', 'think, act, read the result, repeat'],
  ['2023-02', 'Toolformer', 'a model learns when to call an API'],
  ['2023-06', 'Function calling', 'OpenAI models ask for a function in JSON'],
  ['2023-10', 'SWE-bench', 'a test made of 2,294 real GitHub issues'],
  ['2024-05', 'SWE-agent', 'better tools around the model help it'],
  ['2025-02', 'Claude Code', 'a harness that runs in the terminal'],
  ['2026-01', 'Codex harness', 'OpenAI explains the loop inside it'],
  ['2026-12', 'HarnessTax', 'measures what a harness adds to the cost']
]
const protocol: Event[] = [
  ['2024-11', 'MCP is announced', 'by Anthropic, as an open standard'],
  ['2025-03', 'OpenAI adopts it', 'and Google follows two weeks later'],
  ['2025-12', 'A neutral home', 'Anthropic donates it to a foundation'],
  ['2026-07', 'No more sessions', 'each request stands on its own']
]

export const results: Drawing = {
  height: 330,
  draw: pen => {
    const ways: Record<Way, [string, string, string]> = {
      alone: [ink, 'Model alone', 'no server'],
      words: [app, 'With this server', 'search by words'],
      both: [server, 'With this server', 'words and meaning']
    }
    const kinds = {
      'same words': 'Same words',
      'other words': 'Other words',
      portuguese: 'Portuguese',
      'no answer': 'Not in the text'
    }
    const columnX = (index: number) => 204 + index * 147
    const last = 790
    const amount = (kind: string) => asked.filter(question => question.kind === kind).length
    const header = (x: number, title: string, size: number) => [
      pen.text(x, 24, title, { size: 16, weight: 600 }),
      pen.text(x, 46, `of ${size}`, { size: 16, color: muted })
    ]
    return [
      Object.entries(kinds).map(([kind, title], index) =>
        header(columnX(index), title, amount(kind))
      ),
      header(last, 'All', summary[0]?.total ?? 0),
      summary.map(({ way, right, rightByKind }, index) => {
        const [color, title, about] = ways[way]
        const y = 66 + index * 88
        return [
          stroke(`M${margin} ${y}H${margin + inner}`, { color: faint, thick: 1.6 }),
          pen.text(margin, y + 38, title, { size: 19, weight: 600 }),
          pen.text(margin, y + 61, about, { size: 16, color: muted }),
          Object.keys(kinds).map((kind, column) => {
            const count = rightByKind[kind] ?? 0
            return [
              stroke(tally(columnX(column) + 2, y + 18, count), { color, thick: 2.6 }),
              pen.text(columnX(column), y + 74, String(count), { size: 20, weight: 600 })
            ]
          }),
          pen.text(last - 2, y + 62, String(right), { size: 50, weight: 800 })
        ]
      })
    ]
  }
}

export const studies: Drawing = {
  height: 440,
  draw: pen => {
    const rows: { name: string; note: string; value: number; before?: number }[] = [
      {
        name: 'SWE-agent, 2024',
        note: 'coding tasks solved with better tools',
        value: 12.5
      },
      {
        name: 'RAG-MCP, 2025',
        note: 'right tool chosen, before and after a tool search',
        before: 13.62,
        value: 43.13
      },
      {
        name: 'LiveMCPBench, 2025',
        note: 'everyday tasks solved by the best model',
        value: 78.95
      },
      {
        name: 'MCPTox, 2025',
        note: 'attacks that worked on the weakest agent',
        value: 72.8
      },
      {
        name: 'CaMeL, 2025',
        note: 'tasks solved, before and after a strong defense',
        before: 84,
        value: 77
      }
    ]
    const [start, length] = [400, 440]
    const place = (value: number) => start + (value / 100) * length
    return [
      [0, 50, 100].map(value => [
        pen.text(place(value), 18, `${value}%`, { size: 15, color: muted, anchor: 'middle' }),
        stroke(`M${place(value)} 30V392`, { color: faint, thick: 1.6 })
      ]),
      rows.map(({ name, note, value, before }, index) => {
        const y = 66 + index * 74
        const falling = before !== undefined && before > value
        const side = falling ? 'end' : 'middle'
        const change =
          before === undefined
            ? stroke(`M${start} ${y}H${place(value)}`, { color: app, thick: 3 })
            : [
                arrow([place(before), y], [place(value) + (falling ? 11 : -11), y], app),
                stroke(`M${place(before) - 6} ${y}a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z`, {
                  fill: paper
                }),
                pen.text(place(before) + (falling ? 10 : 0), y - 15, `${before}%`, {
                  size: 16,
                  color: muted,
                  anchor: falling ? 'start' : 'middle'
                })
              ]
        return [
          pen.text(margin, y - 2, name, { size: 19, weight: 600 }),
          pen.label(margin, y + 20, 352, [{ value: note, size: 16, color: muted }]),
          change,
          dot(place(value), y, 8, app),
          pen.text(place(value) + (falling ? 4 : 0), y - 15, `${value}%`, {
            size: 19,
            weight: 600,
            anchor: side
          })
        ]
      }),
      pen.text(
        margin,
        428,
        'Each line measures a different thing, so do not compare one with another.',
        { size: 16 }
      )
    ]
  }
}

const historyEnd = Math.max(...[...agents, ...protocol].map(([date]) => monthY(date))) + 14

export const history: Drawing = {
  height: historyEnd + 20,
  draw: pen => {
    const middle = 440
    const entry = (y: number, side: 'left' | 'right', [date, name, note]: Event) => {
      const left = side === 'left'
      const x = middle + (left ? -34 : 34)
      const anchor = left ? 'end' : 'start'
      const when = formatMonth(date, pen.language)
      const dateStyle = { size: 16, color: muted, anchor, raw: true } as const
      const shift = measureText(when, dateStyle) + 12
      const color = left ? app : server
      return [
        stroke(`M${middle} ${y}H${middle + (left ? -18 : 18)}`, { color, thick: 3 }),
        dot(middle + (left ? -20 : 20), y, 6, color),
        pen.text(x, y + 6, when, dateStyle),
        pen.text(x + (left ? -shift : shift), y + 6, name, { size: 20, weight: 600, anchor }),
        pen.text(x, y + 29, note, { size: 16, anchor })
      ]
    }
    const heading = { size: 25, weight: 600 } as const
    return [
      pen.text(middle - 34, 30, 'The model and its harness', { ...heading, anchor: 'end' }),
      pen.text(middle + 34, 30, 'The protocol', heading),
      stroke(`M${middle} 54V104M${middle} 158V${historyEnd}`, { thick: 2.6 }),
      [118, 131, 144].map(y => dot(middle, y, 2.2, ink)),
      entry(78, 'right', ['2016-06', 'Language Server Protocol', 'the same idea for code editors']),
      agents.map(item => entry(monthY(item[0]), 'left', item)),
      protocol.map(item => entry(monthY(item[0]), 'right', item))
    ]
  }
}

export const timeline: Drawing = {
  height: 500,
  draw: pen => {
    const [start, end] = [Date.UTC(2024, 9, 10), Date.UTC(2026, 9, 10)]
    const place = (date: string) => margin + ((Date.parse(date) - start) / (end - start)) * inner
    const [axis, step] = [252, 58]
    const revisions: [string, string, number][] = [
      ['2024-11-05', 'First revision', 3],
      ['2025-03-26', 'Streamable HTTP', 2],
      ['2025-06-18', 'Elicitation', 1],
      ['2025-11-25', 'Tasks (experimental)', 1],
      ['2026-07-28', 'Stateless', 1]
    ]
    const events: [string, string, number][] = [
      ['2024-11-25', 'Public launch', 3],
      ['2025-03-26', 'OpenAI adds support', 2],
      ['2025-04-09', 'Google follows', 1],
      ['2025-09-08', 'Registry preview', 2],
      ['2025-12-09', 'Moves to the Linux Foundation', 1]
    ]
    const flag = ([date, name, level]: [string, string, number], color: string, up: boolean) => {
      const x = place(date)
      const fits = x + 140 < width
      const y = up ? axis - 6 - level * step : axis + 30 + (level - 1) * step
      return [
        stroke(`M${x} ${axis}V${up ? y - 13 : y + 24}`, { color, thick: 2.6 }),
        dot(x, axis, 5, color),
        pen.label(
          x + (fits ? 10 : -10),
          y,
          240,
          [
            { value: name, size: 16.5, weight: 600 },
            { value: date, mono: true, raw: true, size: 14, color: muted }
          ],
          fits ? 'start' : 'end'
        )
      ]
    }
    const heading = { size: 25, weight: 600 } as const
    return [
      pen.text(margin, 30, 'Revisions of the specification', heading),
      pen.text(margin, 480, 'What happened around it', heading),
      stroke(`M${margin} ${axis}H${margin + inner}`),
      revisions.map(item => flag(item, server, true)),
      events.map(item => flag(item, app, false))
    ]
  }
}

function monthY(date: string): number {
  const [year = 0, month = 0] = date.split('-').map(Number)
  return 176 + ((year - 2022) * 12 + month - 10) * 15
}

function tally(x: number, y: number, count: number): string {
  return Array.from({ length: count }, (_, index) => {
    const left = x + Math.floor(index / 5) * 27
    return index % 5 === 4
      ? `M${left - 4} ${y + 26}L${left + 19} ${y + 6}`
      : `M${left + (index % 5) * 5} ${y}V${y + 32}`
  }).join('')
}

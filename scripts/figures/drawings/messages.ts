import { cabinet, laptop, person, typewriter } from '../objects.ts'
import { colors } from '../palette.ts'
import { arrow, type Drawing, type Line, type Pen, stroke } from '../pen.ts'
import { describe, type Entry, readCapture } from '../records.ts'

type Lane = { name: string; sketch: typeof person; color: string; x: number }

const { ink, muted, faint, app, server } = colors
const question = (await readCapture('question')) as [Entry, Entry, Entry, Entry]
const approval = (await readCapture('approval')).slice(-4) as [Entry, Entry, Entry, Entry]
const former = await readCapture('stdio-2025-11-25')
const current = await readCapture('stdio-2026-07-28')

const personAt = (x: number): Lane => ({ name: 'Person', sketch: person, color: ink, x })
const hostAt = (x: number, name = 'Host'): Lane => ({ name, sketch: laptop, color: app, x })
const modelAt = (x: number): Lane => ({ name: 'Model', sketch: typewriter, color: ink, x })
const serverAt = (x: number): Lane => ({ name: 'Server', sketch: cabinet, color: server, x })

export const exchange: Drawing = {
  height: 640,
  draw: pen => {
    const [you, host, model, notes] = [personAt(70), hostAt(300), modelAt(540), serverAt(810)]
    const [list, listed, call, reply] = question
    const tools = listed.message.result?.tools?.length
    const sections = reply.message.result?.structuredContent?.results.length
    const rows: [Lane, Lane, string, Entry?][] = [
      [you, host, 'asks a question'],
      [host, notes, describe(list), list],
      [notes, host, `${tools} tools`, listed],
      [host, model, 'question and tools'],
      [model, host, `wants ${call.message.params?.name}`],
      [host, notes, describe(call), call],
      [notes, host, `${sections} sections`, reply],
      [host, model, 'the sections'],
      [model, host, 'the answer'],
      [host, you, 'answer with source']
    ]
    return [
      lanes(pen, [you, host, model, notes], 628),
      rows.map(([from, to, value, entry], index) => {
        const y = 168 + index * 49
        const time = entry
          ? pen.text(notes.x - 16, y - 9, `at ${entry.ms} ms`, {
              mono: true,
              size: 15,
              anchor: 'end',
              color: muted
            })
          : []
        return [message(pen, from, to, y, [{ value, mono: value.includes('/') }]), time]
      })
    ]
  }
}

export const handshake: Drawing = {
  height: 460,
  draw: pen => {
    const side = (left: number, title: string, note: string, entries: Entry[]) => {
      const [client, notes] = [hostAt(left + 50, 'Client'), serverAt(left + 340)]
      return [
        pen.text(left, 30, title, { size: 25, weight: 600 }),
        pen.text(left, 58, note, { size: 16, color: muted }),
        lanes(pen, [client, notes], 448, 72),
        entries.map((entry, index) => {
          const [from, to] = entry.from === 'client' ? [client, notes] : [notes, client]
          return message(pen, from, to, 238 + index * 48, [{ value: describe(entry), mono: true }])
        })
      ]
    }
    return [
      side(24, 'Up to 2025-11-25', 'The connection has to be opened first', former),
      side(476, 'Since 2026-07-28', 'Each request brings its version and capabilities', current)
    ]
  }
}

export const consent: Drawing = {
  height: 510,
  draw: pen => {
    const [you, host, notes] = [personAt(70), hostAt(350), serverAt(810)]
    const [call, ask, retry, done] = approval
    const title = call.message.params?.arguments?.title
    const prompt = ask.message.result?.inputRequests?.save.params.message.split('\n')[0]
    const answer = retry.message.params?.inputResponses?.save.action
    const saved = done.message.result?.content?.[0]?.text
    const detail = (y: number, value: string) =>
      pen.text(host.x + 18, y + 21, value, { mono: true, size: 14.5, color: muted })
    return [
      lanes(pen, [you, host, notes], 498),
      message(pen, host, notes, 172, [{ value: `${describe(call)}, id ${call.message.id}` }]),
      detail(172, `add_note "${title}"`),
      message(pen, notes, host, 232, [{ value: describe(ask) }]),
      detail(232, `"${prompt}"`),
      message(pen, host, you, 284, [{ value: 'shows the full text' }]),
      message(pen, you, host, 332, [{ value: 'agrees' }]),
      message(pen, host, notes, 384, [
        { value: `${describe(retry)} again, id ${retry.message.id}` }
      ]),
      detail(384, `inputResponses: ${answer}`),
      message(pen, notes, host, 446, [{ value: describe(done) }]),
      detail(446, `"${saved}"`)
    ]
  }
}

function lanes(pen: Pen, all: Lane[], bottom: number, top = 0) {
  return all.map(({ name, sketch, x }) => [
    sketch(x, top + 78, 0.62),
    pen.text(x, top + 102, name, { size: 19, weight: 600, anchor: 'middle' }),
    stroke(`M${x} ${top + 114}V${bottom}`, { color: faint, thick: 2 })
  ])
}

function message(pen: Pen, from: Lane, to: Lane, y: number, lines: Line[]) {
  const forward = from.x < to.x
  const gap = forward ? 6 : -6
  const left = Math.min(from.x, to.x)
  return [
    arrow([from.x + gap, y], [to.x - gap, y], from.color),
    pen.label(left + 18, y - 9, Math.abs(to.x - from.x) - 24, lines)
  ]
}

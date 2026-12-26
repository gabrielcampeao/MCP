import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'

type Theme = { ink: string; muted: string; rule: string; block: string; client: string; server: string }
type Entry = { ms: number; from: 'client' | 'server'; message: Record<string, any> }
type TextStyle = { size?: number; color?: string; weight?: number; anchor?: 'start' | 'middle' | 'end'; mono?: boolean }
type Drawing = (theme: Theme) => { height: number; body: string }

const width = 820
const fonts = ['IBMPlexMono-Regular.ttf', 'IBMPlexSansCondensed-Regular.ttf', 'IBMPlexSansCondensed-SemiBold.ttf']
const themes: Record<string, Theme> = {
  light: { ink: '#1a1f26', muted: '#59636e', rule: '#c3cad2', block: '#edf0f3', client: '#0a58a3', server: '#a83c14' },
  dark: { ink: '#e8ebee', muted: '#9aa4af', rule: '#3d4650', block: '#1c232b', client: '#74b6f2', server: '#f09a72' }
}

const root = join(import.meta.dirname, '..')
const capture = (name: string) => readFile(join(root, 'docs', 'captures', name), 'utf8')
const wire = async (name: string): Promise<Entry[]> => JSON.parse(await capture(name))
const question = await wire('question.json')
const approval = await wire('approval.json')
const former = await wire('stdio-2025-11-25.json')
const current = await wire('stdio-2026-07-28.json')

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function text(x: number, y: number, value: string, theme: Theme, style: TextStyle = {}) {
  const { size = 17, color = theme.ink, weight = 400, anchor = 'start', mono = false } = style
  const family = mono ? 'IBM Plex Mono' : 'IBM Plex Sans Condensed'
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}" xml:space="preserve">${escape(value)}</text>`
}

const line = (x1: number, y1: number, x2: number, y2: number, color: string, thickness = 1.5, dash = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${thickness}"${dash && ` stroke-dasharray="${dash}"`}/>`

const block = (x: number, y: number, w: number, h: number, color: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`

function arrow(x1: number, y1: number, x2: number, y2: number, color: string) {
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const at = (distance: number, side: number) =>
    `${x2 - distance * Math.cos(angle) + side * Math.sin(angle)},${y2 - distance * Math.sin(angle) - side * Math.cos(angle)}`
  return (
    line(x1, y1, x2 - 8 * Math.cos(angle), y2 - 8 * Math.sin(angle), color, 2) +
    `<polygon points="${x2},${y2} ${at(11, 5)} ${at(11, -5)}" fill="${color}"/>`
  )
}

const label = ({ message }: Entry) => message.method ?? message.result?.resultType ?? 'result'

const cover: Drawing = theme => {
  const steps = ['You ask', 'The model picks a tool', 'The MCP server runs it', 'You get an answer']
  const starts = [0, 128, 384, 640]
  return {
    height: 200,
    body:
      text(-3, 74, 'Model Context Protocol', theme, { size: 84, weight: 600 }) +
      text(0, 114, 'How an AI model gets to use your files and tools', theme, { size: 23, color: theme.muted }) +
      line(0, 146, width, 146, theme.rule) +
      steps.map((step, index) => text(starts[index] ?? 0, 186, step, theme, { size: 21, color: index === 2 ? theme.server : theme.ink })).join('') +
      [[78, 118], [332, 374], [588, 630]].map(([from = 0, to = 0]) => arrow(from, 180, to, 180, theme.muted)).join('')
  }
}

const steps: Drawing = theme => {
  const node = (x: number, y: number, w: number, title: string, note: string) =>
    block(x, y, w, 84, theme.block) + text(x + 16, y + 34, title, theme, { size: 21, weight: 600 }) + text(x + 16, y + 60, note, theme, { size: 16, color: theme.muted })
  const step = (x: number, y: number, number: number, value: string, anchor: 'start' | 'middle' | 'end' = 'start') =>
    text(x, y, `${number}. ${value}`, theme, { size: 17, anchor })
  return {
    height: 300,
    body:
      node(300, 0, 230, 'Model', 'decides what it needs') +
      node(300, 196, 230, 'App', 'Claude Code, an editor, a chat') +
      node(650, 196, 170, 'MCP server', 'searches the notes') +
      text(0, 232, 'You', theme, { size: 21, weight: 600 }) +
      arrow(50, 218, 292, 218, theme.ink) +
      arrow(292, 258, 50, 258, theme.ink) +
      step(171, 208, 1, 'question', 'middle') +
      step(171, 282, 6, 'answer', 'middle') +
      arrow(370, 188, 370, 92, theme.ink) +
      arrow(460, 92, 460, 188, theme.ink) +
      step(356, 146, 2, 'question and list of tools', 'end') +
      step(474, 146, 3, '"please run search_notes"') +
      arrow(538, 218, 642, 218, theme.client) +
      arrow(642, 258, 538, 258, theme.server) +
      step(590, 208, 4, 'call', 'middle') +
      step(590, 282, 5, 'result', 'middle')
  }
}

const connectors: Drawing = theme => {
  const apps = ['Chat app', 'Code editor', 'Terminal agent', 'Internal bot']
  const services = ['Files', 'Database', 'Tickets', 'Calendar', 'Search']
  const appY = (index: number) => 82 + index * 52
  const serviceY = (index: number) => 62 + index * 48
  const side = (x: number, title: string) =>
    text(x, 24, title, theme, { size: 21, weight: 600 }) +
    apps.map((name, index) => text(x, appY(index) + 5, name, theme)).join('') +
    services.map((name, index) => text(x + 300, serviceY(index) + 5, name, theme)).join('')
  const right = 450
  const middle = right + 198
  return {
    height: 312,
    body:
      side(0, 'Without a standard') +
      side(right, 'With MCP') +
      apps.flatMap((_, a) => services.map((_, s) => line(114, appY(a), 292, serviceY(s), theme.muted, 1.2))).join('') +
      apps.map((_, index) => line(right + 114, appY(index), middle, appY(index), theme.client, 2)).join('') +
      services.map((_, index) => line(middle, serviceY(index), right + 292, serviceY(index), theme.server, 2)).join('') +
      line(middle, 52, middle, 264, theme.ink, 5) +
      text(0, 304, `${apps.length} x ${services.length} = ${apps.length * services.length} connectors to write`, theme, { color: theme.muted }) +
      text(right, 304, `${apps.length} clients + ${services.length} servers = ${apps.length + services.length} pieces`, theme, { color: theme.muted })
  }
}

const roles: Drawing = theme => {
  const node = (x: number, y: number, w: number, h: number, title: string, lines: string[]) =>
    block(x, y, w, h, theme.block) +
    text(x + 16, y + 30, title, theme, { size: 20, weight: 600 }) +
    lines.map((value, index) => text(x + 16, y + 54 + index * 21, value, theme, { size: 16, color: theme.muted })).join('')
  const link = (y: number, name: string) =>
    `<circle cx="470" cy="${y}" r="7" fill="${theme.client}"/>` +
    text(456, y + 5, 'client', theme, { size: 16, anchor: 'end', color: theme.client }) +
    arrow(480, y - 6, 606, y - 6, theme.client) +
    arrow(606, y + 8, 480, y + 8, theme.server) +
    text(543, y - 15, name, theme, { size: 16, anchor: 'middle', color: theme.muted })
  return {
    height: 352,
    body:
      text(0, 226, 'Person', theme, { size: 20, weight: 600 }) +
      text(0, 248, 'asks and approves', theme, { size: 16, color: theme.muted }) +
      arrow(134, 214, 214, 214, theme.ink) +
      arrow(214, 230, 134, 230, theme.ink) +
      node(220, 0, 250, 82, 'Model', ['reads and writes text only']) +
      arrow(322, 142, 322, 88, theme.ink) +
      arrow(352, 88, 352, 142, theme.ink) +
      text(366, 121, "the model's own API", theme, { size: 16, color: theme.muted }) +
      node(220, 148, 250, 204, 'Host', ['chat app, editor, agent', 'asks for permission', 'runs one client', 'for each server']) +
      link(246, 'MCP') +
      link(322, 'MCP') +
      node(612, 204, 208, 66, 'Notes server', ['your computer']) +
      node(612, 286, 208, 66, 'Tickets server', ['the internet'])
  }
}

function sequence(theme: Theme, lanes: [string, number][], top: number, bottom: number) {
  return lanes
    .map(([name, x]) => text(x, top, name, theme, { size: 19, weight: 600, anchor: 'middle' }) + line(x, top + 14, x, bottom, theme.rule, 1.5))
    .join('')
}

const exchange: Drawing = theme => {
  const [person, host, model, server] = [44, 270, 480, 770]
  const [list, listed, call, reply] = question as [Entry, Entry, Entry, Entry]
  const time = (y: number, entry: Entry) => text(server - 12, y + 19, `${entry.ms} ms`, theme, { size: 14, mono: true, color: theme.muted, anchor: 'end' })
  const step = (y: number, from: number, to: number, value: string, color: string) =>
    arrow(from, y, to, y, color) + text(Math.min(from, to) + 14, y - 8, value, theme, { size: 16 })
  const overModel = (y: number, from: number, to: number, value: string, color: string, entry: Entry) =>
    arrow(from, y, to, y, color) + text(model + 14, y - 8, value, theme, { size: 16 }) + time(y, entry)
  const tools = listed.message.result.tools.length
  return {
    height: 470,
    body:
      sequence(theme, [['Person', person], ['Host', host], ['Model', model], ['Server', server]], 20, 470) +
      step(66, person, host, 'asks a question', theme.ink) +
      overModel(104, host, server, label(list), theme.client, list) +
      overModel(150, server, host, `${tools} tools`, theme.server, listed) +
      step(196, host, model, 'question and tools', theme.ink) +
      step(242, model, host, `wants ${call.message.params.name}`, theme.ink) +
      overModel(288, host, server, label(call), theme.client, call) +
      overModel(334, server, host, `${reply.message.result.structuredContent.results.length} sections`, theme.server, reply) +
      step(380, host, model, 'the sections', theme.ink) +
      step(418, model, host, 'the answer', theme.ink) +
      step(456, host, person, 'answer with its source', theme.ink)
  }
}

const handshake: Drawing = theme => {
  const side = (left: number, title: string, note: string, entries: Entry[]) => {
    const [client, server] = [left + 36, left + 330]
    return (
      text(left, 24, title, theme, { size: 21, weight: 600 }) +
      text(left, 48, note, theme, { size: 16, color: theme.muted }) +
      sequence(theme, [['Client', client], ['Server', server]], 90, 344) +
      entries
        .map((entry, index) => {
          const y = 142 + index * 46
          const sent = entry.from === 'client'
          return (
            arrow(sent ? client : server, y, sent ? server : client, y, sent ? theme.client : theme.server) +
            text(client + 14, y - 8, label(entry), theme, { size: 15, mono: true })
          )
        })
        .join('')
    )
  }
  return {
    height: 344,
    body:
      side(0, 'Up to 2025-11-25', 'The connection has to be opened first', former) +
      side(450, 'Since 2026-07-28', 'Each request brings its version and capabilities', current)
  }
}

const consent: Drawing = theme => {
  const [person, host, server] = [44, 330, 770]
  const [call, ask, retry, done] = approval.slice(-4) as [Entry, Entry, Entry, Entry]
  const title = call.message.params.arguments.title
  const step = (y: number, from: number, to: number, value: string, detail: string, color: string) =>
    arrow(from, y, to, y, color) +
    text(Math.min(from, to) + 14, y - 9, value, theme, { size: 16 }) +
    (detail && text(Math.min(from, to) + 14, y + 20, detail, theme, { size: 14, mono: true, color: theme.muted }))
  const prompt = ask.message.result.inputRequests.save.params.message.split('\n')[0]
  return {
    height: 366,
    body:
      sequence(theme, [['Person', person], ['Host', host], ['Server', server]], 20, 366) +
      step(72, host, server, `${label(call)}, id ${call.message.id}`, `add_note "${title}"`, theme.client) +
      step(128, server, host, label(ask), `"${prompt}"`, theme.server) +
      step(176, host, person, 'shows the full text', '', theme.ink) +
      step(218, person, host, 'agrees', '', theme.ink) +
      step(270, host, server, `${label(retry)} again, id ${retry.message.id}`, `inputResponses: ${retry.message.params.inputResponses.save.action}`, theme.client) +
      step(326, server, host, label(done), `"${done.message.result.content[0].text}"`, theme.server)
  }
}

const timeline: Drawing = theme => {
  const start = Date.UTC(2024, 9, 1)
  const end = Date.UTC(2026, 9, 1)
  const place = (date: string) => ((Date.parse(date) - start) / (end - start)) * width
  const axis = 176
  const revisions: [string, string, number][] = [
    ['2024-11-05', 'First revision', 0],
    ['2025-03-26', 'Streamable HTTP', 0],
    ['2025-06-18', 'Elicitation', 1],
    ['2025-11-25', 'Tasks (experimental)', 0],
    ['2026-07-28', 'Stateless', 0]
  ]
  const events: [string, string, number][] = [
    ['2024-11-25', 'Public launch', 0],
    ['2025-03-26', 'OpenAI adds support', 1],
    ['2025-04-09', 'Google follows', 0],
    ['2025-09-08', 'Registry preview', 1],
    ['2025-12-09', 'Moves to the Linux Foundation', 0]
  ]
  const day = (date: string) => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  return {
    height: 344,
    body:
      text(0, 22, 'Revisions of the specification', theme, { size: 19, weight: 600, color: theme.client }) +
      text(0, 338, 'What happened around it', theme, { size: 19, weight: 600, color: theme.server }) +
      line(0, axis, width, axis, theme.ink, 2) +
      ['2025-01-01', '2026-01-01'].map(date => line(place(date), axis - 7, place(date), axis + 7, theme.ink, 2) + text(place(date) + 6, axis + 19, date.slice(0, 4), theme, { size: 15, color: theme.muted })).join('') +
      revisions.map(([date, name, level]) => {
        const y = 62 + level * 52
        const fits = place(date) + 100 < width
        const x = place(date) + (fits ? 8 : -8)
        const anchor = fits ? 'start' : 'end'
        return line(place(date), y - 14, place(date), axis, theme.client, 2) + text(x, y, date, theme, { size: 15, mono: true, anchor }) + text(x, y + 20, name, theme, { size: 16, color: theme.muted, anchor })
      }).join('') +
      events.map(([date, name, level]) => {
        const y = 226 + level * 46
        return line(place(date), axis, place(date), y + 22, theme.server, 2) + text(place(date) + 8, y, name, theme, { size: 16 }) + text(place(date) + 8, y + 20, day(date), theme, { size: 15, color: theme.muted })
      }).join('')
  }
}

function wrap(value: string, columns: number) {
  const rows: string[] = []
  for (const paragraph of value.split('\n')) {
    let row = ''
    for (const word of paragraph.split(' ')) {
      if (row && row.length + word.length + 1 > columns) {
        rows.push(row)
        row = word
      } else row = row ? `${row} ${word}` : word
    }
    rows.push(row)
  }
  return rows
}

const transcript = async (name: string, command: string): Promise<Drawing> => {
  const rows = [...wrap(`$ ${command}`, 82).map(value => ({ value, typed: true })), ...wrap((await capture(name)).trim(), 82).map(value => ({ value, typed: false }))]
  return theme => ({
    height: rows.length * 24 + 34,
    body:
      block(0, 0, width, rows.length * 24 + 34, theme.block) +
      rows.map(({ value, typed }, index) => text(22, 34 + index * 24, value, theme, { size: 15.5, mono: true, color: typed ? theme.client : theme.ink })).join('')
  })
}

const drawings: Record<string, Drawing> = {
  cover,
  steps,
  connectors,
  roles,
  exchange,
  handshake,
  consent,
  timeline,
  question: await transcript('question.txt', 'npm run ask -- "When did OpenAI announce support for MCP, and in which product first?"'),
  approval: await transcript('approval.txt', 'npm run ask -- --write \'Use add_note to save a note titled "Reading list" with the body "Start with ReAct, then MCPTox."\'')
}

await mkdir(join(root, 'docs', 'images'), { recursive: true })
for (const [name, draw] of Object.entries(drawings)) {
  for (const [mode, theme] of Object.entries(themes)) {
    const { height, body } = draw(theme)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${width + 8} ${height + 8}" width="${width + 8}" height="${height + 8}">${body}</svg>`
    const image = new Resvg(svg, {
      fitTo: { mode: 'zoom', value: 2 },
      font: { loadSystemFonts: false, fontFiles: fonts.map(file => join(import.meta.dirname, 'fonts', file)) }
    })
    await writeFile(join(root, 'docs', 'images', `${name}-${mode}.png`), image.render().asPng())
  }
}

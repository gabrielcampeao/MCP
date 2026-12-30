import { cabinet, laptop, person, typewriter } from '../objects.ts'
import { colors } from '../palette.ts'
import { arrow, type Drawing, dot, inner, type Line, margin, stroke } from '../pen.ts'
import { measureText } from '../typography.ts'

const { ink, muted, app, server } = colors
const name = (value: string): Line => ({ value, size: 20, weight: 600 })
const note = (value: string): Line => ({ value, size: 16, color: muted })

export const cover: Drawing = {
  height: 424,
  draw: pen => {
    const title = 'Model Context Protocol'
    const size = (inner / measureText(title, { size: 100, weight: 800 })) * 100
    const floor = 368
    const caption = (x: number, value: string) =>
      pen.text(x, floor + 38, value, { size: 24, weight: 600, anchor: 'middle' })
    return [
      pen.text(margin - 4, 80, title, { size, weight: 800, raw: true }),
      pen.text(margin, 126, 'How an AI model gets to use your files and tools', {
        size: 25,
        color: muted
      }),
      typewriter(130, floor, 1.45),
      laptop(440, floor, 1.6),
      cabinet(770, floor, 1.5),
      arrow([238, 270], [330, 270], ink, 16),
      arrow([318, 316], [240, 316], app, 16),
      arrow([562, 270], [696, 270], app, 16),
      arrow([692, 316], [574, 316], server, 16),
      caption(130, 'Model'),
      caption(440, 'Harness'),
      caption(770, 'MCP server')
    ]
  }
}

export const steps: Drawing = {
  height: 480,
  draw: pen => {
    const floor = 416
    const step = (x: number, y: number, room: number, value: string, end = false) =>
      pen.label(x, y, room, [{ value, size: 18 }], end ? 'end' : 'start')
    const middle = (x: number, y: number, value: string) =>
      pen.text(x, y, value, { size: 18, anchor: 'middle' })
    return [
      typewriter(440, 132, 1.05),
      pen.label(530, 80, 200, [name('Model'), note('decides what it needs')]),
      person(76, floor, 1.05),
      laptop(440, floor, 1.15),
      cabinet(806, floor, 1.05),
      pen.label(76, floor + 28, 150, [name('You')], 'middle'),
      pen.label(
        440,
        floor + 28,
        300,
        [name('App'), note('Claude Code, an editor, a chat')],
        'middle'
      ),
      pen.label(856, floor + 28, 220, [name('MCP server'), note('searches the notes')], 'end'),
      arrow([406, 288], [406, 146], app, -14),
      arrow([474, 146], [474, 288], ink, -14),
      step(382, 212, 170, '2. question and list of tools', true),
      step(500, 212, 180, '3. "please run search_notes"'),
      arrow([140, 344], [336, 344], ink, 14),
      arrow([336, 388], [140, 388], app, 14),
      middle(238, 324, '1. question'),
      middle(238, 420, '6. answer'),
      arrow([544, 344], [746, 344], app, 14),
      arrow([746, 388], [544, 388], server, 14),
      middle(645, 324, '4. call'),
      middle(645, 420, '5. result')
    ]
  }
}

export const connectors: Drawing = {
  height: 390,
  draw: pen => {
    const apps = ['Chat app', 'Code editor', 'Terminal agent', 'Internal bot']
    const services = ['Files', 'Database', 'Tickets', 'Calendar', 'Search']
    const appY = (index: number) => 110 + index * 60
    const serviceY = (index: number) => 86 + index * 57
    const side = (left: number, title: string, total: string) => [
      pen.text(left, 32, title, { size: 25, weight: 600 }),
      apps.map((value, index) => [
        pen.text(left, appY(index) + 6, value, { size: 18 }),
        dot(left + 136, appY(index), 5.5, app)
      ]),
      services.map((value, index) => [
        dot(left + 302, serviceY(index), 5.5, server),
        pen.text(left + 316, serviceY(index) + 6, value, { size: 18 })
      ]),
      pen.text(left, 368, total, { size: 18, color: muted })
    ]
    const [right, plug] = [464, 464 + 219]
    const [clients, servers] = [apps.length, services.length]
    return [
      apps.flatMap((_, a) =>
        services.map((_, s) =>
          stroke(`M${margin + 136} ${appY(a)}L${margin + 302} ${serviceY(s)}`, { thick: 1.6 })
        )
      ),
      apps.map((_, index) =>
        stroke(`M${right + 136} ${appY(index)}H${plug}`, { color: app, thick: 3 })
      ),
      services.map((_, index) =>
        stroke(`M${plug} ${serviceY(index)}H${right + 302}`, { color: server, thick: 3 })
      ),
      stroke(`M${plug} 72V328`, { thick: 9 }),
      side(
        margin,
        'Without a standard',
        `${clients} x ${servers} = ${clients * servers} connectors to write`
      ),
      side(
        right,
        'With MCP',
        `${clients} clients + ${servers} servers = ${clients + servers} pieces`
      )
    ]
  }
}

export const roles: Drawing = {
  height: 500,
  draw: pen => {
    const link = (y: number, title: string, where: string) => [
      stroke(`M471 330L556 ${y}`, { color: app }),
      dot(556, y, 7, app),
      pen.text(556, y < 330 ? y - 18 : y + 30, 'client', {
        size: 16,
        color: app,
        anchor: 'middle'
      }),
      arrow([574, y - 7], [686, y - 7], app),
      arrow([686, y + 9], [574, y + 9], server),
      pen.text(634, y - 18, 'MCP', { size: 16, anchor: 'middle', color: muted }),
      cabinet(738, y + 46, 0.85),
      pen.label(784, y - 14, 88, [
        { value: title, size: 18, weight: 600 },
        { value: where, size: 15, color: muted }
      ])
    ]
    return [
      typewriter(400, 132, 1.05),
      pen.label(490, 80, 260, [name('Model'), note('reads and writes text only')]),
      arrow([388, 262], [388, 148], ink),
      arrow([412, 148], [412, 262], ink),
      pen.text(430, 206, "the model's own API", { size: 16, color: muted }),
      person(76, 390, 1.05),
      pen.label(76, 418, 150, [name('Person'), note('asks and approves')], 'middle'),
      arrow([142, 326], [296, 326], ink),
      arrow([296, 348], [142, 348], ink),
      laptop(400, 390, 1.2),
      pen.label(
        400,
        418,
        300,
        [
          name('Host'),
          note('chat app, editor, agent'),
          note('asks for permission'),
          note('runs one client for each server')
        ],
        'middle'
      ),
      link(260, 'Notes server', 'your computer'),
      link(412, 'Tickets server', 'the internet')
    ]
  }
}

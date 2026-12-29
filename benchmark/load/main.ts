import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { saveReport } from '../shared/report.ts'
import { copyFolder, type LoadFolder, prepareFolders, writeWorkFile } from './folders.ts'
import { condense, inspectorVersion, sendLoad } from './inspector.ts'
import { searchOnce } from './request.ts'
import { sendRudeRequests } from './rude-clients.ts'
import { ServerProcess } from './server-process.ts'

const currentServer = join(import.meta.dirname, '..', '..', 'src', 'server', 'main.ts')
const { values } = parseArgs({
  options: {
    server: { type: 'string', default: currentServer },
    output: { type: 'string', default: 'results.json' },
    only: { type: 'string', default: 'levels,stdio,mixed,sessions,overload,changes,rude,steady' }
  }
})
const program = values.server
const callsAtOnce = [1, 8, 32, 128, 256]

const searchFor = ({ queries }: LoadFolder) => [
  ...['--tool-name', 'search_notes'],
  ...['--load-args-file', queries]
]

async function measureLevels(folder: LoadFolder) {
  const startedAt = performance.now()
  const server = await ServerProcess.start(program, folder.path)
  await searchOnce(server.url)
  const firstAnswerInMs = Math.round(performance.now() - startedAt)
  const steps = ['--load-steps', callsAtOnce.join(), '--load-step-duration', '10']
  const { stages = [] } = await sendLoad([server.url], [...searchFor(folder), ...steps])
  await server.stop()
  const levels = stages.map(stage => ({ callsAtOnce: stage.level, ...condense(stage) }))
  return { folder: folder.name, notes: folder.notes, firstAnswerInMs, levels }
}

async function measureStdio(folder: LoadFolder) {
  const args = [program, '--notes', folder.path]
  const config = { mcpServers: { notes: { command: process.execPath, args } } }
  const file = await writeWorkFile('stdio.json', JSON.stringify(config))
  const steps = ['--load-steps', '1,8,32', '--load-step-duration', '10']
  const target = ['--config', file, '--server', 'notes']
  const { stages = [] } = await sendLoad(target, [...searchFor(folder), ...steps])
  return stages.map(stage => ({ callsAtOnce: stage.level, ...condense(stage) }))
}

async function measureMixedTraffic(folder: LoadFolder) {
  const note = 'specification/2026-07-28/basic/index.mdx'
  const scenario = {
    steps: [
      { method: 'tools/call', tool: 'search_notes', args: { query: 'token audience' }, weight: 6 },
      { method: 'tools/call', tool: 'read_note', args: { note }, weight: 2 },
      { method: 'resources/read', uri: `note:///${note}`, weight: 1 },
      { method: 'prompts/get', prompt: 'explain', args: { note }, weight: 1 }
    ]
  }
  const file = await writeWorkFile('mixed.json', JSON.stringify(scenario))
  const flags = ['--load-scenario', file, '--load-concurrency', '32', '--load-duration', '30']
  const summary = await withServer(folder.path, ({ url }) => sendLoad([url], flags))
  const steps = summary.steps?.map(step => ({ name: step.name, ...condense(step) }))
  return { ...condense(summary), steps }
}

async function measureNewSessions(folder: LoadFolder) {
  const flags = ['--load-churn', '--load-concurrency', '20', '--load-duration', '30']
  const { churn, ...summary } = await withServer(folder.path, ({ url }) =>
    sendLoad([url], [...searchFor(folder), ...flags])
  )
  return { ...condense(summary), opened: churn?.opened, refused: churn?.failed }
}

async function measureOverload(folder: LoadFolder, capacity: number) {
  const [half, tooMuch] = [Math.round(capacity * 0.5), Math.round(capacity * 1.5)]
  const flags = [
    ...['--load-step-by', 'rate', '--load-steps', `${half},${tooMuch},${half}`],
    ...['--load-step-duration', '15', '--load-concurrency', '256', '--load-open-loop']
  ]
  const { stages = [] } = await withServer(folder.path, ({ url }) =>
    sendLoad([url], [...searchFor(folder), ...flags])
  )
  return stages.map(stage => ({
    asked: stage.level,
    ...condense(stage),
    neverStarted: stage.droppedSlots
  }))
}

async function measureChangingFolder(folder: LoadFolder) {
  const copy = await copyFolder(folder, 'changing')
  let isOver = false
  let changes = 0
  const writer = async () => {
    while (!isOver) {
      const file = join(copy, `draft-${changes % 20}.md`)
      await writeFile(file, `# Draft ${changes}\n\nVersion ${changes} of this text.\n`)
      changes++
      await wait(50)
      if (changes % 3 === 0) await rm(file)
    }
  }
  const writing = writer()
  const flags = [...searchFor(folder), '--load-concurrency', '32', '--load-duration', '30']
  const summary = await withServer(copy, ({ url }) => sendLoad([url], flags)).finally(() => {
    isOver = true
    return writing
  })
  await rm(copy, { recursive: true })
  return { ...condense(summary), changes }
}

async function measureRudeClients(folder: LoadFolder) {
  return withServer(folder.path, async server => {
    const flags = [...searchFor(folder), '--load-concurrency', '32', '--load-duration', '30']
    let isOver = false
    const rude = sendRudeRequests(server.url, () => isOver)
    const summary = await sendLoad([server.url], flags).finally(() => {
      isOver = true
    })
    const rudeRequests = await rude
    await searchOnce(server.url)
    return { politeClients: condense(summary), rudeRequests, isRunning: server.isRunning }
  })
}

async function measureSteadyTraffic(folder: LoadFolder) {
  const server = await ServerProcess.start(program, folder.path, { watchesMemory: true })
  const flags = [
    ...['--load-rate', '200', '--load-open-loop', '--load-concurrency', '64'],
    ...['--load-duration', '900', '--load-interval', '60', '--load-warmup', '30']
  ]
  const summary = await sendLoad([server.url], [...searchFor(folder), ...flags])
  await server.stop()
  const minutes = summary.intervals?.map(condense)
  return { ...condense(summary), minutes, memory: server.memory }
}

async function withServer<Result>(notes: string, work: (server: ServerProcess) => Promise<Result>) {
  const server = await ServerProcess.start(program, notes)
  await searchOnce(server.url)
  try {
    return await work(server)
  } finally {
    await server.stop()
  }
}

const wanted = values.only.split(',')
const folders = await prepareFolders()
const documentation = folders.find(({ name }) => name === 'documentation')
if (!documentation) throw new Error('Run "npm run download" first')

const findings: Record<string, unknown> = { inspector: inspectorVersion }
let capacity = 0
if (wanted.includes('levels')) {
  const levels = []
  for (const folder of folders) {
    levels.push(await measureLevels(folder))
    console.error(`${folder.name}: measured`)
  }
  findings.levels = levels
  const ofDocumentation = levels.find(({ folder }) => folder === 'documentation')?.levels ?? []
  capacity = Math.max(...ofDocumentation.map(({ perSecond }) => perSecond))
}

const measurements = {
  stdio: measureStdio,
  mixed: measureMixedTraffic,
  sessions: measureNewSessions,
  overload: (folder: LoadFolder) => measureOverload(folder, capacity),
  changes: measureChangingFolder,
  rude: measureRudeClients,
  steady: measureSteadyTraffic
}
for (const [name, measure] of Object.entries(measurements)) {
  if (!wanted.includes(name)) continue
  if (name === 'overload' && !capacity) throw new Error('Measure the levels too, to know the limit')
  findings[name] = await measure(documentation)
  console.error(`${name}: measured`)
}
await saveReport(join(import.meta.dirname, values.output), findings)
console.log(JSON.stringify(findings, null, 2))

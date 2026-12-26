import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { Client, StreamableHTTPClientTransport, type ClientOptions } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { callTool, prepare } from '../src/agent.ts'
import { checkModel, complete, type Message } from '../src/model.ts'

delete process.env.EMBED_URL

const root = join(import.meta.dirname, '..')
const source = (name: string) => join(root, 'src', name)
const output = join(root, 'docs', 'captures')
const work = await mkdtemp(join(tmpdir(), 'capture-'))
const notes = join(work, 'notes')
const identity = { name: 'fieldnotes-host', version: '1.0.0' }
const when = 'When did OpenAI announce support for MCP, and in which product first?'
const call = { name: 'search_notes', arguments: { query: 'standard output', limit: 1 } }

async function save(name: string, value: unknown) {
  await writeFile(join(output, name), typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`)
}

async function readWire(log: string) {
  return (await readFile(log, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
}

async function ask(name: string, args: string[], answer = '') {
  const log = join(work, `${name}.jsonl`)
  const child = spawn(process.execPath, [source('host.ts'), '--notes', notes, '--log', log, ...args], { stdio: ['pipe', 'pipe', 'inherit'] })
  let text = ''
  child.stdout.on('data', chunk => { text += chunk })
  child.stdin.end(answer)
  const [code] = await once(child, 'close')
  if (code !== 0) throw new Error(`${name} ended with code ${code}`)
  await save(`${name}.txt`, text)
  await save(`${name}.json`, await readWire(log))
}

async function handshake(name: string, options: ClientOptions) {
  const log = join(work, `${name}.jsonl`)
  const client = new Client(identity, options)
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [source('tap.ts'), log, '--', process.execPath, source('main.ts'), '--notes', notes]
  }))
  await client.callTool(call)
  await client.close()
  await save(`${name}.json`, await readWire(log))
}

async function http() {
  const server = spawn(process.execPath, [source('main.ts'), '--notes', notes, '--http', '0'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const [line] = await once(createInterface(server.stderr), 'line')
  const url = new URL(String(line).match(/http:\S+/)?.[0] ?? '')
  const exchanges: object[] = []
  const client = new Client(identity, { versionNegotiation: { mode: { pin: '2026-07-28' } } })
  await client.connect(new StreamableHTTPClientTransport(url, {
    fetch: async (target, init) => {
      const response = await fetch(target, init)
      exchanges.push({
        request: { method: init?.method, headers: Object.fromEntries(new Headers(init?.headers)), body: JSON.parse(String(init?.body)) },
        response: { status: response.status, type: response.headers.get('content-type'), body: await response.clone().json() }
      })
      return response
    }
  }))
  await client.callTool(call)
  await client.close()
  server.kill()
  await save('http.json', exchanges)
}

async function countPrompt(messages: Message[], tools: object[] = []) {
  const { MODEL_URL, MODEL_NAME, MODEL_KEY } = process.env
  const response = await fetch(`${MODEL_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(MODEL_KEY && { authorization: `Bearer ${MODEL_KEY}` }) },
    body: JSON.stringify({ model: MODEL_NAME, messages, ...(tools.length && { tools }), max_tokens: 1 })
  }).catch(() => {
    throw new Error('Cannot reach the model')
  })
  if (!response.ok) throw new Error(`The model answered ${response.status}`)
  return ((await response.json()) as { usage: { prompt_tokens: number } }).usage.prompt_tokens
}

async function context() {
  const client = new Client(identity, { versionNegotiation: { mode: { pin: '2026-07-28' } } })
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [source('main.ts'), '--notes', notes] }))
  const { offered, messages } = await prepare(client, when)
  const [system, user] = messages as [Message, Message]
  const { message, usage } = await complete(messages, offered)
  const [wanted] = message.tool_calls ?? []
  if (!wanted) throw new Error('The model did not ask for a tool')
  const { content } = await callTool(client, wanted)
  await client.close()
  const withResult = (text: string) => countPrompt([...messages, message, { role: 'tool', tool_call_id: wanted.id, content: text }], offered)
  const blank = { ...user, content: '' }
  const harness = await countPrompt([{ ...system, content: String(system.content).split('\n', 1).join() }, blank])
  const instructions = await countPrompt([system, blank])
  const asked = await countPrompt(messages)
  const requested = await withResult('')
  const second = await withResult(content)
  const printed = Number((await readFile(join(output, 'question.txt'), 'utf8')).match(/([\d,]+) tokens read/)?.[1]?.replaceAll(',', ''))
  if (usage.prompt_tokens + second !== printed) throw new Error(`Counted ${usage.prompt_tokens + second} tokens, but the run printed ${printed}`)
  await save('context.json', {
    model: process.env.MODEL_NAME,
    calls: [usage.prompt_tokens, second],
    parts: {
      harness,
      instructions: instructions - harness,
      tools: usage.prompt_tokens - asked,
      question: asked - instructions,
      request: requested - usage.prompt_tokens,
      sections: second - requested
    }
  })
}

checkModel()
await mkdir(output, { recursive: true })
await cp(join(root, 'notes'), notes, { recursive: true })
try {
  await handshake('stdio-2026-07-28', { versionNegotiation: { mode: { pin: '2026-07-28' } } })
  await handshake('stdio-2025-11-25', { versionNegotiation: { mode: 'legacy' } })
  await http()
  await ask('question', [when])
  await context()
  await ask('unknown', ['How much does an MCP server cost per month?'])
  await ask('approval', ['--write', 'Use add_note to save a note titled "Reading list" with the body "Start with ReAct, then MCPTox."'], 'y\n')
} finally {
  await rm(work, { recursive: true, force: true })
}

import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { Client, StreamableHTTPClientTransport, type ClientOptions } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

const root = join(import.meta.dirname, '..')
const source = (name: string) => join(root, 'src', name)
const output = join(root, 'docs', 'captures')
const work = await mkdtemp(join(tmpdir(), 'capture-'))
const notes = join(work, 'notes')
const identity = { name: 'fieldnotes-host', version: '1.0.0' }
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

await mkdir(output, { recursive: true })
await cp(join(root, 'notes'), notes, { recursive: true })
try {
  await handshake('stdio-2026-07-28', { versionNegotiation: { mode: { pin: '2026-07-28' } } })
  await handshake('stdio-2025-11-25', { versionNegotiation: { mode: 'legacy' } })
  await http()
  await ask('question', ['When did OpenAI announce support for MCP, and in which product first?'])
  await ask('unknown', ['How much does an MCP server cost per month?'])
  await ask('approval', ['--write', 'Use add_note to save a note titled "Reading list" with the body "Start with ReAct, then MCPTox."'], 'y\n')
} finally {
  await rm(work, { recursive: true, force: true })
}

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

const source = join(import.meta.dirname, '..', 'src')
const tap = join(source, 'tap.ts')
let folder: string

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'tap-'))
  await writeFile(join(folder, 'note.md'), '# Olá\n\nTexto com acentuação.\n')
})
after(() => rm(folder, { recursive: true, force: true }))

test('passes every message through and records both directions in order', async () => {
  const log = join(folder, 'wire.jsonl')
  const client = new Client({ name: 'test', version: '1.0.0' }, { versionNegotiation: { mode: { pin: '2026-07-28' } } })
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [tap, log, '--', process.execPath, join(source, 'main.ts'), '--notes', folder]
  }))
  const result = await client.callTool({ name: 'read_note', arguments: { note: 'note.md' } })
  await client.close()
  assert.match(JSON.stringify(result.content), /acentuação/)

  const lines = (await readFile(log, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
  const call = lines.findIndex(line => line.from === 'client' && line.message.method === 'tools/call')
  const reply = lines.findIndex(line => line.from === 'server' && line.message.id === lines[call].message.id)
  assert.ok(call >= 0 && reply > call)
  assert.ok(lines[reply].ms >= lines[call].ms)
  assert.match(JSON.stringify(lines[reply].message), /acentuação/)
})

test('keeps a message whole when the text has a Unicode line separator', async () => {
  const log = join(folder, 'separator.jsonl')
  const echo = 'process.stdin.pipe(process.stdout)'
  const child = spawn(process.execPath, [tap, log, '--', process.execPath, '-e', echo], { stdio: ['pipe', 'pipe', 'pipe'] })
  const message = `${JSON.stringify({ text: 'a\u2028b\u2029c' })}\n`
  let output = ''
  child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk })
  child.stdin.end(message)
  await once(child, 'close')
  assert.equal(output, message)
  const lines = (await readFile(log, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
  assert.deepEqual(lines.map(line => line.message.text), ['a\u2028b\u2029c', 'a\u2028b\u2029c'])
})

test('ends with the exit code of the server', async () => {
  const child = spawn(process.execPath, [tap, join(folder, 'code.jsonl'), '--', process.execPath, '-e', 'process.exit(3)'], { stdio: ['pipe', 'pipe', 'pipe'] })
  assert.equal((await once(child, 'close'))[0], 3)
})

test('explains when the log cannot be written', async () => {
  const child = spawn(process.execPath, [tap, join(folder, 'missing', 'x.jsonl'), '--', process.execPath, '-e', 'process.stdin.resume()'], { stdio: ['pipe', 'ignore', 'pipe'] })
  let output = ''
  child.stderr.on('data', chunk => { output += chunk })
  assert.equal((await once(child, 'close'))[0], 1)
  assert.match(output, /^Cannot write the log: ENOENT/)
})

test('explains how to use it when the command is missing', async () => {
  const child = spawn(process.execPath, [tap, 'x.jsonl'], { stdio: ['ignore', 'ignore', 'pipe'] })
  let output = ''
  child.stderr.on('data', chunk => { output += chunk })
  assert.equal((await once(child, 'close'))[0], 1)
  assert.match(output, /Usage/)
})

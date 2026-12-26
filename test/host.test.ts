import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { setTimeout } from 'node:timers/promises'

const host = join(import.meta.dirname, '..', 'src', 'host.ts')
const { MODEL_URL, MODEL_NAME } = process.env
const skip = MODEL_URL && MODEL_NAME ? false : 'set MODEL_URL and MODEL_NAME to run it with a real model'
let folder: string

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'host-'))
  await writeFile(join(folder, 'greenhouse.md'), '# Greenhouse\n\n## Watering\n\nThe tomatoes get 340 ml of water at 06:15 every morning.\n')
})
after(() => rm(folder, { recursive: true, force: true }))

async function ask(args: string[], answer = '', env = {}) {
  const child = spawn(process.execPath, [host, ...args], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, EMBED_URL: '', ...env } })
  let output = ''
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { output += chunk })
  child.stdin.end(answer)
  const [code] = await once(child, 'close')
  return { code, output }
}

test('explains what is missing before it starts', async () => {
  const noModel = await ask(['--notes', folder, 'Hello?'], '', { MODEL_URL: '', MODEL_NAME: '' })
  assert.equal(noModel.code, 1)
  assert.match(noModel.output, /MODEL_URL/)
  const noScheme = await ask(['--notes', folder, 'Hello?'], '', { MODEL_URL: 'localhost:9/v1', MODEL_NAME: 'x' })
  assert.match(noScheme.output, /MODEL_URL/)
  const noQuestion = await ask(['--notes', folder], '', { MODEL_URL: 'http://127.0.0.1:9/v1', MODEL_NAME: 'x' })
  assert.equal(noQuestion.code, 1)
  assert.match(noQuestion.output, /question/)
})

test('says when the model cannot be reached', async () => {
  const { code, output } = await ask(['--notes', folder, 'Hello?'], '', { MODEL_URL: 'http://127.0.0.1:9/v1', MODEL_NAME: 'x' })
  assert.equal(code, 1)
  assert.match(output, /Cannot reach the model at 127\.0\.0\.1:9/)
})

test('a real model searches the notes and answers with the fact', { skip }, async () => {
  const log = join(folder, 'wire.jsonl')
  const { code, output } = await ask(['--notes', folder, '--log', log, 'How much water do the tomatoes get, and when?'])
  assert.equal(code, 0, output)
  assert.match(output, /search_notes/)
  assert.match(output, /340/)
  assert.match(output, /0?6:15/)
  assert.match(output, /\n\d model calls, \d tool calls?, [\d,]+ tokens read, [\d,]+ written\n$/)
  assert.match(await readFile(log, 'utf8'), /"tools\/call"/)
})

test('a real model cannot save a note when the person says no', { skip }, async () => {
  const { output } = await ask(['--notes', folder, '--write', 'Use add_note to save a note titled "Basil" with the body "Basil needs shade."'], 'n\n')
  assert.match(output, /Save this as basil\.md\?/)
  assert.ok(!(await readdir(folder)).includes('basil.md'))
})

test('a real model saves a note when the person says yes', { skip }, async () => {
  const { output } = await ask(['--notes', folder, '--write', 'Use add_note to save a note titled "Basil" with the body "Basil needs shade."'], 'y\n')
  assert.match(output, /Save this as basil\.md\?/)
  assert.match(await readFile(join(folder, 'basil.md'), 'utf8'), /Basil needs shade/)
})

test('explains a broken answer and never shows the key', async () => {
  const secret = 'not-a-real-key'
  const cases: [number, unknown, RegExp][] = [
    [200, { choices: [{ finish_reason: 'length', message: { content: 'half an ans' } }] }, /cut off after 1024 tokens/],
    [200, { choices: [{ finish_reason: 'stop', message: { content: null } }] }, /empty answer/],
    [200, { error: 'busy' }, /empty answer/],
    [401, { error: `bad key ${secret}` }, /answered 401/],
    [307, {}, /answered 307/],
    [200, secret, /did not answer with JSON/]
  ]
  for (const [status, body, expected] of cases) {
    const broken = createServer((_, response) => response.writeHead(status, { 'content-type': 'application/json', location: 'http://127.0.0.1:9' }).end(typeof body === 'string' ? body : JSON.stringify(body)))
    await once(broken.listen(0, '127.0.0.1'), 'listening')
    const address = `http://127.0.0.1:${(broken.address() as AddressInfo).port}/v1`
    const { code, output } = await ask(['--notes', folder, 'Hello?'], '', { MODEL_URL: address, MODEL_NAME: 'x', MODEL_KEY: secret })
    broken.close()
    assert.equal(code, 1, output)
    assert.match(output, expected)
    assert.ok(!output.includes(secret))
  }
})

test('does not invent a token count when the model sends none', async () => {
  const silent = createServer((request, response) => response.writeHead(request.url === '/v1/chat/completions' ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: 'Hi' } }] })))
  await once(silent.listen(0, '127.0.0.1'), 'listening')
  const { code, output } = await ask(['--notes', folder, 'Hello?'], '', { MODEL_URL: `http://127.0.0.1:${(silent.address() as AddressInfo).port}/v1/`, MODEL_NAME: 'x' })
  silent.close()
  assert.equal(code, 0, output)
  assert.match(output, /Warning: no note was read/)
  assert.match(output, /2 model calls, 0 tool calls, tokens not reported\n$/)
})

test('does not show a password written in the address', async () => {
  const { code, output } = await ask(['--notes', folder, 'Hello?'], '', { MODEL_URL: 'http://ana:hidden@127.0.0.1:9/v1', MODEL_NAME: 'x' })
  assert.equal(code, 1)
  assert.doesNotMatch(output, /hidden/)
})

test('hands the embedding settings and the cache folder to the server', async () => {
  const keys: (string | undefined)[] = []
  const cache = join(folder, 'mcp-fieldnotes')
  const embedding = createServer(async (request, response) => {
    keys.push(request.headers.authorization)
    const { input } = JSON.parse(Buffer.concat(await request.toArray()).toString())
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data: input.map((_: string, index: number) => ({ index, embedding: [1, 0] })) }))
  })
  const model = createServer(async (_, response) => {
    for (let turn = 0; turn < 50 && !existsSync(cache); turn++) await setTimeout(100)
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: 'Hi' } }] }))
  })
  const [embedUrl, modelUrl] = await Promise.all(
    [embedding, model].map(async server => {
      await once(server.listen(0, '127.0.0.1'), 'listening')
      return `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`
    })
  )
  const { code, output } = await ask(['--notes', folder, 'Hello?'], '', { MODEL_URL: modelUrl, MODEL_NAME: 'x', EMBED_URL: embedUrl, EMBED_MODEL: 'y', EMBED_KEY: 'not-a-real-key', XDG_CACHE_HOME: folder })
  for (const server of [embedding, model]) server.close()
  assert.equal(code, 0, output)
  assert.deepEqual([...new Set(keys)], ['Bearer not-a-real-key'])
  assert.ok(existsSync(cache))
  assert.ok(!output.includes('not-a-real-key'))
})

import assert from 'node:assert/strict'
import { once } from 'node:events'
import { appendFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { openMeaning } from '../src/meaning.ts'
import { openNotebook } from '../src/notebook.ts'

type Reply = { status?: number; location?: string; body: unknown }

const { EMBED_URL = '', EMBED_MODEL = '', EMBED_KEY, EMBED_PREFIX } = process.env
const skip = EMBED_URL && EMBED_MODEL ? false : 'set EMBED_URL and EMBED_MODEL to run it with a real model'

let server: Server
let url: string
let cache: string
let asked: string[][]
let reply: (input: string[]) => Reply | Promise<Reply>

const letters = (text: string) => [...'abcdefghijklmnopqrstuvwxyz'].map(letter => text.toLowerCase().split(letter).length - 1)
const honest = (input: string[]) => ({ body: { data: input.map((text, index) => ({ index, embedding: letters(text) })).reverse() } })

before(async () => {
  server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const { input } = JSON.parse(body) as { input: string[] }
    asked.push(input)
    const { status = 200, location = '', body: answer } = request.url === '/v1/embeddings' ? await reply(input) : { status: 404, body: {} }
    response.writeHead(status, { 'content-type': 'application/json', location }).end(typeof answer === 'string' ? answer : JSON.stringify(answer))
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`
})

beforeEach(async () => {
  cache = await mkdtemp(join(tmpdir(), 'meaning-'))
  asked = []
  reply = honest
})

after(() => server.close())

const open = (extra = {}) => openMeaning({ url, model: 'letters', cache, ...extra })

test('compares the question with each text, whatever order the server answers in', async () => {
  const [near = 0, far = 0] = await open().similar('banana', ['nab a nab', 'xyz'])
  assert.ok(near > 0.9)
  assert.equal(far, 0)
})

test('accepts an address that ends with a slash', async () => {
  assert.equal((await open({ url: `${url}/` }).similar('banana', ['one'])).length, 1)
})

test('puts the prefix before the question and not before the texts', async () => {
  await open({ prefix: 'Query: ' }).similar('banana', ['one'])
  assert.deepEqual(asked, [['Query: banana'], ['one']])
})

test('asks for each text once, also after a restart', async () => {
  await open().similar('first', ['one', 'two'])
  asked = []
  await open().similar('second', ['one', 'two', 'three'])
  assert.deepEqual(asked, [['second'], ['three']])
})

test('keeps no text in the cache and survives a damaged line', async () => {
  await open().similar('question', ['a private sentence'])
  const [name = ''] = await readdir(cache)
  assert.doesNotMatch(await readFile(join(cache, name), 'utf8'), /private|sentence|question/)
  await appendFile(join(cache, name), 'broken line\nabc')
  asked = []
  const [score = 0] = await open().similar('private', ['a private sentence'])
  assert.ok(score > 0)
  assert.deepEqual(asked, [['private']])
  await open().similar('private', ['another'])
  asked = []
  await open().similar('private', ['another'])
  assert.deepEqual(asked, [['private']])
})

test('reads a long text in parts and keeps the best one', async () => {
  const long = `${Array.from({ length: 1_500 }, (_, index) => index).join(' ')} banana`
  const [score = 0] = await open().similar('banana', [long])
  assert.ok(asked[1]?.every(part => part.length <= 2_000))
  assert.equal(asked[1]?.join(''), long)
  assert.ok(score > 0.99)
})

test('never cuts an emoji in half', async () => {
  await open().similar('banana', [`a${'😀'.repeat(3_000)}`])
  assert.equal(asked[1]?.length, 2)
  assert.ok(asked[1]?.every(part => part.isWellFormed()))
})

test('keeps working when the cache cannot be written', async context => {
  const log = context.mock.method(console, 'error', () => {})
  const file = join(cache, 'file')
  await writeFile(file, '')
  const meaning = open({ cache: file })
  await meaning.learn(['one'])
  await meaning.learn(['two'])
  asked = []
  assert.equal((await meaning.similar('one', ['one', 'two'])).length, 2)
  assert.deepEqual(asked, [['one']])
  assert.equal(log.mock.callCount(), 1)
})

test('keeps working when the cache cannot be read', async context => {
  const log = context.mock.method(console, 'error', () => {})
  await open().learn(['one'])
  const [name = ''] = await readdir(cache)
  await rm(join(cache, name))
  await mkdir(join(cache, name))
  assert.equal((await open().similar('one', ['one'])).length, 1)
  assert.equal(log.mock.callCount(), 1)
})

test('a search during the first reading waits for it and asks for no text twice', async () => {
  const meaning = open()
  const reading = meaning.learn(['one', 'two'])
  await meaning.similar('one', ['one', 'two', 'three'])
  await reading
  assert.deepEqual(asked.flat().sort(), ['one', 'one', 'three', 'two'])
})

test('says what went wrong without showing the key', async () => {
  reply = () => ({ status: 401, body: { error: 'bad key secret-key' } })
  await assert.rejects(open({ key: 'secret-key' }).similar('a', ['b']), error => /401/.test(String(error)) && !/secret-key/.test(String(error)))
  reply = () => ({ body: { data: [] } })
  await assert.rejects(open().similar('a', ['b']), /1 text.* 0 back/)
  reply = () => ({ body: { data: [{ index: 0, embedding: ['x'] }] } })
  await assert.rejects(open().similar('a', ['b']), /not a list of numbers/)
  await assert.rejects(open({ url: 'http://127.0.0.1:9/v1' }).similar('a', ['b']), /Cannot reach/)
  reply = () => ({ body: 'private' })
  await assert.rejects(open().similar('a', ['b']), error => /JSON/.test(String(error)) && !/priv/.test(String(error)))
})

test('does not follow the model to another address', async context => {
  let reached = false
  const other = createServer((_, response) => {
    reached = true
    response.end('{}')
  })
  context.after(() => other.close())
  await once(other.listen(0, '127.0.0.1'), 'listening')
  reply = () => ({ status: 307, location: `http://127.0.0.1:${(other.address() as AddressInfo).port}`, body: {} })
  await assert.rejects(open().similar('a', ['b']), /answered 307/)
  assert.equal(reached, false)
})

test('refuses an address or a name that is missing', () => {
  assert.throws(() => open({ url: 'nowhere' }), /EMBED_URL/)
  assert.throws(() => open({ url: 'localhost:8089/v1' }), /EMBED_URL/)
  assert.throws(() => open({ model: '' }), /EMBED_MODEL/)
})

test('the notebook finds a section that shares no word with the question', async () => {
  const notes = await mkdtemp(join(tmpdir(), 'notes-'))
  await writeFile(join(notes, 'a.md'), '# Fruit\n\nbanana nab\n')
  await writeFile(join(notes, 'b.md'), '# Quick\n\nfox jumps\n')
  const plainSearch = await (await openNotebook(notes)).search('ananab')
  const { hits, notice } = await (await openNotebook(notes, { meaning: open() })).search('ananab')
  await rm(notes, { recursive: true })
  assert.deepEqual(plainSearch.hits, [])
  assert.equal(hits[0]?.note, 'a.md')
  assert.equal(notice, undefined)
})

test('the notebook falls back to words and says so when the model fails or is slow', async () => {
  const notes = await mkdtemp(join(tmpdir(), 'notes-'))
  await writeFile(join(notes, 'a.md'), '# Fruit\n\nbanana\n')
  reply = () => ({ status: 500, body: {} })
  const failed = await (await openNotebook(notes, { meaning: open() })).search('banana')
  reply = async input => (await new Promise(resolve => setTimeout(resolve, 300)), honest(input))
  const slow = await (await openNotebook(notes, { meaning: open(), patience: 50 })).search('banana')
  await rm(notes, { recursive: true })
  assert.equal(failed.hits[0]?.note, 'a.md')
  assert.match(failed.notice ?? '', /words only.*500/)
  assert.equal(slow.hits[0]?.note, 'a.md')
  assert.match(slow.notice ?? '', /words only.*still reading/)
})

test('a real model finds an English note from a question in Portuguese', { skip }, async () => {
  const notes = join(import.meta.dirname, '..', 'notes')
  const question = 'Qual empresa criou o protocolo?'
  const meaning = openMeaning({ url: EMBED_URL, model: EMBED_MODEL, key: EMBED_KEY, prefix: EMBED_PREFIX, cache })
  const plainSearch = await (await openNotebook(notes)).search(question)
  const { hits, notice } = await (await openNotebook(notes, { meaning, patience: 120_000 })).search(question)
  assert.deepEqual(plainSearch.hits, [])
  assert.equal(notice, undefined)
  assert.ok(hits.some(({ heading }) => heading === 'November 2024: the announcement'))
})

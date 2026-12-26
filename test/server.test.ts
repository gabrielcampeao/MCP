import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import { after, before, describe, test } from 'node:test'
import { Client, StreamableHTTPClientTransport, type ClientOptions } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

type Answer = { action: 'accept' | 'decline' | 'cancel'; content?: Record<string, boolean> }

const main = join(import.meta.dirname, '..', 'src', 'main.ts')
const identity = { name: 'test', version: '1.0.0' }
const current: ClientOptions = { versionNegotiation: { mode: { pin: '2026-07-28' } } }
const former: ClientOptions = { versionNegotiation: { mode: 'legacy' } }

let folder: string
let outside: string

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'server-'))
  outside = `${folder}-secret.md`
  await writeFile(outside, 'zanzibar')
  await writeFile(join(folder, 'transports.md'), '# Transports\n\n## stdio\n\nThe host starts a child process.\n')
  await writeFile(join(folder, 'history.md'), '# History\n\nAnnounced in November 2024.\n')
})

after(() => Promise.all([rm(folder, { recursive: true, force: true }), rm(outside, { force: true })]))

async function open(options: ClientOptions, flags: string[] = [], env: Record<string, string> = {}) {
  const client = new Client(identity, options)
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [main, '--notes', folder, ...flags], stderr: 'ignore', env }))
  return client
}

const text = (result: { content?: unknown }) => (result.content as { text: string }[]).map(part => part.text).join('\n')

for (const [name, options] of [['2026-07-28', current], ['the older handshake', former]] as const) {
  describe(`stdio with ${name}`, () => {
    let client: Client
    before(async () => { client = await open(options) })
    after(() => client.close())

    test('offers two read only tools and hides the one that writes', async () => {
      const { tools } = await client.listTools()
      assert.deepEqual(tools.map(tool => tool.name), ['search_notes', 'read_note'])
      assert.ok(tools.every(tool => tool.annotations?.readOnlyHint))
      assert.match(client.getInstructions() ?? '', /search_notes/)
    })

    test('searches and returns structured results with a link to the note', async () => {
      const result = await client.callTool({ name: 'search_notes', arguments: { query: 'child process' } })
      const { results } = result.structuredContent as { results: { uri: string; heading: string; line: number }[] }
      assert.equal(results[0]?.uri, 'note:///transports.md')
      assert.equal(results[0]?.heading, 'stdio')
      assert.equal(results[0]?.line, 3)
      assert.match(text(result), /child process/)
    })

    test('says so when nothing matches', async () => {
      const result = await client.callTool({ name: 'search_notes', arguments: { query: 'bicycle' } })
      assert.deepEqual(result.structuredContent, { results: [] })
      assert.match(text(result), /No note mentions/)
    })

    test('reports a missing note as a tool error the model can read', async () => {
      const result = await client.callTool({ name: 'read_note', arguments: { note: '../package.json' } })
      assert.equal(result.isError, true)
      assert.match(text(result), /No note named/)
    })

    test('rejects arguments that break the schema', async () => {
      const result = await client.callTool({ name: 'search_notes', arguments: { query: 'a', limit: 11 } })
      assert.equal(result.isError, true)
    })

    test('lists and reads notes as resources', async () => {
      const { resources } = await client.listResources()
      assert.deepEqual(resources.map(resource => resource.uri), ['note:///history.md', 'note:///transports.md'])
      const { contents } = await client.readResource({ uri: 'note:///history.md' })
      assert.match((contents[0] as { text: string }).text, /November 2024/)
      for (const uri of [`note:///..%2F${basename(outside)}`, 'note:///missing.md']) {
        await assert.rejects(client.readResource({ uri }), { code: -32602 })
      }
    })

    test('reads a note whose name has spaces and accents', async () => {
      await writeFile(join(folder, 'visão geral.md'), '# Visão\n\nTudo.\n')
      const { resources } = await client.listResources()
      const uri = resources.find(resource => resource.name === 'visão geral.md')?.uri ?? ''
      assert.equal(uri, 'note:///vis%C3%A3o%20geral.md')
      const { contents } = await client.readResource({ uri })
      await rm(join(folder, 'visão geral.md'))
      assert.match((contents[0] as { text: string }).text, /Tudo/)
    })

    test('hands over a very long note in parts, with nothing lost', async () => {
      const note = `# Long\n\n${'word '.repeat(9000)}end`
      await writeFile(join(folder, 'long.md'), note)
      let whole = ''
      let calls = 0
      for (let offset: number | undefined = 0; offset !== undefined && calls < 9; calls++) {
        const part = text(await client.callTool({ name: 'read_note', arguments: { note: 'long.md', offset } }))
        assert.ok(part.length < 20_200)
        const next: RegExpMatchArray | null = part.match(/^\[Characters \d+ to (\d+) of 45011\. Call read_note again with offset \1 for the rest\.\]\n\n/)
        whole += part.slice(next?.[0].length)
        offset = next ? Number(next[1]) : undefined
      }
      await rm(join(folder, 'long.md'))
      assert.equal(calls, 3)
      assert.equal(whole, note)
    })

    test('never hands over half an emoji', async () => {
      await writeFile(join(folder, 'long.md'), `a${'😀'.repeat(12_000)}`)
      const part = text(await client.callTool({ name: 'read_note', arguments: { note: 'long.md' } }))
      await rm(join(folder, 'long.md'))
      assert.match(part, /offset 20000/)
      assert.ok(part.isWellFormed())
    })

    test('fills the prompt and completes its argument', async () => {
      const { messages } = await client.getPrompt({ name: 'explain', arguments: { note: 'history.md' } })
      assert.deepEqual(messages.map(message => message.content.type), ['text', 'resource'])
      assert.doesNotMatch(JSON.stringify(messages[0]), /November 2024/)
      assert.match(JSON.stringify(messages[1]), /November 2024/)
      const { completion } = await client.complete({ ref: { type: 'ref/prompt', name: 'explain' }, argument: { name: 'note', value: 'tra' } })
      assert.deepEqual(completion.values, ['transports.md'])
    })
  })

  describe(`writing over stdio with ${name}`, () => {
    async function add(answer: Answer | undefined, title: string) {
      const client = await open({ ...options, ...(answer && { capabilities: { elicitation: { form: {} } } }) }, ['--write'])
      const questions: string[] = []
      if (answer) {
        client.setRequestHandler('elicitation/create', async ({ params }) => {
          questions.push(params.message)
          return answer
        })
      }
      try {
        return { questions, result: await client.callTool({ name: 'add_note', arguments: { title, body: 'New text.' } }) }
      } finally {
        await client.close()
      }
    }

    test('saves only after the person agrees', async () => {
      const { questions, result } = await add({ action: 'accept', content: { save: true } }, 'Agreed')
      assert.equal(questions.length, 1)
      assert.match(questions[0] ?? '', /agreed\.md[\s\S]*New text\./)
      assert.match(text(result), /Saved agreed\.md/)
      assert.equal(await readFile(join(folder, 'agreed.md'), 'utf8'), '# Agreed\n\nNew text.\n')
      const again = await add({ action: 'accept', content: { save: true } }, 'Agreed')
      assert.equal(again.result.isError, true)
      assert.deepEqual(again.questions, [])
      await rm(join(folder, 'agreed.md'))
    })

    test('shows the person the whole title', async () => {
      const title = `${'x'.repeat(80)} and one more sentence`
      const { questions } = await add({ action: 'decline' }, title)
      assert.ok(questions[0]?.includes(`# ${title}\n\nNew text.`))
    })

    test('writes nothing when the person refuses, closes the question or leaves the box empty', async () => {
      for (const answer of [{ action: 'decline' }, { action: 'cancel' }, { action: 'accept', content: { save: false } }] as Answer[]) {
        const { result } = await add(answer, 'Refused')
        assert.match(text(result), /not saved/i)
      }
      assert.ok(!(await readdir(folder)).includes('refused.md'))
    })

    test('writes nothing when the client cannot ask the person', async () => {
      await add(undefined, 'Silent').then(({ result }) => assert.equal(result.isError, true), error => assert.match(String(error), /elicitation/i))
      assert.ok(!(await readdir(folder)).includes('silent.md'))
    })
  })
}

test('asks for a full question when it searches by meaning, and says when it could only use words', async () => {
  const [plain, close] = [await open(current), await open(current, [], { EMBED_URL: 'http://127.0.0.1:9/v1', EMBED_MODEL: 'x' })]
  const describe = async (client: Client) => JSON.stringify((await client.listTools()).tools.find(tool => tool.name === 'search_notes'))
  const [byWords, byMeaning] = [await describe(plain), await describe(close)]
  const result = await close.callTool({ name: 'search_notes', arguments: { query: 'child process' } })
  await Promise.all([plain.close(), close.close()])
  assert.match(byWords, /Words to look for/)
  assert.match(byMeaning, /full question/)
  assert.match(text(result), /^\[These results match words only[\s\S]*child process/)
})

test('tells a subscribed client that the list of notes changed', async () => {
  let changed = () => {}
  const notified = new Promise<void>(resolve => { changed = resolve })
  const client = await open(
    { ...current, capabilities: { elicitation: { form: {} } }, listChanged: { resources: { onChanged: () => changed() } } },
    ['--write']
  )
  client.setRequestHandler('elicitation/create', async () => ({ action: 'accept', content: { save: true } }))
  await client.callTool({ name: 'add_note', arguments: { title: 'Fresh', body: 'x' } })
  await notified
  await client.close()
  await rm(join(folder, 'fresh.md'))
})

describe('HTTP', () => {
  let child: ChildProcess
  let url: URL

  before(async () => {
    child = spawn(process.execPath, [main, '--notes', folder, '--http', '0'], { stdio: ['ignore', 'ignore', 'pipe'] })
    assert.ok(child.stderr)
    const [line] = await once(createInterface(child.stderr), 'line')
    url = new URL(String(line).match(/http:\S+/)?.[0] ?? '')
  })

  after(async () => {
    child.kill()
    await once(child, 'exit')
  })

  for (const [name, options] of [['2026-07-28', current], ['the older handshake', former]] as const) {
    test(`answers a client that speaks ${name}`, async () => {
      const client = new Client(identity, options)
      await client.connect(new StreamableHTTPClientTransport(url))
      const result = await client.callTool({ name: 'search_notes', arguments: { query: 'announced' } })
      assert.match(text(result), /November 2024/)
      await client.close()
    })
  }

  test('listens on this computer only', () => assert.equal(url.hostname, '127.0.0.1'))

  test('refuses a page from another site', async () => {
    const status = (headers: Record<string, string>) =>
      new Promise<number | undefined>((resolve, reject) => {
        request(url, { method: 'POST', headers }, response => resolve(response.resume().statusCode)).on('error', reject).end('{}')
      })
    assert.equal(await status({ origin: 'https://example.com' }), 403)
    assert.equal(await status({ host: 'example.com' }), 403)
  })

  test('survives a malformed path', async () => {
    const status = await new Promise<number | undefined>((resolve, reject) => {
      request({ host: url.hostname, port: url.port, path: '//', method: 'POST' }, response => resolve(response.resume().statusCode)).on('error', reject).end()
    })
    assert.equal(status, 404)
  })

  test('answers 404 outside /mcp', async () => {
    assert.equal((await fetch(new URL('/other', url), { method: 'POST' })).status, 404)
  })
})

test('stops with a clear message when the options are wrong', async () => {
  const cases: [string[], RegExp][] = [
    [[], /--notes/],
    [['--notes', join(folder, 'missing')], /Not a folder/],
    [['--notes', folder, '--http', 'abc'], /port/],
    [['--notes', folder, '--http', '0', '--write'], /--write/],
    [['--notes', folder, '--color'], /--color/]
  ]
  await Promise.all(cases.map(async ([flags, message]) => {
    const child = spawn(process.execPath, [main, ...flags], { stdio: ['ignore', 'ignore', 'pipe'] })
    let output = ''
    child.stderr.on('data', chunk => { output += chunk })
    const [code] = await once(child, 'close')
    assert.equal(code, 1, output)
    assert.match(output, message)
    assert.doesNotMatch(output, /\n\s+at /)
  }))
})

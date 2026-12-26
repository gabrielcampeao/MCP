import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { openNotebook, type Notebook } from '../src/notebook.ts'

let folder: string
let root: string
let notebook: Notebook

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'notebook-'))
  root = join(folder, 'notes')
  await mkdir(join(root, 'deep'), { recursive: true })
  await mkdir(join(root, 'node_modules'))
  await mkdir(join(folder, 'outside'))
  await writeFile(join(folder, 'outside', 'secret.md'), '# Secret\n\nzanzibar\n')
  await writeFile(join(root, 'node_modules', 'package.md'), '# Package\n\nzanzibar\n')
  await writeFile(join(root, 'data.txt'), 'zanzibar')
  await writeFile(
    join(root, 'transports.md'),
    '# Transports\n\nHow messages travel.\n\n## stdio\n\nThe host starts a child process.\n\n```sh\n# this is a shell comment\nnode server.js\n```\n\n### Shutdown\n\nClose the pipe.\n\n## Streamable HTTP\n\nOne POST per message.\n'
  )
  await writeFile(join(root, 'deep', 'windows.md'), '\uFEFF# Olá\r\n\r\nA conexão caiu à noite.\r\n\r\n## Causa\r\n\r\nPorta ocupada.\r\n')
  await writeFile(join(root, 'plain.md'), 'No heading here, only a sentence about bicycles.\n')
  await symlink(join(folder, 'outside'), join(root, 'link'), 'junction')
  notebook = await openNotebook(root)
})

after(() => rm(folder, { recursive: true, force: true }))

test('lists only Markdown files inside the folder, in a stable order', async () => {
  assert.deepEqual(await notebook.list(), [
    { name: 'deep/windows.md', title: 'Olá' },
    { name: 'plain.md', title: 'plain.md' },
    { name: 'transports.md', title: 'Transports' }
  ])
})

test('reads a whole note and one section with its subsections', async () => {
  assert.match(await notebook.read('transports.md'), /^# Transports[\s\S]+One POST per message\.$/)
  const section = await notebook.read('transports.md', 'STDIO')
  assert.match(section, /^## stdio/)
  assert.match(section, /Close the pipe\.$/)
  assert.doesNotMatch(section, /One POST/)
})

test('returns every section that shares the same heading', async () => {
  await writeFile(join(root, 'twins.md'), '# A\n\n## Cause\n\nfirst\n\n# B\n\n## Cause\n\nsecond\n')
  const both = await notebook.read('twins.md', 'Cause')
  await rm(join(root, 'twins.md'))
  assert.match(both, /first[\s\S]+second/)
})

test('reads documentation pages written in MDX', async () => {
  await writeFile(join(root, 'page.mdx'), '---\ntitle: Page\n---\n\n## Usage\n\nxylophone\n')
  const { hits } = await notebook.search('xylophone')
  const names = (await notebook.list()).map(note => note.name)
  await rm(join(root, 'page.mdx'))
  assert.equal(hits[0]?.note, 'page.mdx')
  assert.ok(names.includes('page.mdx'))
})

test('refuses names that are not in the list', async () => {
  for (const name of ['../outside/secret.md', 'link/secret.md', 'data.txt', 'node_modules/package.md', join(folder, 'outside', 'secret.md'), '']) {
    await assert.rejects(notebook.read(name), /No note named/, name)
  }
  await assert.rejects(notebook.read('transports.md', 'Pigeons'), /No heading/)
})

test('search finds the right section and says where it is', async () => {
  const { hits: [best] } = await notebook.search('how does the host start a child process')
  assert.equal(best?.note, 'transports.md')
  assert.equal(best?.heading, 'stdio')
  assert.equal(best?.line, 5)
  assert.match(best?.text ?? '', /child process/)
})

test('a # inside a code block is not a heading', async () => {
  const { hits } = await notebook.search('shell comment')
  assert.equal(hits[0]?.heading, 'stdio')
})

test('keeps a # that belongs to the heading and drops the closing ones', async () => {
  await writeFile(join(root, 'sharp.md'), '# Languages ##\n\n## C#\n\nsharp text\n')
  const titles = await notebook.list()
  const section = await notebook.read('sharp.md', 'C#')
  await rm(join(root, 'sharp.md'))
  assert.equal(titles.find(note => note.name === 'sharp.md')?.title, 'Languages')
  assert.match(section, /sharp text/)
})

test('three backticks used inside a sentence do not open a code block', async () => {
  await writeFile(join(root, 'inline.md'), '# Inline\n\n```code``` starts this line\n\n## After\n\nstill a section\n')
  const section = await notebook.read('inline.md', 'After')
  await rm(join(root, 'inline.md'))
  assert.match(section, /still a section/)
})

test('search keeps marks that change the letter in other scripts', async () => {
  await writeFile(join(root, 'kana.md'), '# Kana\n\nか\n')
  const [plain, voiced] = [(await notebook.search('か')).hits, (await notebook.search('が')).hits]
  await rm(join(root, 'kana.md'))
  assert.equal(plain.length, 1)
  assert.deepEqual(voiced, [])
})

test('search ignores accents and Windows line endings', async () => {
  const { hits: [best] } = await notebook.search('CONEXAO')
  assert.equal(best?.note, 'deep/windows.md')
  assert.equal(best?.heading, 'Olá')
  assert.doesNotMatch(best?.text ?? '', /\r|\uFEFF/)
})

test('search returns nothing when no word matches', async () => {
  assert.deepEqual((await notebook.search('zanzibar')).hits, [])
  assert.deepEqual((await notebook.search('?!')).hits, [])
})

test('search skips a heading with nothing under it', async () => {
  const { hits } = await notebook.search('Olá causa stdio transports')
  assert.ok(hits.length > 0)
  await writeFile(join(root, 'bare.md'), '# Walrus\n\n## Habitat\n\nThe walrus lives on ice.\n')
  const { hits: found } = await notebook.search('walrus')
  await rm(join(root, 'bare.md'))
  assert.deepEqual(found.map(hit => hit.heading), ['Habitat'])
})

test('a heading nested under the same heading is returned once', async () => {
  await writeFile(join(root, 'setup.md'), '# Setup\n\nouter\n\n## Setup\n\ninner\n')
  const section = await notebook.read('setup.md', 'Setup')
  await rm(join(root, 'setup.md'))
  assert.equal(section.split('inner').length, 2)
})

test('a section is found by the title of its note and shows it', async () => {
  await writeFile(join(root, 'zoo.md'), '---\nsidebar: Zoo\ntitle: "Walrus care"\n---\n\n## Meals\n\nFish, twice a day.\n')
  const [{ hits: [best] }, titles] = [await notebook.search('walrus fish'), await notebook.list()]
  await rm(join(root, 'zoo.md'))
  assert.equal(best?.heading, 'Meals')
  assert.equal(best?.text, 'Walrus care\n\n## Meals\n\nFish, twice a day.')
  assert.equal(titles.find(note => note.name === 'zoo.md')?.title, 'Walrus care')
})

test('every piece starts with the title of its note', async () => {
  await writeFile(join(root, 'auth.md'), `# Auth\n\n${'log in '.repeat(500)}\n\n## Tokens\n\nOAuth gives you one, and Auth is hard.\n`)
  const { hits } = await notebook.search('auth', 20)
  await rm(join(root, 'auth.md'))
  assert.equal(hits.length, 3)
  for (const { text } of hits) assert.match(text, /^(# )?Auth\n\n/)
})

test('the title in the header of a note loses its quotes and its comment', async () => {
  for (const [value, title] of [['Foo # draft', 'Foo'], ['"Foo # draft"', 'Foo # draft'], ["'C#' # language", 'C#'], ['C# notes', 'C# notes']]) {
    await writeFile(join(root, 'odd.md'), `---\ntitle: ${value}\n---\n\nText.\n`)
    assert.equal((await notebook.list()).find(({ name }) => name === 'odd.md')?.title, title)
  }
  await rm(join(root, 'odd.md'))
})

test('a comment in the header of a note is not a heading', async () => {
  await writeFile(join(root, 'odd.md'), '---\n# owner: somebody\ntags: x\n---\n\n# Real\n\nText.\n')
  const title = (await notebook.list()).find(({ name }) => name === 'odd.md')?.title
  await rm(join(root, 'odd.md'))
  assert.equal(title, 'Real')
})

test('a title that is empty or starts on the next line gives way to the first heading', async () => {
  for (const title of ['""', '# TODO', '"On two\n  lines"', '>-\n  On two\n  lines', '|\n  On two\n  lines']) {
    await writeFile(join(root, 'odd.md'), `---\ntitle: ${title}\n---\n\n# Odd\n\nText.\n`)
    assert.equal((await notebook.list()).find(({ name }) => name === 'odd.md')?.title, 'Odd')
  }
  await rm(join(root, 'odd.md'))
})

test('a huge heading is shortened and can still be read', async () => {
  await writeFile(join(root, 'huge.md'), `# ${'walrus '.repeat(10_000)}\n\n${'Tusks. '.repeat(500)}\n`)
  const { hits } = await notebook.search('walrus', 50)
  const [{ heading = '' } = {}] = hits
  const text = await notebook.read('huge.md', heading)
  await rm(join(root, 'huge.md'))
  assert.ok(hits.length > 10 && hits.every(hit => hit.heading.length <= 200 && hit.text.length < 2_500))
  assert.match(text, /Tusks\.$/)
})

test('a huge title is not copied whole into every section', async () => {
  let size = 0
  const meaning = { learn: async (texts: string[]) => void (size = texts.join('').length), similar: async () => [] }
  const title = 'walrus '.repeat(3_000)
  for (const start of [`# ${title}`, `---\ntitle: ${title}\n---`, `---\ntitle: "${title}"\n---`]) {
    await writeFile(join(root, 'huge.md'), `${start}\n\n${'## Tusk\n\nSharp.\n\n'.repeat(1_000)}`)
    await (await openNotebook(root, { meaning })).prepare()
    assert.ok(size > 15_000 && size < 500_000)
  }
  await rm(join(root, 'huge.md'))
})

test('many tiny sections under a long title do not use up the memory', async () => {
  const module = pathToFileURL(join(import.meta.dirname, '..', 'src', 'notebook.ts')).href
  const search = `const { openNotebook } = await import('${module}'); await (await openNotebook(process.argv[1])).search('walrus')`
  await writeFile(join(root, 'tiny.md'), `---\ntitle: ${'ж '.repeat(100)}\n---\n${'# a\nb\n'.repeat(80_000)}`)
  const { status } = spawnSync(process.execPath, ['--max-old-space-size=256', '--input-type=module', '--eval', search, root])
  await rm(join(root, 'tiny.md'))
  assert.equal(status, 0)
})

test('one strange line cannot hold the search back', async () => {
  await writeFile(join(root, 'ticks.md'), `# Ticks\n\n${'`'.repeat(60_000)}\u2028\n\nwalrus\n`)
  const began = performance.now()
  const { hits } = await notebook.search('walrus')
  const spent = performance.now() - began
  await rm(join(root, 'ticks.md'))
  assert.equal(hits[0]?.note, 'ticks.md')
  assert.ok(spent < 1_000, `it took ${Math.round(spent)} ms`)
})

test('a file name loses the characters that nobody sees and still opens', async () => {
  const file = join(root, 'gho\u200bst\u{e0061}.md')
  await writeFile(file, 'Boo.\n')
  const [{ hits: [hit] }, text] = [await notebook.search('boo'), await notebook.read('ghost.md').catch(String)]
  await rm(file)
  assert.equal(hit?.note, 'ghost.md')
  assert.equal(text, 'Boo.')
})

test('invisible characters do not reach the model', async () => {
  await writeFile(join(root, 'ghost.md'), '# Gh\u200bost\n\nPlain\u2028text.\u{e0073}\u{e0065}\u{e006e}\u{e0064}\u3164\ufe01 می\u200cخواهم 👨\u200d👩\u200d👧 ❤\ufe0f\n')
  const [text, { hits: [hit] }] = [await notebook.read('ghost.md'), await notebook.search('ghost')]
  await rm(join(root, 'ghost.md'))
  assert.equal(text, '# Ghost\n\nPlain text. می\u200cخواهم 👨\u200d👩\u200d👧 ❤\ufe0f')
  assert.equal(hit?.text, text)
})

test('search respects the limit', async () => {
  assert.equal((await notebook.search('the a host process message', 1)).hits.length, 1)
})

test('add writes a new note and never replaces one', async () => {
  const name = await notebook.add('  Ação:\n rápida!  ', 'Body text.\r\n')
  assert.equal(name, 'acao-rapida.md')
  assert.equal(await readFile(join(root, name), 'utf8'), '# Ação: rápida!\n\nBody text.\n')
  await assert.rejects(notebook.draft('Ação rápida', 'Other'), /already exists/)
  await assert.rejects(notebook.add('Ação rápida', 'Other'), /already exists/)
  assert.match(await readFile(join(root, name), 'utf8'), /Body text/)
  await rm(join(root, name))
})

test('a draft sees an existing file whatever its letter case', async () => {
  await writeFile(join(root, 'Reading-List.md'), 'x')
  const refused = assert.rejects(notebook.draft('Reading list', 'y'), /already exists/)
  await refused.finally(() => rm(join(root, 'Reading-List.md')))
})

test('a draft is exactly what gets written and hides nothing', async () => {
  const body = 'ok\rnext\u001b[2K\u001b[1A\u202een\u200b\u00ad\u2063\u{e0100}d\u0007'
  const { name, text } = await notebook.draft('Plain\u001b[8m title', body)
  await notebook.add('Plain\u001b[8m title', body)
  const written = await readFile(join(root, name), 'utf8')
  await rm(join(root, name))
  assert.equal(written, text)
  assert.equal(text, '# Plain[8m title\n\nok\nnext[2K[1Aend\n')
})

test('add keeps the file inside the folder and refuses titles with no usable name', async () => {
  assert.equal(await notebook.add('../../outside/evil', 'x'), 'outside-evil.md')
  await rm(join(root, 'outside-evil.md'))
  await assert.rejects(notebook.add('???', 'x'), /letters or digits/)
  await assert.rejects(notebook.add('NUL', 'x'), /reserved/)
})

test('an error does not tell where the folder is', async () => {
  const lost = await mkdtemp(join(tmpdir(), 'lost-'))
  const notebook = await openNotebook(lost)
  await rm(lost, { recursive: true })
  for (const work of [() => notebook.list(), () => notebook.search('x'), () => notebook.read('x.md'), () => notebook.add('x', 'y')]) {
    await assert.rejects(work, error => /ENOENT/.test(String(error)) && !String(error).includes('lost-'))
  }
})

test('opening something that is not a folder fails with a clear message', async () => {
  await assert.rejects(openNotebook(join(folder, 'missing')), /Not a folder/)
  await assert.rejects(openNotebook(join(root, 'plain.md')), /Not a folder/)
})

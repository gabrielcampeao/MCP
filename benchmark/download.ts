import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { dataFolder } from './shared/paths.ts'

type TreeEntry = { path: string; sha: string }

const documentation = {
  repository: 'modelcontextprotocol/modelcontextprotocol',
  commit: 'c33716f4d9605b149876361fe8a924518018e89d'
}
const documentationPage =
  /^(?!.*\.\.)docs\/((specification|docs)\/2026-07-28|extensions|registry|community)\/[\w./-]+\.mdx$/
const generatedPage = 'docs/specification/2026-07-28/schema.mdx'

const collections = {
  scifact: 'cf10ab6856b15b0e670ef8ae5dae4e266c12d035',
  nfcorpus: '52ac3f19d3449632d9f00aab0ad34a110fc03816'
}
const collectionFiles = ['corpus.jsonl', 'queries.jsonl', 'qrels/test.tsv']

const downloadsAtOnce = 8

async function downloadDocumentation() {
  const { repository, commit } = documentation
  const listing = `https://api.github.com/repos/${repository}/git/trees/${commit}?recursive=1`
  const { tree } = JSON.parse(String(await download(listing))) as { tree: TreeEntry[] }
  const pages = tree.filter(({ path }) => documentationPage.test(path) && path !== generatedPage)
  for (let start = 0; start < pages.length; start += downloadsAtOnce) {
    await Promise.all(pages.slice(start, start + downloadsAtOnce).map(downloadPage))
  }
  console.log(`${pages.length} pages of the official documentation`)
}

async function downloadPage({ path, sha }: TreeEntry) {
  const { repository, commit } = documentation
  const content = await download(
    `https://raw.githubusercontent.com/${repository}/${commit}/${path}`
  )
  const received = createHash('sha1').update(`blob ${content.length}\0`).update(content)
  if (received.digest('hex') !== sha) throw new Error(`${path} is not the file of that commit`)
  await save(path, content)
}

async function downloadCollection(name: string, revision: string) {
  for (const file of collectionFiles) {
    const address = `https://huggingface.co/datasets/mteb/${name}/resolve/${revision}/${file}`
    await save(join(name, file), await download(address))
  }
  console.log(name)
}

async function download(address: string): Promise<Buffer> {
  const response = await fetch(address)
  if (!response.ok) throw new Error(`${address} answered ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

async function save(path: string, content: Buffer) {
  const target = join(dataFolder, path)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, content)
}

await downloadDocumentation()
for (const [name, revision] of Object.entries(collections)) {
  await downloadCollection(name, revision)
}

import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const data = join(import.meta.dirname, 'data')
const official = { repository: 'modelcontextprotocol/modelcontextprotocol', commit: 'c33716f4d9605b149876361fe8a924518018e89d' }
const pages = /^(?!.*\.\.)docs\/((specification|docs)\/2026-07-28|extensions|registry|community)\/[\w./-]+\.mdx$/
const generated = 'docs/specification/2026-07-28/schema.mdx'
const collections = {
  scifact: 'cf10ab6856b15b0e670ef8ae5dae4e266c12d035',
  nfcorpus: '52ac3f19d3449632d9f00aab0ad34a110fc03816'
}

async function download(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

async function save(path: string, content: Buffer) {
  const target = join(data, path)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, content)
}

const { tree } = JSON.parse(String(await download(`https://api.github.com/repos/${official.repository}/git/trees/${official.commit}?recursive=1`))) as { tree: { path: string; sha: string }[] }
const wanted = tree.filter(({ path }) => pages.test(path) && path !== generated)
for (let start = 0; start < wanted.length; start += 8) {
  await Promise.all(
    wanted.slice(start, start + 8).map(async ({ path, sha }) => {
      const content = await download(`https://raw.githubusercontent.com/${official.repository}/${official.commit}/${path}`)
      if (createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex') !== sha) throw new Error(`${path} is not the file of that commit`)
      await save(path, content)
    })
  )
}
console.log(`${wanted.length} pages of the official documentation`)

for (const [name, revision] of Object.entries(collections)) {
  for (const file of ['corpus.jsonl', 'queries.jsonl', 'qrels/test.tsv']) {
    await save(`${name}/${file}`, await download(`https://huggingface.co/datasets/mteb/${name}/resolve/${revision}/${file}`))
  }
  console.log(name)
}

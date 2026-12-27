import { join } from 'node:path'
import { MeaningSearch } from '../../src/search/meaning-search.ts'
import { dataFolder } from '../shared/paths.ts'
import { saveReport } from '../shared/report.ts'
import { measureCollection } from './collections.ts'
import { measureDocumentation } from './documentation.ts'

process.env.XDG_CACHE_HOME = dataFolder
const meaning = MeaningSearch.fromEnvironment()
if (!meaning) throw new Error('Set EMBED_URL and EMBED_MODEL to an embedding model')

const documentation = await measureDocumentation(['docs', 'docs-2'], meaning)
const collections = []
for (const name of ['scifact', 'nfcorpus']) {
  collections.push(await measureCollection(name, meaning))
}
const findings = { model: process.env.EMBED_MODEL, documentation, collections }
await saveReport(join(import.meta.dirname, 'results.json'), findings)
console.log(JSON.stringify(findings, null, 2))

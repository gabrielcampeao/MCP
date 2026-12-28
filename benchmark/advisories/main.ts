import { join } from 'node:path'
import { saveReport } from '../shared/report.ts'
import { type Advisory, readAdvisories } from './github.ts'
import { weaknessGroups } from './weaknesses.ts'

const namesMcp = /mcp|model-?context-?protocol/i
const mentionsMcp = /\bmcp|model context protocol/i
const firstDay = '2024-11-01'

function isAboutMcp({ summary, vulnerabilities }: Advisory): boolean {
  const names = vulnerabilities?.map(({ package: affected }) => affected?.name ?? '') ?? []
  return names.some(name => namesMcp.test(name)) || mentionsMcp.test(summary)
}

function condense({ ghsa_id, cve_id, published_at, ...rest }: Advisory) {
  const packages = rest.vulnerabilities?.flatMap(({ package: affected }) =>
    affected ? [`${affected.ecosystem}/${affected.name}`] : []
  )
  return {
    ghsa: ghsa_id,
    cve: cve_id,
    published: published_at.slice(0, 10),
    severity: rest.severity,
    weaknesses: rest.cwes?.map(({ cwe_id }) => cwe_id) ?? [],
    packages: [...new Set(packages)],
    summary: rest.summary.trim()
  }
}

function countBy<Item>(items: Item[], keysOf: (item: Item) => string[]): Record<string, number> {
  const counts = new Map<string, number>()
  for (const key of items.flatMap(item => [...new Set(keysOf(item))])) {
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return Object.fromEntries([...counts].sort(([, first], [, second]) => second - first))
}

const [lastDay = new Date().toISOString().slice(0, 10)] = process.argv.slice(2)
const advisories = []
let reviewed = 0
for await (const advisory of readAdvisories(firstDay, lastDay)) {
  reviewed++
  if (isAboutMcp(advisory)) advisories.push(condense(advisory))
}
advisories.sort((first, second) =>
  first.published + first.ghsa < second.published + second.ghsa ? -1 : 1
)

const groupsOf = ({ weaknesses }: { weaknesses: string[] }) => {
  const groups = Object.entries(weaknessGroups)
  const matching = groups.filter(([, ids]) => ids.some(id => weaknesses.includes(id)))
  return matching.length > 0 ? matching.map(([name]) => name) : ['other']
}
const summary = {
  period: [firstDay, lastDay],
  reviewed,
  aboutMcp: advisories.length,
  packages: new Set(advisories.flatMap(({ packages }) => packages)).size,
  byMonth: countBy(advisories, ({ published }) => [published.slice(0, 7)]),
  bySeverity: countBy(advisories, ({ severity }) => [severity]),
  byEcosystem: countBy(advisories, ({ packages }) =>
    packages.map(name => name.split('/', 1).join())
  ),
  byWeakness: countBy(advisories, ({ weaknesses }) => weaknesses),
  byGroup: countBy(advisories, groupsOf)
}
await saveReport(join(import.meta.dirname, 'results.json'), { summary, advisories })
console.log(JSON.stringify(summary, null, 2))

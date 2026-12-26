import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { arch, cpus, totalmem, type } from 'node:os'
import { dirname } from 'node:path'

const measuredCode = [':/src', ':/benchmark', ':(top,exclude)benchmark/**/results.json']

export async function saveReport(path: string, findings: object) {
  const report = { environment: describeEnvironment(), ...findings }
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, `${JSON.stringify(report, null, 2)}\n`)
}

function describeEnvironment() {
  const processors = cpus()
  return {
    date: new Date().toISOString().slice(0, 10),
    commit: git('rev-parse', '--short', 'HEAD'),
    hasLocalChanges: git('status', '--porcelain', '--', ...measuredCode) !== '',
    node: process.version,
    system: `${type()} ${arch()}`,
    processor: processors[0]?.model.trim(),
    threads: processors.length,
    memoryInGiB: Math.round(totalmem() / 2 ** 30)
  }
}

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8' }).trim()
}

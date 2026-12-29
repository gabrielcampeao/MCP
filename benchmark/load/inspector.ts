import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { getDefaultEnvironment } from '@modelcontextprotocol/client/stdio'

export type Latency = { p50: number; p95: number; p99: number; max: number }
export type LoadSummary = {
  requests: number
  errors: number
  toolErrors: number
  okThroughput: number
  latencyMs: Latency | null
  droppedSlots?: number
  stages?: (LoadSummary & { level: number })[]
  steps?: (LoadSummary & { name: string })[]
  intervals?: LoadSummary[]
  churn?: { opened: number; failed: number; connectMs: Latency }
}

const require = createRequire(import.meta.url)
const packageFile = require.resolve('@modelcontextprotocol/inspector/package.json')
const { bin, version } = JSON.parse(await readFile(packageFile, 'utf8'))
const program = join(dirname(packageFile), bin['mcp-inspector'])
const run = promisify(execFile)

export const inspectorVersion: string = version

export async function sendLoad(target: string[], flags: string[]): Promise<LoadSummary> {
  const call = ['--protocol-era', 'modern', '--method', 'tools/call', '--load', ...flags]
  const args = [program, '--cli', ...target, ...call, '--format', 'json', '--quiet']
  const { stdout } = await run(process.execPath, args, {
    env: getDefaultEnvironment(),
    maxBuffer: 2 ** 26
  })
  return JSON.parse(stdout).result
}

export function condense({ requests, errors, toolErrors, okThroughput, latencyMs }: LoadSummary) {
  const { p50, p95, p99, max } = latencyMs ?? {}
  const perSecond = Math.round(okThroughput)
  return { requests, failed: errors + toolErrors, perSecond, p50, p95, p99, max }
}

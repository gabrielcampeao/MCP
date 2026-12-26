import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import type { Readable, Writable } from 'node:stream'

const [file, separator, command, ...args] = process.argv.slice(2)
if (!file || separator !== '--' || !command) {
  console.error('Usage: node src/tap.ts <log file> -- <server command> [arguments]')
  process.exit(1)
}

const started = performance.now()
const log = createWriteStream(file, { mode: 0o600 })
log.on('error', error => {
  console.error(`Cannot write the log: ${error.message}`)
  process.exit(1)
})
const server = spawn(command, args, { stdio: ['pipe', 'pipe', 'inherit'] })

function parse(line: string) {
  try {
    return { message: JSON.parse(line) }
  } catch {
    return { text: line }
  }
}

function pass(from: 'client' | 'server', input: Readable, output: Writable) {
  const record = (line: string) => log.write(`${JSON.stringify({ ms: Math.round(performance.now() - started), from, ...parse(line) })}\n`)
  let rest = ''
  input.setEncoding('utf8')
  input.on('data', (chunk: string) => {
    const lines = (rest + chunk).split('\n')
    rest = lines.pop() ?? ''
    lines.forEach(record)
    output.write(chunk)
  })
  input.on('end', () => {
    if (rest) record(rest)
  })
  return input
}

pass('client', process.stdin, server.stdin).on('end', () => server.stdin.end())
pass('server', server.stdout, process.stdout)
server.stdin.on('error', () => {})
server.on('error', error => {
  console.error(error.message)
  process.exit(1)
})
server.on('close', code => log.end(() => process.exit(code ?? 1)))

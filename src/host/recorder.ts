import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import type { Readable, Writable } from 'node:stream'

type Side = 'client' | 'server'

const [file, separator, command, ...args] = process.argv.slice(2)
if (!file || separator !== '--' || !command) {
  stop('Usage: node src/host/recorder.ts <log file> -- <server command> [arguments]')
}

const startedAt = performance.now()
const log = createWriteStream(file, { mode: 0o600 })
log.on('error', error => stop(`Cannot write the log: ${error.message}`))

const server = spawn(command, args, { stdio: ['pipe', 'pipe', 'inherit'] })
server.on('error', error => stop(error.message))
server.on('close', code => log.end(() => process.exit(code ?? 1)))
server.stdin.on('error', () => {})

forward('client', process.stdin, server.stdin)
forward('server', server.stdout, process.stdout)
process.stdin.on('end', () => server.stdin.end())

function forward(from: Side, input: Readable, output: Writable) {
  let rest = ''
  input.setEncoding('utf8')
  input.on('data', (chunk: string) => {
    const lines = (rest + chunk).split('\n')
    rest = lines.pop() ?? ''
    for (const line of lines) record(from, line)
    output.write(chunk)
  })
  input.on('end', () => {
    if (rest) record(from, rest)
  })
}

function record(from: Side, line: string) {
  const ms = Math.round(performance.now() - startedAt)
  log.write(`${JSON.stringify({ ms, from, ...parse(line) })}\n`)
}

function parse(line: string) {
  try {
    return { message: JSON.parse(line) }
  } catch {
    return { text: line }
  }
}

function stop(message: string): never {
  console.error(message)
  process.exit(1)
}

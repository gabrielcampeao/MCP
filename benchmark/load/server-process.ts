import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'

export type MemorySample = { second: number; rss: number; heapUsed: number }

const memoryProbe = pathToFileURL(join(import.meta.dirname, 'memory-probe.ts')).href

export class ServerProcess {
  readonly url: string
  readonly memory: MemorySample[] = []
  readonly #process: ChildProcess

  private constructor(child: ChildProcess, url: string) {
    this.#process = child
    this.url = url
  }

  static async start(program: string, notes: string, { watchesMemory = false } = {}) {
    const probe = watchesMemory ? ['--expose-gc', '--import', memoryProbe] : []
    const child = spawn(process.execPath, [...probe, program, '--notes', notes, '--http', '0'], {
      stdio: ['ignore', 'ignore', 'pipe'],
      env: {}
    })
    const output = createInterface(child.stderr)
    const lines: string[] = []
    output.on('line', line => lines.push(line))
    await Promise.race([once(output, 'line'), once(child, 'exit')])
    const address = lines[0]?.match(/http:\S+/)?.[0]
    const server = new ServerProcess(child, address ?? '')
    if (!address) {
      await server.stop()
      throw new Error(`The server did not start: ${lines.join(' ')}`)
    }
    output.on('line', line => {
      if (line.startsWith('memory ')) server.memory.push(JSON.parse(line.slice(7)))
    })
    return server
  }

  get isRunning(): boolean {
    return this.#process.exitCode === null && this.#process.signalCode === null
  }

  async stop() {
    if (!this.isRunning) return
    this.#process.kill()
    await once(this.#process, 'exit')
  }
}

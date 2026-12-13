import { parseArgs } from 'node:util'

export type ServerOptions = { notes: string; canWrite: boolean; port?: number }

const highestPort = 65_535

export function readServerOptions(): ServerOptions {
  const { values } = parseArgs({
    options: {
      notes: { type: 'string' },
      write: { type: 'boolean', default: false },
      http: { type: 'string' }
    }
  })
  const { notes, write: canWrite, http } = values
  if (!notes) throw new Error('Tell the server which folder to use: --notes <folder>')
  if (http === undefined) return { notes, canWrite }
  if (canWrite) {
    throw new Error('--write works over stdio only, because the HTTP endpoint has no login')
  }
  return { notes, canWrite, port: parsePort(http) }
}

function parsePort(value: string): number {
  const port = Number(value)
  const isPort = /^\d+$/.test(value) && port <= highestPort
  if (!isPort) throw new Error(`--http needs a port between 0 and ${highestPort}`)
  return port
}

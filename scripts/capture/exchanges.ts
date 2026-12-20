import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import {
  Client,
  type ClientOptions,
  type FetchLike,
  StreamableHTTPClientTransport
} from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { programs, saveJson, type Workspace } from './workspace.ts'

const identity = { name: 'fieldnotes-host', version: '1.0.0' }
const search = { name: 'search_notes', arguments: { query: 'standard output', limit: 1 } }

export const currentRevision: ClientOptions = {
  versionNegotiation: { mode: { pin: '2026-07-28' } }
}
export const formerRevision: ClientOptions = { versionNegotiation: { mode: 'legacy' } }

export async function captureStdio(name: string, workspace: Workspace, options: ClientOptions) {
  const client = new Client(identity, options)
  const recorder = [programs.recorder, workspace.logPath(name), '--', process.execPath]
  const server = [programs.server, '--notes', workspace.notes]
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [...recorder, ...server] })
  )
  await client.callTool(search).finally(() => client.close())
  await workspace.saveLog(name)
}

export async function captureHttp(name: string, workspace: Workspace) {
  const args = [programs.server, '--notes', workspace.notes, '--http', '0']
  const server = spawn(process.execPath, args, { stdio: ['ignore', 'ignore', 'pipe'] })
  const exchanges: object[] = []
  try {
    const [greeting] = await once(createInterface(server.stderr), 'line')
    const url = new URL(String(greeting).match(/http:\S+/)?.[0] ?? '')
    const client = new Client(identity, currentRevision)
    const transport = new StreamableHTTPClientTransport(url, { fetch: recordTo(exchanges) })
    await client.connect(transport)
    await client.callTool(search).finally(() => client.close())
  } finally {
    server.kill()
  }
  await saveJson(name, exchanges)
}

function recordTo(exchanges: object[]): FetchLike {
  return async (target, init) => {
    const response = await fetch(target, init)
    exchanges.push({
      request: {
        method: init?.method,
        headers: Object.fromEntries(new Headers(init?.headers)),
        body: JSON.parse(String(init?.body))
      },
      response: {
        status: response.status,
        type: response.headers.get('content-type'),
        body: await response.clone().json()
      }
    })
    return response
  }
}

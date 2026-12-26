import { createServer as createHttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { parseArgs } from 'node:util'
import { localhostHostValidation, localhostOriginValidation, toNodeHandler } from '@modelcontextprotocol/node'
import { createMcpHandler } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { meaningFromEnvironment } from './meaning.ts'
import { openNotebook } from './notebook.ts'
import { createServer } from './server.ts'

async function start() {
  const { values } = parseArgs({
    options: { notes: { type: 'string' }, write: { type: 'boolean', default: false }, http: { type: 'string' } }
  })
  if (!values.notes) throw new Error('Tell the server which folder to use: --notes <folder>')
  const notebook = await openNotebook(values.notes, { meaning: meaningFromEnvironment() })
  notebook.prepare().catch(error => console.error(error.message))

  if (values.http === undefined) {
    serveStdio(() => createServer(notebook, { write: values.write }))
    return
  }

  const port = Number(values.http)
  if (!/^\d+$/.test(values.http) || port > 65_535) throw new Error('--http needs a port between 0 and 65535')
  if (values.write) throw new Error('--write works over stdio only, because the HTTP endpoint has no login')

  const answer = toNodeHandler(createMcpHandler(() => createServer(notebook, { write: false })))
  const hostIsLocal = localhostHostValidation()
  const originIsLocal = localhostOriginValidation()
  const http = createHttpServer((request, response) => {
    if (!hostIsLocal(request, response) || !originIsLocal(request, response)) return
    if (request.url?.split('?')[0] !== '/mcp') return void response.writeHead(404).end()
    void answer(request, response)
  })
  http.on('error', fail)
  http.listen(port, '127.0.0.1', () => console.error(`Listening on http://127.0.0.1:${(http.address() as AddressInfo).port}/mcp`))
}

function fail(error: Error) {
  console.error(error.message)
  process.exit(1)
}

await start().catch(fail)

import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import {
  localhostHostValidation,
  localhostOriginValidation,
  toNodeHandler
} from '@modelcontextprotocol/node'
import { createMcpHandler, type McpServer } from '@modelcontextprotocol/server'

const localAddress = '127.0.0.1'
const endpoint = '/mcp'

export async function listenOnThisComputer(port: number, createMcpServer: () => McpServer) {
  const answer = toNodeHandler(createMcpHandler(createMcpServer))
  const hasLocalHost = localhostHostValidation()
  const hasLocalOrigin = localhostOriginValidation()

  const http = createServer((request, response) => {
    if (!hasLocalHost(request, response) || !hasLocalOrigin(request, response)) return
    const path = request.url?.split('?')[0]
    if (path === endpoint) void answer(request, response)
    else response.writeHead(404).end()
  })
  http.listen(port, localAddress)
  await once(http, 'listening')
  return `http://${localAddress}:${(http.address() as AddressInfo).port}${endpoint}`
}

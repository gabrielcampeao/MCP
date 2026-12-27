export const requestHeaders = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
  'mcp-protocol-version': '2026-07-28',
  'mcp-method': 'tools/call',
  'mcp-name': 'search_notes'
}

export const searchCall = {
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/call',
  params: {
    name: 'search_notes',
    arguments: { query: 'server' },
    _meta: {
      'io.modelcontextprotocol/protocolVersion': '2026-07-28',
      'io.modelcontextprotocol/clientInfo': { name: 'load', version: '1.0.0' },
      'io.modelcontextprotocol/clientCapabilities': {}
    }
  }
}

export async function searchOnce(url: string): Promise<void> {
  const body = JSON.stringify(searchCall)
  const response = await fetch(url, { method: 'POST', headers: requestHeaders, body })
  const answer = await response.text()
  const isRight = response.ok && answer.includes('"structuredContent"')
  if (!isRight) throw new Error(`The server could not search: ${response.status} ${answer}`)
}

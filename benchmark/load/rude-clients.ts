import { request } from 'node:http'
import { requestHeaders, searchCall } from './request.ts'

type RudeRequest = { body: string; headers?: Record<string, string>; hangsUp?: boolean }

const rudeRequests: Record<string, RudeRequest> = {
  'broken JSON': { body: '{"jsonrpc": "2.0", "id": 1, "method"' },
  'unknown method': { body: change({ method: 'tools/destroy' }) },
  'wrong arguments': { body: changeParams({ arguments: { query: '', limit: -1 } }) },
  'unknown tool': { body: changeParams({ name: 'delete_everything' }) },
  'page of another site': { body: change({}), headers: { origin: 'https://example.com' } },
  'body of 5 MB': { body: changeParams({ arguments: { query: 'x'.repeat(5_000_000) } }) },
  'hangs up at once': { body: change({}), hangsUp: true }
}

export async function sendRudeRequests(url: string, isOver: () => boolean) {
  const outcomes: Record<string, Record<string, number>> = {}
  const clients = Object.entries(rudeRequests).map(async ([name, rudeRequest]) => {
    const counts: Record<string, number> = {}
    outcomes[name] = counts
    while (!isOver()) {
      const outcome = await send(url, rudeRequest)
      counts[outcome] = (counts[outcome] ?? 0) + 1
    }
  })
  await Promise.all(clients)
  return outcomes
}

function send(url: string, rudeRequest: RudeRequest): Promise<string> {
  const { promise, resolve } = Promise.withResolvers<string>()
  const { body, hangsUp } = rudeRequest
  const headers = { ...requestHeaders, ...rudeRequest.headers }
  const outgoing = request(url, { method: 'POST', headers })
  outgoing.on('response', response => {
    response.resume().on('end', () => resolve(`HTTP ${response.statusCode}`))
  })
  outgoing.on('error', () => resolve('connection closed'))
  outgoing.end(body, () => {
    if (hangsUp) outgoing.destroy()
  })
  outgoing.on('close', () => resolve('connection closed'))
  return promise
}

function change(fields: object): string {
  return JSON.stringify({ ...searchCall, ...fields })
}

function changeParams(fields: object): string {
  return change({ params: { ...searchCall.params, ...fields } })
}

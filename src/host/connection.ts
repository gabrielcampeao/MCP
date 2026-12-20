import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

type ConnectionOptions = {
  notes: string
  canWrite?: boolean
  log?: string
  confirm?: (question: string) => Promise<boolean>
  settings?: Record<string, string>
}

const identity = { name: 'fieldnotes-host', version: '1.0.0' }
const serverProgram = join(import.meta.dirname, '..', 'server', 'main.ts')
const recorderProgram = join(import.meta.dirname, 'recorder.ts')

export async function connect({
  notes,
  canWrite = false,
  log,
  confirm = async () => false,
  settings = searchSettings()
}: ConnectionOptions) {
  const client = new Client(identity, {
    versionNegotiation: { mode: { pin: '2026-07-28' } },
    capabilities: { elicitation: { form: {} } }
  })
  client.setRequestHandler('elicitation/create', async ({ params }) => {
    const hasAgreed = await confirm(params.message)
    return hasAgreed ? { action: 'accept', content: { save: true } } : { action: 'decline' }
  })

  const recorder = log ? [recorderProgram, log, '--', process.execPath] : []
  const server = [serverProgram, '--notes', notes, ...(canWrite ? ['--write'] : [])]
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [...recorder, ...server],
    env: settings
  })
  await client.connect(transport)
  return client
}

function searchSettings(): Record<string, string> {
  const settings: Record<string, string> = {}
  for (const [name, value = ''] of Object.entries(process.env)) {
    if (name.startsWith('EMBED_') || name === 'XDG_CACHE_HOME') settings[name] = value
  }
  return settings
}

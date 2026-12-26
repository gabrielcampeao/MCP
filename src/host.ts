import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { answer } from './agent.ts'
import { checkModel } from './model.ts'
import { plain } from './plain.ts'

async function confirm(question: string) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  const closed = new Promise<string>(resolve => terminal.once('close', () => resolve('')))
  const reply = await Promise.race([terminal.question(`\n${plain(question).trim()}\n\nSave? [y/N] `), closed])
  terminal.close()
  return /^y(es)?$/i.test(reply.trim())
}

async function connect(notes: string, write: boolean, log?: string) {
  const server = [join(import.meta.dirname, 'main.ts'), '--notes', notes, ...(write ? ['--write'] : [])]
  const tap = log ? [join(import.meta.dirname, 'tap.ts'), log, '--', process.execPath] : []
  const client = new Client(
    { name: 'fieldnotes-host', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: '2026-07-28' } }, capabilities: { elicitation: { form: {} } } }
  )
  client.setRequestHandler('elicitation/create', async ({ params }) =>
    (await confirm(params.message)) ? { action: 'accept', content: { save: true } } : { action: 'decline' }
  )
  const env = Object.fromEntries(Object.entries(process.env).flatMap(([name, value = '']) => (name.startsWith('EMBED_') || name === 'XDG_CACHE_HOME' ? [[name, value]] : [])))
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [...tap, ...server], env }))
  return client
}

const count = (amount: number, unit: string) => `${amount} ${unit}${amount === 1 ? '' : 's'}`

async function run() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { notes: { type: 'string', default: 'notes' }, write: { type: 'boolean', default: false }, log: { type: 'string' } }
  })
  const question = positionals.join(' ').trim()
  checkModel()
  if (!question) throw new Error('Write a question after the options')

  const client = await connect(values.notes, values.write, values.log)
  try {
    const { text, looked, modelCalls, toolCalls, tokensRead, tokensWritten } = await answer(client, question, event => console.log(plain(event)))
    console.log(`\n${plain(text)}\n`)
    if (!looked) console.log('Warning: no note was read for this answer.')
    const tokens = tokensRead ? `${tokensRead.toLocaleString('en')} tokens read, ${tokensWritten.toLocaleString('en')} written` : 'tokens not reported'
    console.log(`${count(modelCalls, 'model call')}, ${count(toolCalls, 'tool call')}, ${tokens}`)
  } finally {
    await client.close()
  }
}

await run().catch(error => {
  console.error(plain((error as Error).message))
  process.exitCode = 1
})

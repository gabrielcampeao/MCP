import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { plain } from './plain.ts'

type ToolCall = { id: string; function: { name: string; arguments: string } }
type Message = { role: string; content: string | null; tool_calls?: ToolCall[]; tool_call_id?: string }

const maxTurns = 8
const maxTokens = 1024
const system =
  'You answer questions about a folder of notes that you cannot see. The only way to know what they say is to call a tool, so search before every answer. If the search finds nothing useful, say that the notes do not cover it.'
const nudge = 'You answered without looking. Call search_notes now with the main words of my question.'
const { MODEL_URL, MODEL_NAME, MODEL_KEY } = process.env

const hideKey = (text: string) => (MODEL_KEY ? text.replaceAll(MODEL_KEY, '***') : text)

async function complete(messages: Message[], tools: object[]): Promise<Message> {
  const response = await fetch(`${MODEL_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(MODEL_KEY && { authorization: `Bearer ${MODEL_KEY}` }) },
    body: JSON.stringify({ model: MODEL_NAME, messages, tools, temperature: 0, max_tokens: maxTokens })
  }).catch(() => {
    throw new Error(`Cannot reach the model at ${new URL(MODEL_URL ?? '').host}`)
  })
  if (!response.ok) throw new Error(`The model answered ${response.status}: ${hideKey(await response.text()).slice(0, 300)}`)
  const { choices } = (await response.json()) as { choices?: { message?: Message; finish_reason: string }[] }
  const { message, finish_reason } = choices?.[0] ?? {}
  if (finish_reason === 'length') throw new Error(`The answer was cut off after ${maxTokens} tokens`)
  if (!message || (!message.content?.trim() && !message.tool_calls?.length)) throw new Error('The model sent an empty answer')
  return message
}

async function confirm(question: string) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  const closed = new Promise<string>(resolve => terminal.once('close', () => resolve('')))
  const answer = await Promise.race([terminal.question(`\n${plain(question)}\n\nSave? [y/N] `), closed])
  terminal.close()
  return /^y(es)?$/i.test(answer.trim())
}

async function run() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { notes: { type: 'string', default: 'notes' }, write: { type: 'boolean', default: false }, log: { type: 'string' } }
  })
  const question = positionals.join(' ').trim()
  if (!MODEL_URL || !MODEL_NAME) throw new Error('Set MODEL_URL and MODEL_NAME to a server that speaks the chat completions format')
  if (!URL.canParse(MODEL_URL)) throw new Error('MODEL_URL is not a valid address')
  if (!question) throw new Error('Write a question after the options')

  const server = [join(import.meta.dirname, 'main.ts'), '--notes', values.notes, ...(values.write ? ['--write'] : [])]
  const tap = values.log ? [join(import.meta.dirname, 'tap.ts'), values.log, '--', process.execPath] : []
  const client = new Client(
    { name: 'fieldnotes-host', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: '2026-07-28' } }, capabilities: { elicitation: { form: {} } } }
  )
  client.setRequestHandler('elicitation/create', async ({ params }) =>
    (await confirm(params.message)) ? { action: 'accept', content: { save: true } } : { action: 'decline' }
  )
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [...tap, ...server] }))

  try {
    const { tools } = await client.listTools()
    const offered = tools.map(({ name, description, inputSchema }) => ({ type: 'function', function: { name, description, parameters: inputSchema } }))
    const messages: Message[] = [
      { role: 'system', content: `${system}\n${client.getInstructions() ?? ''}` },
      { role: 'user', content: question }
    ]
    let looked = false
    let nudged = false
    for (let turn = 0; turn < maxTurns; turn++) {
      const reply = await complete(messages, offered)
      messages.push(reply)
      if (!reply.tool_calls?.length) {
        if (!looked && !nudged) {
          console.log('(the model answered without looking, asking again)')
          messages.push({ role: 'user', content: nudge })
          nudged = true
          continue
        }
        console.log(`\n${plain(reply.content ?? '').trim()}`)
        if (!looked) console.log('\nWarning: no note was read for this answer.')
        return
      }
      for (const call of reply.tool_calls) {
        console.log(plain(`${call.function.name} ${call.function.arguments}`))
        const { worked, content } = await callTool(client, call)
        looked ||= worked
        messages.push({ role: 'tool', tool_call_id: call.id, content })
      }
    }
    throw new Error(`Stopped after ${maxTurns} turns without an answer`)
  } finally {
    await client.close()
  }
}

async function callTool(client: Client, { function: { name, arguments: input } }: ToolCall) {
  try {
    const { content, isError } = await client.callTool({ name, arguments: JSON.parse(input) })
    return { worked: !isError, content: content.map(part => (part.type === 'text' ? part.text : `[${part.type}]`)).join('\n') }
  } catch (error) {
    return { worked: false, content: `The call failed: ${(error as Error).message}` }
  }
}

await run().catch(error => {
  console.error(plain((error as Error).message))
  process.exitCode = 1
})

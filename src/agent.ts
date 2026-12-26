import type { Client } from '@modelcontextprotocol/client'
import { complete, type Message, type ToolCall } from './model.ts'

export type Answer = { text: string; looked: boolean; modelCalls: number; toolCalls: number; tokensRead: number; tokensWritten: number }

const maxTurns = 8
const system =
  'You answer questions about a folder of notes that you cannot see. The only way to know what they say is to call a tool, so search before every answer. If the search finds nothing useful, say that the notes do not cover it.'
const nudge = 'You answered without looking. Call search_notes now with the main words of my question.'

export async function prepare(client: Client, question: string) {
  const { tools } = await client.listTools()
  const offered = tools.map(({ name, description, inputSchema }) => ({ type: 'function', function: { name, description, parameters: inputSchema } }))
  const messages: Message[] = [
    { role: 'system', content: `${system}\n${client.getInstructions() ?? ''}` },
    { role: 'user', content: question }
  ]
  return { offered, messages }
}

export async function answer(client: Client, question: string, report: (event: string) => void = () => {}): Promise<Answer> {
  const { offered, messages } = await prepare(client, question)
  const result: Answer = { text: '', looked: false, modelCalls: 0, toolCalls: 0, tokensRead: 0, tokensWritten: 0 }
  let nudged = false

  while (result.modelCalls < maxTurns) {
    const { message, usage } = await complete(messages, offered)
    messages.push(message)
    result.modelCalls++
    result.tokensRead += usage.prompt_tokens
    result.tokensWritten += usage.completion_tokens

    if (message.tool_calls?.length) {
      for (const call of message.tool_calls) {
        report(`The model calls ${call.function.name} ${call.function.arguments}`)
        const { worked, content } = await callTool(client, call)
        result.toolCalls++
        result.looked ||= worked
        messages.push({ role: 'tool', tool_call_id: call.id, content })
      }
    } else if (!result.looked && !nudged) {
      report('The model answered without looking. Asking again.')
      messages.push({ role: 'user', content: nudge })
      nudged = true
    } else {
      return { ...result, text: message.content?.trim() ?? '' }
    }
  }
  throw new Error(`Stopped after ${maxTurns} turns without an answer`)
}

export async function callTool(client: Client, { function: { name, arguments: input } }: ToolCall) {
  try {
    const { content, isError } = await client.callTool({ name, arguments: JSON.parse(input) })
    return { worked: !isError, content: content.map(part => (part.type === 'text' ? part.text : `[${part.type}]`)).join('\n') }
  } catch (error) {
    return { worked: false, content: `The call failed: ${(error as Error).message}` }
  }
}

import type { Client } from '@modelcontextprotocol/client'
import type { ChatModel, Message, ToolCall } from './chat-model.ts'

export type Answer = {
  text: string
  hasLooked: boolean
  modelCalls: number
  toolCalls: number
  tokensRead: number
  tokensWritten: number
}

const maxTurns = 8
const rules =
  'You answer questions about a folder of notes that you cannot see. The only way to know what they say is to call a tool, so search before every answer. If the search finds nothing useful, say that the notes do not cover it.'
const reminder = 'You answered without looking. Call search_notes now.'

export async function answerQuestion(
  model: ChatModel,
  client: Client,
  question: string,
  report: (event: string) => void = () => {}
): Promise<Answer> {
  const { tools, messages } = await startConversation(client, question)
  const answer = { hasLooked: false, modelCalls: 0, toolCalls: 0, tokensRead: 0, tokensWritten: 0 }
  let wasReminded = false

  while (answer.modelCalls < maxTurns) {
    const { message, usage } = await model.complete(messages, tools)
    messages.push(message)
    answer.modelCalls++
    answer.tokensRead += usage.prompt_tokens
    answer.tokensWritten += usage.completion_tokens

    const calls = message.tool_calls ?? []
    for (const call of calls) {
      report(`The model calls ${call.function.name} ${call.function.arguments}`)
      const { hasWorked, content } = await runTool(client, call)
      answer.toolCalls++
      answer.hasLooked ||= hasWorked
      messages.push({ role: 'tool', tool_call_id: call.id, content })
    }
    if (calls.length > 0) continue
    if (answer.hasLooked || wasReminded) return { ...answer, text: message.content?.trim() ?? '' }

    report('The model answered without looking. Asking again.')
    messages.push({ role: 'user', content: reminder })
    wasReminded = true
  }
  throw new Error(`Stopped after ${maxTurns} turns without an answer`)
}

export async function startConversation(client: Client, question: string) {
  const { tools: offered } = await client.listTools()
  const tools = offered.map(({ name, description, inputSchema }) => ({
    type: 'function',
    function: { name, description, parameters: inputSchema }
  }))
  const messages: Message[] = [
    { role: 'system', content: `${rules}\n${client.getInstructions() ?? ''}` },
    { role: 'user', content: question }
  ]
  return { tools, messages }
}

export async function runTool(client: Client, call: ToolCall) {
  const { name, arguments: input } = call.function
  try {
    const { content, isError } = await client.callTool({ name, arguments: JSON.parse(input) })
    const parts = content.map(part => (part.type === 'text' ? part.text : `[${part.type}]`))
    return { hasWorked: !isError, content: parts.join('\n') }
  } catch (error) {
    return { hasWorked: false, content: `The call failed: ${(error as Error).message}` }
  }
}

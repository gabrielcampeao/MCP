import { runTool, startConversation } from '../../src/host/agent.ts'
import type { ChatModel, Message, Usage } from '../../src/host/chat-model.ts'
import { connect } from '../../src/host/connection.ts'
import { readText, saveJson, type Workspace } from './workspace.ts'

export async function captureContext(model: ChatModel, workspace: Workspace, question: string) {
  const { tools, messages, message, call, content, firstCall } = await askOnce(
    model,
    workspace,
    question
  )
  const count = (list: Message[], offered: object[] = []) => countTokens(model.name, list, offered)
  const countWithResult = (text: string) =>
    count([...messages, message, { role: 'tool', tool_call_id: call.id, content: text }], tools)

  const [system, user] = messages as [Message, Message]
  const emptyQuestion = { ...user, content: '' }
  const [rules = ''] = String(system.content).split('\n', 1)
  const harness = await count([{ ...system, content: rules }, emptyQuestion])
  const instructions = await count([system, emptyQuestion])
  const withQuestion = await count(messages)
  const withRequest = await countWithResult('')
  const secondCall = await countWithResult(content)
  await checkAgainstScreen('question', firstCall + secondCall)

  await saveJson('context', {
    model: model.name,
    calls: [firstCall, secondCall],
    parts: {
      harness,
      instructions: instructions - harness,
      tools: firstCall - withQuestion,
      question: withQuestion - instructions,
      request: withRequest - firstCall,
      sections: secondCall - withRequest
    }
  })
}

async function askOnce(model: ChatModel, workspace: Workspace, question: string) {
  const client = await connect({ notes: workspace.notes })
  try {
    const { tools, messages } = await startConversation(client, question)
    const { message, usage } = await model.complete(messages, tools)
    const [call] = message.tool_calls ?? []
    if (!call) throw new Error('The model did not ask for a tool')
    const { content } = await runTool(client, call)
    return { tools, messages, message, call, content, firstCall: usage.prompt_tokens }
  } finally {
    await client.close()
  }
}

async function countTokens(model: string, messages: Message[], tools: object[]): Promise<number> {
  const offered = tools.length > 0 ? { tools } : {}
  const response = await fetch(`${process.env.MODEL_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, ...offered, max_tokens: 1 })
  })
  if (!response.ok) throw new Error(`The model answered ${response.status}`)
  const { usage } = (await response.json()) as { usage: Usage }
  return usage.prompt_tokens
}

async function checkAgainstScreen(name: string, counted: number) {
  const [, shown = ''] = (await readText(name)).match(/([\d,]+) tokens read/) ?? []
  if (Number(shown.replaceAll(',', '')) !== counted) {
    throw new Error(`Counted ${counted} tokens, but the screen of "${name}" shows ${shown}`)
  }
}

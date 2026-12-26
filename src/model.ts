import { webAddress } from './address.ts'

export type ToolCall = { id: string; function: { name: string; arguments: string } }
export type Message = { role: string; content: string | null; tool_calls?: ToolCall[]; tool_call_id?: string }
export type Usage = { prompt_tokens: number; completion_tokens: number }

type Reply = { choices?: { message?: Message; finish_reason: string }[]; usage?: Usage }

const maxTokens = 1024
const { MODEL_URL, MODEL_NAME, MODEL_KEY } = process.env

const hideKey = (text: string) => (MODEL_KEY ? text.replaceAll(MODEL_KEY, '***') : text)

export function checkModel() {
  if (!MODEL_URL || !MODEL_NAME) throw new Error('Set MODEL_URL and MODEL_NAME to a server that speaks the chat completions format')
  webAddress('MODEL_URL', MODEL_URL)
}

export async function complete(messages: Message[], tools: object[] = []): Promise<{ message: Message; usage: Usage }> {
  const address = webAddress('MODEL_URL', MODEL_URL ?? '')
  const response = await fetch(`${address}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(MODEL_KEY && { authorization: `Bearer ${MODEL_KEY}` }) },
    body: JSON.stringify({ model: MODEL_NAME, messages, ...(tools.length && { tools }), temperature: 0, max_tokens: maxTokens }),
    redirect: 'manual'
  }).catch(() => {
    throw new Error(`Cannot reach the model at ${new URL(address).host}`)
  })
  if (!response.ok) throw new Error(`The model answered ${response.status}: ${hideKey(await response.text()).slice(0, 300)}`)
  const { choices, usage } = (await response.json().catch(() => {
    throw new Error('The model did not answer with JSON')
  })) as Reply
  const { message, finish_reason } = choices?.[0] ?? {}
  if (finish_reason === 'length') throw new Error(`The answer was cut off after ${maxTokens} tokens`)
  if (!message || (!message.content?.trim() && !message.tool_calls?.length)) throw new Error('The model sent an empty answer')
  return { message, usage: usage ?? { prompt_tokens: 0, completion_tokens: 0 } }
}

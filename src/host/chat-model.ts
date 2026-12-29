import { checkWebAddress } from '../web-address.ts'

export type ToolCall = { id: string; function: { name: string; arguments: string } }
export type Message = {
  role: string
  content: string | null
  tool_calls?: ToolCall[]
  tool_call_id?: string
}
export type Usage = { prompt_tokens: number; completion_tokens: number }
export type Completion = { message: Message; usage: Usage }

type Reply = { choices?: { message?: Message; finish_reason: string }[]; usage?: Usage }

const maxTokens = 1_024

export class ChatModel {
  readonly name: string
  readonly #address: string
  readonly #key: string

  constructor({ url = '', name = '', key = '' }) {
    if (!url || !name) {
      throw new Error(
        'Set MODEL_URL and MODEL_NAME to a server that speaks the chat completions format'
      )
    }
    this.name = name
    this.#address = checkWebAddress('MODEL_URL', url)
    this.#key = key
  }

  static fromEnvironment(): ChatModel {
    const { MODEL_URL, MODEL_NAME, MODEL_KEY } = process.env
    return new ChatModel({ url: MODEL_URL, name: MODEL_NAME, key: MODEL_KEY })
  }

  async countTokens(messages: Message[], tools: object[] = []): Promise<number> {
    const response = await this.#request({
      model: this.name,
      messages,
      ...(tools.length > 0 && { tools }),
      max_tokens: 1
    })
    if (!response.ok) throw new Error(await this.#explainFailure(response))
    const { usage } = (await response.json()) as Reply
    if (!usage) throw new Error('The model did not report how many tokens it read')
    return usage.prompt_tokens
  }

  async complete(messages: Message[], tools: object[] = []): Promise<Completion> {
    const response = await this.#request({
      model: this.name,
      messages,
      ...(tools.length > 0 && { tools }),
      temperature: 0,
      max_tokens: maxTokens
    })
    if (!response.ok) throw new Error(await this.#explainFailure(response))
    const { choices, usage } = (await response.json().catch(() => {
      throw new Error('The model did not answer with JSON')
    })) as Reply
    const { message, finish_reason } = choices?.[0] ?? {}
    if (finish_reason === 'length') {
      throw new Error(`The answer was cut off after ${maxTokens} tokens`)
    }
    if (!message || isEmpty(message)) throw new Error('The model sent an empty answer')
    return { message, usage: usage ?? { prompt_tokens: 0, completion_tokens: 0 } }
  }

  #request(body: object): Promise<Response> {
    return fetch(`${this.#address}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(this.#key && { authorization: `Bearer ${this.#key}` })
      },
      body: JSON.stringify(body),
      redirect: 'manual'
    }).catch(() => {
      throw new Error(`Cannot reach the model at ${new URL(this.#address).host}`)
    })
  }

  async #explainFailure(response: Response): Promise<string> {
    const text = await response.text()
    const safeText = this.#key ? text.replaceAll(this.#key, '***') : text
    return `The model answered ${response.status}: ${safeText.slice(0, 300)}`
  }
}

function isEmpty({ content, tool_calls: calls }: Message): boolean {
  return !content?.trim() && !calls?.length
}

import { answerQuestion } from '../../src/host/agent.ts'
import type { ChatModel } from '../../src/host/chat-model.ts'
import { connect } from '../../src/host/connection.ts'
import { NoteLibrary } from '../../src/notes/note-library.ts'
import { dataFolder } from '../shared/paths.ts'

export type Reply = { text: string; tokens: number }
export type Way = {
  name: string
  ask: (question: string) => Promise<Reply>
  close: () => Promise<void>
}

const nothingToClose = async () => {}

export function answerAlone(model: ChatModel): Way {
  const instructions =
    'Answer in one or two sentences. If you do not know the answer, say that you do not know.'
  return { name: 'alone', ask: askDirectly(model, instructions), close: nothingToClose }
}

export async function answerWithEverythingPasted(model: ChatModel, folder: string): Promise<Way> {
  const library = await NoteLibrary.open(folder)
  const notes = await library.list()
  const texts = await Promise.all(
    notes.map(async ({ name }) => `${name}\n\n${await library.read(name)}`)
  )
  const rules =
    'Answer in one or two sentences, using only the notes below. If the notes do not cover it, say so.'
  const instructions = [rules, ...texts].join('\n\n')
  return { name: 'pasted', ask: askDirectly(model, instructions), close: nothingToClose }
}

export async function answerThroughServer(
  name: string,
  model: ChatModel,
  folder: string,
  settings: Record<string, string> = {}
): Promise<Way> {
  const client = await connect({ notes: folder, settings })
  const notices = watchNotices(client)
  const ask = async (question: string) => {
    const { text, tokensRead } = await answerQuestion(model, client, question)
    if (notices.length > 0) throw new Error(`The search was not complete: ${notices[0]}`)
    return { text, tokens: tokensRead }
  }
  return { name, ask, close: () => client.close() }
}

export function meaningSettings(): Record<string, string> {
  const { EMBED_URL = '', EMBED_MODEL = '', EMBED_KEY = '', EMBED_PREFIX = '' } = process.env
  if (!EMBED_URL || !EMBED_MODEL) {
    throw new Error('Set EMBED_URL and EMBED_MODEL to an embedding model')
  }
  return { EMBED_URL, EMBED_MODEL, EMBED_KEY, EMBED_PREFIX, XDG_CACHE_HOME: dataFolder }
}

function watchNotices(client: Awaited<ReturnType<typeof connect>>): string[] {
  const notices: string[] = []
  const callTool = client.callTool.bind(client)
  client.callTool = async (...request) => {
    const result = await callTool(...request)
    const { notice } = (result.structuredContent ?? {}) as { notice?: string }
    if (notice) notices.push(notice)
    return result
  }
  return notices
}

function askDirectly(model: ChatModel, instructions: string): Way['ask'] {
  return async question => {
    const { message, usage } = await model.complete([
      { role: 'system', content: instructions },
      { role: 'user', content: question }
    ])
    return { text: message.content?.trim() ?? '', tokens: usage.prompt_tokens }
  }
}

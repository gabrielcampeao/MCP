import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'
import { cleanText } from '../notes/clean-text.ts'
import { type Answer, answerQuestion } from './agent.ts'
import { ChatModel } from './chat-model.ts'
import { connect } from './connection.ts'

async function run() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      notes: { type: 'string', default: 'notes' },
      write: { type: 'boolean', default: false },
      log: { type: 'string' }
    }
  })
  const { notes, write: canWrite, log } = values
  const question = positionals.join(' ').trim()
  const model = ChatModel.fromEnvironment()
  if (!question) throw new Error('Write a question after the options')

  const client = await connect({ notes, canWrite, log, confirm })
  try {
    const answer = await answerQuestion(model, client, question, show)
    show(`\n${answer.text}\n`)
    if (!answer.hasLooked) show('Warning: no note was read for this answer.')
    show(summarize(answer))
  } finally {
    await client.close()
  }
}

async function confirm(question: string): Promise<boolean> {
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  const { promise: closed, resolve } = Promise.withResolvers<string>()
  terminal.once('close', () => resolve(''))
  const prompt = `\n${cleanText(question).trim()}\n\nSave? [y/N] `
  const reply = await Promise.race([terminal.question(prompt), closed])
  terminal.close()
  return /^y(es)?$/i.test(reply.trim())
}

function show(text: string) {
  console.log(cleanText(text))
}

function summarize({ modelCalls, toolCalls, tokensRead, tokensWritten }: Answer): string {
  const [read, written] = [tokensRead, tokensWritten].map(amount => amount.toLocaleString('en'))
  const tokens = tokensRead ? `${read} tokens read, ${written} written` : 'tokens not reported'
  return [count(modelCalls, 'model call'), count(toolCalls, 'tool call'), tokens].join(', ')
}

function count(amount: number, unit: string): string {
  return `${amount} ${unit}${amount === 1 ? '' : 's'}`
}

await run().catch(error => {
  console.error(cleanText(error.message))
  process.exitCode = 1
})

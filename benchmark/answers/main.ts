import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ChatModel } from '../../src/host/chat-model.ts'
import { mark, type Question } from '../shared/marking.ts'
import { officialPages, repositoryNotes } from '../shared/paths.ts'
import { saveReport } from '../shared/report.ts'
import { compare, type Outcome, summarize } from './summary.ts'
import {
  answerAlone,
  answerThroughServer,
  answerWithEverythingPasted,
  meaningSettings,
  type Way
} from './ways.ts'

const modelIsGone = /Cannot reach the|The search was not complete/

async function prepareWays(set: string, model: ChatModel): Promise<Way[]> {
  if (!set.startsWith('docs')) {
    return [
      answerAlone(model),
      await answerWithEverythingPasted(model, repositoryNotes),
      await answerThroughServer('server', model, repositoryNotes)
    ]
  }
  return [
    answerAlone(model),
    await answerThroughServer('words', model, officialPages),
    await answerThroughServer('both', model, officialPages, meaningSettings())
  ]
}

async function askEverything({ name, ask }: Way, questions: Question[]): Promise<Outcome[]> {
  const outcomes: Outcome[] = []
  for (const question of questions) {
    const outcome = await askOne(ask, question)
    outcomes.push(outcome)
    console.error(`${name} ${outcomes.length} of ${questions.length}: ${outcome.verdict}`)
  }
  return outcomes
}

async function askOne(ask: Way['ask'], question: Question): Promise<Outcome> {
  try {
    const { text, tokens } = await ask(question.ask)
    return { verdict: mark(question, text), tokens, text }
  } catch (error) {
    const { message } = error as Error
    if (modelIsGone.test(message)) throw error
    console.error(message)
    return { verdict: 'failed', tokens: 0, text: message.split(':', 1).join() }
  }
}

const [set = 'notes'] = process.argv.slice(2)
const folder = join(import.meta.dirname, set)
const model = ChatModel.fromEnvironment()
const questions: Question[] = JSON.parse(await readFile(join(folder, 'questions.json'), 'utf8'))
const ways = await prepareWays(set, model)
const outcomes: Record<string, Outcome[]> = {}
for (const way of ways) {
  outcomes[way.name] = await askEverything(way, questions)
  await way.close()
}

const pairs = set.startsWith('docs')
  ? ([
      ['words', 'alone'],
      ['both', 'words']
    ] as const)
  : ([
      ['server', 'alone'],
      ['server', 'pasted']
    ] as const)
const summary = Object.entries(outcomes).map(([way, list]) => summarize(way, questions, list))
const comparisons = pairs.map(([first, second]) => compare(first, second, outcomes))
const answers = questions.map(({ ask }, position) => ({
  ask,
  ...Object.fromEntries(Object.entries(outcomes).map(([way, list]) => [way, list[position]]))
}))
await saveReport(join(folder, 'results.json'), { model: model.name, summary, comparisons, answers })
console.log(JSON.stringify({ summary, comparisons }, null, 2))

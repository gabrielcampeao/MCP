import type { Question, Verdict } from '../shared/marking.ts'
import { exactMcNemar, mean, wilsonInterval } from '../shared/statistics.ts'

export type Outcome = { verdict: Verdict; tokens: number; text: string }

const verdicts: Verdict[] = ['right', 'declined', 'wrong', 'failed']

export function summarize(way: string, questions: Question[], outcomes: Outcome[]) {
  const right = count(outcomes, 'right')
  const kinds = [...new Set(questions.map(({ kind }) => kind ?? ''))]
  const select = (isWanted: (question: Question) => boolean) =>
    outcomes.filter((_, position) => isWanted(questions[position] as Question))
  const rightByKind = kinds.map(kind => [
    kind,
    count(
      select(question => question.kind === kind),
      'right'
    )
  ])
  return {
    way,
    right,
    total: outcomes.length,
    interval: wilsonInterval(right, outcomes.length),
    answerable: tally(select(({ expect }) => expect !== null)),
    unanswerable: tally(select(({ expect }) => expect === null)),
    ...(kinds.length > 1 && { rightByKind: Object.fromEntries(rightByKind) }),
    tokensPerQuestion: Math.round(
      mean(outcomes.filter(({ verdict }) => verdict !== 'failed').map(({ tokens }) => tokens))
    )
  }
}

export function compare(first: string, second: string, outcomes: Record<string, Outcome[]>) {
  const { [first]: firstList = [], [second]: secondList = [] } = outcomes
  const onlyFirst = countWins(firstList, secondList)
  const onlySecond = countWins(secondList, firstList)
  return { first, second, onlyFirst, onlySecond, p: exactMcNemar(onlyFirst, onlySecond) }
}

function tally(outcomes: Outcome[]) {
  return Object.fromEntries(verdicts.map(verdict => [verdict, count(outcomes, verdict)]))
}

function count(outcomes: Outcome[], wanted: Verdict): number {
  return outcomes.filter(({ verdict }) => verdict === wanted).length
}

function countWins(winners: Outcome[], losers: Outcome[]): number {
  return winners.filter(
    ({ verdict }, position) => verdict === 'right' && losers[position]?.verdict !== 'right'
  ).length
}

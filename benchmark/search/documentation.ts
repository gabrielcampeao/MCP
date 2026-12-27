import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NoteIndex } from '../../src/notes/note-index.ts'
import { NotesFolder } from '../../src/notes/notes-folder.ts'
import type { MeaningSearch } from '../../src/search/meaning-search.ts'
import type { Question } from '../shared/marking.ts'
import { officialPages } from '../shared/paths.ts'
import { prepareRanker } from './rankings.ts'

type SearchQuestion = Question & { kind: string; evidence?: string[] }

const answersFolder = join(import.meta.dirname, '..', 'answers')
const resultsShown = 5

export async function measureDocumentation(sets: string[], meaning: MeaningSearch) {
  const index = new NoteIndex(await NotesFolder.open(officialPages))
  const { texts } = await index.current()
  const rank = await prepareRanker('documentation', texts, meaning)
  const reports = []
  for (const set of sets) {
    const questions = await readAnswerableQuestions(set)
    const foundByWay: Record<string, Record<string, number>> = {}
    for (const { kind, ask, evidence = [] } of questions) {
      const patterns = evidence.map(pattern => new RegExp(pattern, 'i'))
      for (const [way, ranking] of Object.entries(await rank(ask))) {
        const shown = ranking.slice(0, resultsShown).map(position => texts[position] ?? '')
        const isFound = shown.some(text => patterns.every(pattern => pattern.test(text)))
        foundByWay[way] ??= {}
        foundByWay[way][kind] = (foundByWay[way][kind] ?? 0) + Number(isFound)
      }
    }
    reports.push({ set, passages: texts.length, questions: questions.length, foundByWay })
  }
  return reports
}

async function readAnswerableQuestions(set: string): Promise<SearchQuestion[]> {
  const text = await readFile(join(answersFolder, set, 'questions.json'), 'utf8')
  const questions: SearchQuestion[] = JSON.parse(text)
  return questions.filter(({ evidence }) => evidence)
}

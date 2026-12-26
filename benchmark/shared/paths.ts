import { join } from 'node:path'

const benchmarkFolder = join(import.meta.dirname, '..')

export const dataFolder = join(benchmarkFolder, 'data')
export const officialPages = join(dataFolder, 'docs')
export const repositoryNotes = join(benchmarkFolder, '..', 'notes')

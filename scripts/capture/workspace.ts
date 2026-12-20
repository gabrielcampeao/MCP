import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repository = join(import.meta.dirname, '..', '..')
const capturesFolder = join(repository, 'docs', 'captures')

export const programs = {
  server: join(repository, 'src', 'server', 'main.ts'),
  host: join(repository, 'src', 'host', 'main.ts'),
  recorder: join(repository, 'src', 'host', 'recorder.ts')
}

export class Workspace {
  readonly notes: string
  readonly #folder: string

  private constructor(folder: string) {
    this.#folder = folder
    this.notes = join(folder, 'notes')
  }

  static async create(): Promise<Workspace> {
    const workspace = new Workspace(await mkdtemp(join(tmpdir(), 'capture-')))
    await cp(join(repository, 'notes'), workspace.notes, { recursive: true })
    await mkdir(capturesFolder, { recursive: true })
    return workspace
  }

  logPath(name: string): string {
    return join(this.#folder, `${name}.jsonl`)
  }

  async saveLog(name: string): Promise<void> {
    const lines = (await readFile(this.logPath(name), 'utf8')).trim().split('\n')
    await saveJson(
      name,
      lines.map(line => JSON.parse(line))
    )
  }

  remove(): Promise<void> {
    return rm(this.#folder, { recursive: true, force: true })
  }
}

export function saveJson(name: string, value: unknown): Promise<void> {
  return writeFile(join(capturesFolder, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`)
}

export function saveText(name: string, text: string): Promise<void> {
  return writeFile(join(capturesFolder, `${name}.txt`), text)
}

export function readText(name: string): Promise<string> {
  return readFile(join(capturesFolder, `${name}.txt`), 'utf8')
}

import { readFile } from 'node:fs/promises'

export async function readJsonLines<Row>(path: string): Promise<Row[]> {
  const text = await readFile(path, 'utf8')
  return text
    .trim()
    .split('\n')
    .map(line => JSON.parse(line))
}

export function toJsonLines(rows: object[]): string {
  return rows.map(row => `${JSON.stringify(row)}\n`).join('')
}

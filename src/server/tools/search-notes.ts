import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import type { NoteLibrary } from '../../notes/note-library.ts'
import { toNoteUri } from '../note-uri.ts'
import { textResult } from '../text-result.ts'

const wordSearch = {
  purpose: 'Find the sections that best match some words.',
  query: 'Words to look for'
}
const meaningSearch = {
  purpose:
    'Find the sections that best answer a question, even if they use other words or another language.',
  query: 'The full question, as the person asked it'
}
const resultParts = 'Each result has the note, the heading, the line of the heading and the text.'

const result = z.object({
  note: z.string(),
  uri: z.string(),
  heading: z.string(),
  line: z.number(),
  score: z.number(),
  text: z.string()
})
const outputSchema = z.object({ results: z.array(result), notice: z.string().optional() })

function inputSchema(query: string) {
  return z.object({
    query: z.string().min(1).max(500).describe(query),
    limit: z.number().int().min(1).max(10).default(5).describe('How many results to return')
  })
}

export function registerSearchNotes(server: McpServer, library: NoteLibrary) {
  const wording = library.searchesByMeaning ? meaningSearch : wordSearch

  server.registerTool(
    'search_notes',
    {
      title: 'Search the notes',
      description: `${wording.purpose} ${resultParts}`,
      inputSchema: inputSchema(wording.query),
      outputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    async ({ query, limit }) => {
      const { hits, notice } = await library.search(query, limit)
      const results = hits.map(hit => ({ ...hit, uri: toNoteUri(hit.note) }))
      const listing = hits.map(hit => `${hit.note}, line ${hit.line}\n${hit.text}`).join('\n\n')
      const summary = listing || `No note mentions "${query}".`
      if (!notice) return { ...textResult(summary), structuredContent: { results } }
      return {
        ...textResult(`[${notice}]\n\n${summary}`),
        structuredContent: { results, notice }
      }
    }
  )
}

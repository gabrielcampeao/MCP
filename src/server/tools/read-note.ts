import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import type { NoteLibrary } from '../../notes/note-library.ts'
import { textResult } from '../text-result.ts'

const partLength = 20_000

const inputSchema = z.object({
  note: z.string().describe('Note name as returned by search_notes, for example transports.md'),
  heading: z.string().optional().describe('Heading to read, without the # signs'),
  offset: z.number().int().min(0).default(0).describe('Where to continue a long note')
})

export function registerReadNote(server: McpServer, library: NoteLibrary) {
  server.registerTool(
    'read_note',
    {
      title: 'Read a note',
      description: 'Read a whole note, or only the part under one heading.',
      inputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    async ({ note, heading, offset }) => {
      return textResult(cutPart(await library.read(note, heading), offset))
    }
  )
}

function cutPart(text: string, start: number): string {
  const limit = start + partLength
  const end = isInsidePair(text, limit) ? limit - 1 : limit
  const part = text.slice(start, end).toWellFormed()
  if (end >= text.length) return part
  const position = `Characters ${start} to ${end} of ${text.length}.`
  return `[${position} Call read_note again with offset ${end} for the rest.]\n\n${part}`
}

function isInsidePair(text: string, position: number): boolean {
  return (text.codePointAt(position - 1) ?? 0) > 0xffff
}

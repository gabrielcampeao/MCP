import { randomBytes } from 'node:crypto'
import {
  acceptedContent,
  createRequestStateCodec,
  inputRequired,
  type McpServer
} from '@modelcontextprotocol/server'
import { z } from 'zod'
import { digest } from '../../digest.ts'
import type { Draft, NoteLibrary } from '../../notes/note-library.ts'
import { textResult } from '../text-result.ts'

const inputSchema = z.object({
  title: z.string().min(1).max(200),
  body: z.string().min(1).max(20_000)
})
const approvalForm = z.object({ save: z.boolean().meta({ title: 'Save this note' }) })

export const approvals = createRequestStateCodec<string>({
  key: randomBytes(32),
  ttlSeconds: 3_600
})

export function registerAddNote(server: McpServer, library: NoteLibrary) {
  server.registerTool(
    'add_note',
    {
      title: 'Add a note',
      description:
        'Save a new note. The person sees the full text and must agree before anything is written.',
      inputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ title, body }, { mcpReq }) => {
      const draft = library.draft(title, body)
      if (await library.has(draft)) return textResult(`Saved ${draft.name}.`)

      const wasAskedAboutThisText = mcpReq.requestState<string>() === fingerprint(draft)
      if (!wasAskedAboutThisText || !mcpReq.inputResponses?.save) return askThePerson(draft)

      const approval = acceptedContent(mcpReq.inputResponses, 'save', approvalForm)
      if (!approval?.save) return textResult('The person did not agree. The note was not saved.')

      await library.add(draft)
      server.sendResourceListChanged()
      return textResult(`Saved ${draft.name}.`)
    }
  )
}

async function askThePerson(draft: Draft) {
  const message = `Save this as ${draft.name}?\n\n${draft.text}`
  return inputRequired({
    inputRequests: { save: inputRequired.elicit({ message, requestedSchema: approvalForm }) },
    requestState: await approvals.mint(fingerprint(draft))
  })
}

function fingerprint({ name, text }: Draft): string {
  return digest(`${name}\n${text}`)
}

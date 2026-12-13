import {
  type McpServer,
  ResourceNotFoundError,
  ResourceTemplate
} from '@modelcontextprotocol/server'
import type { NoteLibrary } from '../notes/note-library.ts'
import { noteUriTemplate, toNoteName, toNoteUri } from './note-uri.ts'

const mimeType = 'text/markdown'

export function registerNoteResource(server: McpServer, library: NoteLibrary) {
  const template = new ResourceTemplate(noteUriTemplate, {
    list: async () => {
      const notes = await library.list()
      const resources = notes.map(({ name, title }) => ({
        uri: toNoteUri(name),
        name,
        title,
        mimeType
      }))
      return { resources }
    }
  })

  server.registerResource(
    'note',
    template,
    { title: 'Note', description: 'One Markdown file from the folder', mimeType },
    async uri => {
      const text = await library.read(toNoteName(uri)).catch(() => {
        throw new ResourceNotFoundError(uri.href)
      })
      return { contents: [{ uri: uri.href, mimeType, text }] }
    }
  )
}

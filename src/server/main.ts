import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { NoteLibrary } from '../notes/note-library.ts'
import { MeaningSearch } from '../search/meaning-search.ts'
import { createServer } from './create-server.ts'
import { listenOnThisComputer } from './http.ts'
import { readServerOptions } from './options.ts'

async function start() {
  const { notes, canWrite, port } = readServerOptions()
  const library = await NoteLibrary.open(notes, { meaning: MeaningSearch.fromEnvironment() })
  library.prepare().catch(report)

  if (port === undefined) {
    serveStdio(() => createServer(library, { canWrite }))
    return
  }
  const address = await listenOnThisComputer(port, () => createServer(library))
  console.error(`Listening on ${address}`)
}

function report(error: Error) {
  console.error(error.message)
}

await start().catch(error => {
  report(error)
  process.exit(1)
})

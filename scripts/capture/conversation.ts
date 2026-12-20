import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { programs, saveText, type Workspace } from './workspace.ts'

type Options = { canWrite?: boolean; reply?: string }

export async function captureConversation(
  name: string,
  workspace: Workspace,
  question: string,
  { canWrite = false, reply = '' }: Options = {}
) {
  const flags = ['--notes', workspace.notes, '--log', workspace.logPath(name)]
  if (canWrite) flags.push('--write')
  const host = spawn(process.execPath, [programs.host, ...flags, question], {
    stdio: ['pipe', 'pipe', 'inherit']
  })
  let screen = ''
  host.stdout.on('data', chunk => {
    screen += chunk
  })
  host.stdin.end(reply)
  const [code] = await once(host, 'close')
  if (code !== 0) throw new Error(`The host ended with code ${code} in "${name}"`)
  await saveText(name, screen)
  await workspace.saveLog(name)
}

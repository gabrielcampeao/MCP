import { ChatModel } from '../../src/host/chat-model.ts'
import { captureContext } from './context.ts'
import { captureConversation } from './conversation.ts'
import { captureHttp, captureStdio, currentRevision, formerRevision } from './exchanges.ts'
import { Workspace } from './workspace.ts'

const answered = 'When did OpenAI announce support for MCP, and in which product first?'
const unanswered = 'How much does an MCP server cost per month?'
const request =
  'Use add_note to save a note titled "Reading list" with the body "Start with ReAct, then MCPTox."'

delete process.env.EMBED_URL
const model = ChatModel.fromEnvironment()
const workspace = await Workspace.create()
try {
  await captureStdio('stdio-2026-07-28', workspace, currentRevision)
  await captureStdio('stdio-2025-11-25', workspace, formerRevision)
  await captureHttp('http', workspace)
  await captureConversation('question', workspace, answered)
  await captureContext(model, workspace, answered)
  await captureConversation('unknown', workspace, unanswered)
  await captureConversation('approval', workspace, request, { canWrite: true, reply: 'y\n' })
} finally {
  await workspace.remove()
}

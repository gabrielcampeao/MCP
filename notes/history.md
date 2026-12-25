# History of MCP

## Before MCP

ReAct (October 2022) showed models that alternate between reasoning and actions. Toolformer (February 2023) showed a model that learned when to call an API. Applications soon offered function calling, but every product described its tools in its own way.

## November 2024: the announcement

Anthropic announced MCP on November 25, 2024. David Soria Parra and Justin Spahr-Summers created it. Block and Apollo were early adopters, and Zed, Replit, Codeium and Sourcegraph were working with it. The launch included servers for Google Drive, Slack, GitHub, Git, Postgres and Puppeteer. The first stable revision of the specification is dated 2024-11-05.

## 2025: other companies adopt it

OpenAI announced support on March 26, 2025, starting with its Agents SDK. Google DeepMind followed on April 9, 2025. The official registry of public servers opened as a preview on September 8, 2025.

## December 2025: a neutral home

On December 9, 2025 Anthropic donated MCP to the Agentic AI Foundation, a fund under the Linux Foundation. The announcement counted more than 97 million SDK downloads a month and 10,000 active servers.

## The revisions

Each revision is named after the date of its last incompatible change.

- 2024-11-05: tools, resources and prompts over stdio or HTTP with SSE.
- 2025-03-26: authorization based on OAuth 2.1, Streamable HTTP in place of HTTP with SSE, and annotations that describe what a tool does.
- 2025-06-18: structured tool output, elicitation (the server can ask the person a question) and links to resources in tool results. JSON-RPC batching, added one revision earlier, was removed.
- 2025-11-25: elicitation through a web page, experimental tasks for long work, and Client ID Metadata Documents for registering clients.
- 2026-07-28: the protocol became stateless. The `initialize` handshake and the session header are gone, and each request carries its own version and capabilities. `server/discover` tells a client what a server offers. Sampling, roots and logging are deprecated.

## Sources

- Announcement: https://www.anthropic.com/news/model-context-protocol
- OpenAI: https://techcrunch.com/2025/03/26/openai-adopts-rival-anthropics-standard-for-connecting-ai-models-to-data/
- Google: https://techcrunch.com/2025/04/09/google-says-itll-embrace-anthropics-standard-for-connecting-ai-models-to-data/
- Registry: https://blog.modelcontextprotocol.io/posts/2025-09-08-mcp-registry-preview/
- Foundation: https://blog.modelcontextprotocol.io/posts/2025-12-09-mcp-joins-agentic-ai-foundation/
- Changes in 2026-07-28: https://modelcontextprotocol.io/specification/2026-07-28/changelog

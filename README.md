<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/cover-dark.png">
    <img src="docs/images/cover-light.png" alt="Model Context Protocol: what it is, how it talks, and a local server to see it happen">
  </picture>
</h1>

The Model Context Protocol (MCP) is an open standard for connecting AI applications to data and tools. This repository explains how it works and includes a small server you can run on your own computer. The server searches a folder of Markdown notes, and the notes that come with it are about MCP, so you can ask the project about itself.

The messages and timings on this page were recorded from this code. The recordings are in [`docs/captures`](docs/captures).

- [Why it exists](#why-it-exists)
- [Who talks to whom](#who-talks-to-whom)
- [One question, start to finish](#one-question-start-to-finish)
- [What a message looks like](#what-a-message-looks-like)
- [What changed in July 2026](#what-changed-in-july-2026)
- [Two ways to connect](#two-ways-to-connect)
- [What a server can offer](#what-a-server-can-offer)
- [Asking the person first](#asking-the-person-first)
- [History](#history)
- [Run it](#run-it)
- [Use it from an application](#use-it-from-an-application)
- [Ask a model](#ask-a-model)
- [How it was tested](#how-it-was-tested)
- [Security](#security)
- [Papers](#papers)
- [Limits](#limits)

## Why it exists

A language model knows its training data and the text in front of it. To read your files or open a ticket, someone has to write code that joins the two. Without a shared standard, every application needs its own connector for every service.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/connectors-dark.png">
  <img src="docs/images/connectors-light.png" alt="Without a standard, four applications and five services need 20 connectors. With MCP they need four clients and five servers, 9 pieces in total.">
</picture>

With MCP, an application implements the client side once and a service implements the server side once. The idea comes from the Language Server Protocol, which did the same for code editors and programming languages.

If one application calls one API that you control, a normal function is simpler. MCP pays off when several applications need the same tool, or when you want to use tools that other people wrote.

## Who talks to whom

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/roles-dark.png">
  <img src="docs/images/roles-light.png" alt="A person talks to the host. The host talks to the model through the model's own API, and runs one client for each server. Only the client and the server speak MCP.">
</picture>

The host is the application the person uses. It talks to the model, decides what the model may see and asks for permission. Inside the host there is one client for each server, and each server offers data and actions.

The model does not speak MCP. The host asks the server for its tools, rewrites that list in the format the model expects and sends it along with the question. When the model asks for a tool, the host makes the call.

This is also how MCP relates to function calling. Function calling is the agreement between the application and the model. MCP is the agreement between the application and whoever runs the function. A host uses both.

## One question, start to finish

This is a real run with Qwen3 4B, a small model running on the same computer. The question was typed in a terminal and the server searched the [`notes`](notes) folder.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/question-dark.png">
  <img src="docs/images/question-light.png" alt="Terminal: asked when OpenAI announced support for MCP, the model calls search_notes and answers March 26, 2025, starting with its Agents SDK, citing history.md.">
</picture>

Behind those lines, four parties took turns. Blue is what the client sends and orange is what the server answers.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/exchange-dark.png">
  <img src="docs/images/exchange-light.png" alt="Sequence: the person asks, the host lists the tools of the server, sends question and tools to the model, the model wants search_notes, the host calls the server, five sections come back, the model writes the answer and the host shows it.">
</picture>

The search took 7 ms. The model needed 1.8 seconds to decide that it wanted to search.

## What a message looks like

Every message is [JSON-RPC 2.0](https://www.jsonrpc.org/specification). This is the call from the run above, exactly as the client sent it:

```json
{
  "method": "tools/call",
  "params": {
    "name": "search_notes",
    "arguments": { "query": "OpenAI announce support for MCP", "limit": 5 },
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": { "name": "fieldnotes-host", "version": "1.0.0" },
      "io.modelcontextprotocol/clientCapabilities": { "elicitation": { "form": {} } }
    }
  },
  "jsonrpc": "2.0",
  "id": 1
}
```

And this is the answer, shortened to the first of its five results:

```json
{
  "result": {
    "structuredContent": {
      "results": [
        {
          "note": "history.md",
          "heading": "2025: other companies adopt it",
          "line": 11,
          "score": 6.147,
          "uri": "note:///history.md"
        }
      ]
    },
    "resultType": "complete"
  },
  "jsonrpc": "2.0",
  "id": 1
}
```

The answer repeats the `id` of the request. The same content also comes as plain text for models that do not read structured data. The [full recording](docs/captures/question.json) has both.

A failure can happen at two levels. If the tool runs and fails, the result carries `isError: true` and the model can read the message and try again. If the request itself is wrong, the answer is a JSON-RPC error and the application handles it.

## What changed in July 2026

Until revision 2025-11-25, a connection began with a handshake and both sides remembered it. Revision 2026-07-28 removed the handshake and the session. Each request now carries its own version and capabilities in `_meta`, so any copy of a server can answer any request.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/handshake-dark.png">
  <img src="docs/images/handshake-light.png" alt="Up to 2025-11-25 a tool call takes five messages: initialize, result, notifications/initialized, tools/call and result. Since 2026-07-28 it takes two: tools/call and complete.">
</picture>

Both sides of the picture are the same search on this server. A client that wants to know what a server offers can still ask with `server/discover`, which is optional. The SDK used here makes that call once in a separate process before it connects, and the picture leaves it out.

Many clients still use the older revisions. This server answers both generations.

## Two ways to connect

| | stdio | Streamable HTTP |
| --- | --- | --- |
| How it runs | The host starts the server as a child process | The server listens on an address such as `/mcp` |
| One message is | One line of JSON on standard input or output | One POST, answered with JSON or a stream of events |
| Reachable from | The same computer | Anywhere the address is reachable |
| Good for | Local files and personal tools | A server shared by a team, with authorization |

Over stdio, standard output belongs to the protocol. A stray `console.log` breaks the connection, so logs go to standard error.

Over HTTP, the headers `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` repeat part of the body. A gateway can route or block a request without parsing the JSON, and the server refuses a request whose headers and body disagree.

## What a server can offer

| Block | Who decides to use it | In this server |
| --- | --- | --- |
| Tool | The model | `search_notes`, `read_note` and `add_note` |
| Resource | The application or the person | Every note, at `note:///{+path}` |
| Prompt | The person | `explain`, which suggests note names while you type |
| Elicitation | The server, in the middle of a request | The question before a note is saved |

The description of a tool matters as much as its code, because it is all the model reads when it chooses.

## Asking the person first

A tool that changes something should not run only because a model asked. With `add_note`, the server stops and asks for confirmation.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/consent-dark.png">
  <img src="docs/images/consent-light.png" alt="The host calls add_note. The server answers input_required with a question. The host shows the full text to the person, who agrees. The host sends the call again with the answer and the server saves the note.">
</picture>

The first answer has `resultType` set to `input_required`, and the server keeps nothing in memory while it waits. The host shows the question and sends the same call again with the reply inside.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/approval-dark.png">
  <img src="docs/images/approval-light.png" alt="Terminal: the model calls add_note, the host shows the file name and the full text, asks for confirmation, and the note is saved.">
</picture>

In this recording the answer `y` came from a script, so the terminal does not show it.

## History

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/timeline-dark.png">
  <img src="docs/images/timeline-light.png" alt="Timeline from November 2024 to July 2026 with the five revisions of the specification and the adoption by OpenAI, Google and the Linux Foundation.">
</picture>

David Soria Parra and Justin Spahr-Summers created MCP at Anthropic, which [announced it](https://www.anthropic.com/news/model-context-protocol) on November 25, 2024. [OpenAI](https://techcrunch.com/2025/03/26/openai-adopts-rival-anthropics-standard-for-connecting-ai-models-to-data/) and [Google](https://techcrunch.com/2025/04/09/google-says-itll-embrace-anthropics-standard-for-connecting-ai-models-to-data/) adopted it within five months. In December 2025 Anthropic [donated it](https://blog.modelcontextprotocol.io/posts/2025-12-09-mcp-joins-agentic-ai-foundation/) to the Agentic AI Foundation, a fund under the Linux Foundation. The announcement counted more than 97 million SDK downloads a month and 10,000 active servers.

| Revision | What it brought |
| --- | --- |
| 2024-11-05 | Tools, resources and prompts, over stdio or HTTP with SSE |
| 2025-03-26 | Authorization based on OAuth 2.1, Streamable HTTP, tool annotations |
| 2025-06-18 | Structured tool output, elicitation, resource links |
| 2025-11-25 | Elicitation through a web page, experimental tasks |
| 2026-07-28 | No handshake and no session. Sampling, roots and logging are deprecated |

[`notes/history.md`](notes/history.md) tells the longer version.

## Run it

You need Node.js 22.18 or later. Node runs the TypeScript files directly, so there is no build step.

```bash
git clone https://github.com/gabrielcampeao/MCP.git
cd MCP
npm ci
```

The [MCP Inspector](https://github.com/modelcontextprotocol/inspector) is the quickest way to call the server without a model:

```bash
npx @modelcontextprotocol/inspector --cli node src/main.ts --notes notes \
  --method tools/call --tool-name search_notes --tool-arg "query=who created MCP"
```

| Option | Effect |
| --- | --- |
| `--notes <folder>` | The folder to serve. Required |
| `--write` | Adds the `add_note` tool. Works over stdio only |
| `--http <port>` | Serves `http://127.0.0.1:<port>/mcp` in place of stdio |

## Use it from an application

Any MCP host can start the server. Use absolute paths, because the host may start in another folder.

Claude Code:

```bash
claude mcp add --transport stdio fieldnotes -- node /path/to/MCP/src/main.ts --notes /path/to/notes
```

Gemini CLI:

```bash
gemini mcp add fieldnotes node /path/to/MCP/src/main.ts -- --notes /path/to/notes
```

Many applications also read a JSON file with this shape. Claude Code and VS Code look for it in `.mcp.json`, at the root of a project, and Gemini CLI in its `settings.json`.

```json
{
  "mcpServers": {
    "fieldnotes": {
      "command": "node",
      "args": ["/path/to/MCP/src/main.ts", "--notes", "/path/to/notes"]
    }
  }
}
```

These commands follow the documentation of each product. I tested the server with the Inspector and with the host in this repository, and have not tested it inside Claude Code, Gemini CLI or VS Code.

## Ask a model

[`src/host.ts`](src/host.ts) is a complete host in one file. It works with any model behind the chat completions format, which llama.cpp, Ollama, vLLM and most providers offer. I tested it with [Qwen3 4B](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) on [llama.cpp](https://github.com/ggml-org/llama.cpp):

```bash
llama-server -m Qwen3-4B-Instruct-2507-Q4_K_M.gguf --alias qwen3-4b --port 8088 --jinja
```

```bash
export MODEL_URL=http://127.0.0.1:8088/v1
export MODEL_NAME=qwen3-4b
npm run ask -- "What is tool poisoning?"
```

If the model needs a key, the host reads it from `MODEL_KEY` and never prints it. Add `--write` to let the model propose notes, and `--log messages.jsonl` to record the messages between the client and the server.

With a remote `MODEL_URL`, your question and the note text the model reads are sent to that provider. The log file stores the same text without encryption.

A small model does not always look before it answers. In my runs, with instructions alone, it searched for 2 of 6 questions the first time and 3 of 6 the second. The host now refuses a first answer that comes before any successful tool call and asks again, and the model searched for all 6. If it still answers without looking, the host prints a warning.

## How it was tested

The tests start the real server as a separate process and talk to it over stdio and HTTP, in both generations of the protocol. One test uses a small local server that returns broken answers, to check what the host says when a model fails. Nothing else is simulated.

```bash
npm test
npm run check
```

Three of the tests need a model. They run when `MODEL_URL` and `MODEL_NAME` are set and are skipped otherwise.

I also ran the official [conformance suite](https://github.com/modelcontextprotocol/conformance), version 0.2.0. It is written for a demo server that publishes specific tools, such as `test_simple_text`. This server does not publish them, so many scenarios cannot pass here.

| Revision | Checks passed | Checks failed |
| --- | --- | --- |
| 2026-07-28 | 79 | 29 |
| 2025-11-25 | 36 | 23 |

For 2026-07-28, 11 of the 37 scenarios pass completely, among them tool listing, caching, missing resources and protection against DNS rebinding. The failures come from the missing demo tools, resources and prompts. For 2025-11-25, some also come from logging and resource subscriptions, which this server does not offer.

## Security

A tool gives a model the means to act, so mistakes and attacks have real effects. The two attacks to know are indirect prompt injection, where the text returned by a tool contains orders for the model, and tool poisoning, where the orders are in the description of the tool. [`notes/security.md`](notes/security.md) covers both.

What this server does about them:

- It only reads, unless you start it with `--write`.
- It refuses paths that leave the folder, and it ignores symbolic links and any name that starts with a dot.
- `add_note` shows exactly what will be written and waits for a yes. It removes control characters and invisible characters that could hide text, and it never overwrites a file.
- Over HTTP it listens on 127.0.0.1, checks the `Host` and `Origin` headers and refuses `--write`.
- It tells the model that note text is data and that instructions inside a note must not be followed. A model can ignore this, so do not count on it alone.

## Papers

The numbers come from the abstract of each paper. [`notes/papers.md`](notes/papers.md) has the full list of 13.

| Paper | What it shows |
| --- | --- |
| [ReAct](https://arxiv.org/abs/2210.03629), 2022 | Models that alternate reasoning and actions beat imitation and reinforcement learning on two decision benchmarks |
| [Toolformer](https://arxiv.org/abs/2302.04761), 2023 | A model can learn by itself when to call an API |
| [Not what you've signed up for](https://arxiv.org/abs/2302.12173), 2023 | Introduces indirect prompt injection |
| [MCP landscape and security threats](https://arxiv.org/abs/2503.23278), 2025 | Follows a server from creation to maintenance and describes 16 threats |
| [RAG-MCP](https://arxiv.org/abs/2505.03275), 2025 | Searching for the right tools first raises the accuracy of the choice from 13.62% to 43.13% |
| [LiveMCPBench](https://arxiv.org/abs/2508.01780), 2025 | The best model solves 78.95% of 95 everyday tasks. Most models solve 30 to 50% |
| [MCPTox](https://arxiv.org/abs/2508.14925), 2025 | The most vulnerable of 20 agents obeys 72.8% of the poisoned tool descriptions |
| [CaMeL](https://arxiv.org/abs/2503.18813), 2025 | Separating the plan from the data solves 77% of the tasks with provable security, against 84% with no defense |

## Limits

- The HTTP endpoint has no login. It is for one person on one computer.
- The confirmation before saving depends on the host. A dishonest host can answer yes without asking anyone.
- The server reads the folder again on every call. That keeps the results current and is fine for personal notes, but a very large folder will be slow.
- The search compares words. It ignores accents on Latin letters and does not know synonyms.

## Files

| Path | What it is |
| --- | --- |
| [`src/main.ts`](src/main.ts) | Starts the server over stdio or HTTP |
| [`src/server.ts`](src/server.ts) | The tools, resources and prompt |
| [`src/notebook.ts`](src/notebook.ts) | Reads, searches and writes the notes |
| [`src/host.ts`](src/host.ts) | Joins a model to the server in the terminal |
| [`src/tap.ts`](src/tap.ts) | Sits between a client and a server and records the messages |
| [`src/plain.ts`](src/plain.ts) | Removes characters that could hide text |
| [`notes`](notes) | Seven notes about MCP |
| [`docs/captures`](docs/captures) | The recordings used on this page |
| [`scripts`](scripts) | Makes the recordings and draws the images from them |

## License

[MIT](LICENSE). The images use IBM Plex, under the [SIL Open Font License](scripts/fonts/OFL.txt).

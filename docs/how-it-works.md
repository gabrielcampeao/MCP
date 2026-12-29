# How MCP works

This page follows one real question through every message. For the short version, read the [README](../README.md).

## Who talks to whom

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/roles-dark.png">
  <img src="images/roles-light.png" alt="A person talks to the host. The host talks to the model through the model's own API, and runs one client for each server. Only the client and the server speak MCP.">
</picture>

The host is the application the person uses. It talks to the model, decides what the model may see and asks for permission. Inside the host there is one client for each server, and each server offers data and actions.

A host that runs a model in a loop, giving it tools and feeding the results back, is also called a harness. OpenAI uses the word for the [core loop of Codex](https://openai.com/index/unrolling-the-codex-agent-loop/), and Anthropic for [the system that lets a model act as an agent](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). The word has [no settled definition](https://arxiv.org/abs/2610.40917). In this repository the host is [`src/host`](../src/host), and the loop inside it is [`agent.ts`](../src/host/agent.ts).

The model does not speak MCP. The host asks the server for its tools, rewrites that list in the format the model expects and sends it along with the question. When the model asks for a tool, the host makes the call.

This is also how MCP relates to function calling. Function calling is the agreement between the application and the model. MCP is the agreement between the application and whoever runs the function. A host uses both.

## One question, start to finish

This is a real run with Qwen3 4B, a small model running on the same computer. The question was typed in a terminal and the server searched the [`notes`](../notes) folder.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/question-dark.png">
  <img src="images/question-light.png" alt="Terminal: asked when OpenAI announced support for MCP, the model calls search_notes and answers March 26, 2025, starting with its Agents SDK, citing history.md.">
</picture>

Behind those lines, four parties took turns. Blue is what the client sends and orange is what the server answers.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/exchange-dark.png">
  <img src="images/exchange-light.png" alt="Sequence: the person asks, the host lists the tools of the server, sends question and tools to the model, the model wants search_notes, the host calls the server, five sections come back, the model writes the answer and the host shows it.">
</picture>

The search took 7 ms. The model needed about 2 seconds to decide that it wanted to search.

## What the model reads

The model keeps nothing between calls. The host sends the whole conversation every time, and it grows with each result.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/context-dark.png">
  <img src="images/context-light.png" alt="What the model reads in each call. The first call has about 540 tokens and most are the rules and tool list of the server. The second has about 1,090: the same content again, plus the request and 5 sections of the notes.">
</picture>

I measured each part by sending the conversation to the model piece by piece and reading the token count it reported. The two calls add up to 1,629 tokens, the same number the run printed. The tool list includes the few lines that the model's own format puts around it. The numbers are in [`captures/context.json`](captures/context.json), and [`scripts/capture`](../scripts/capture) repeats the measurement.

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

And this is the answer, shortened to the first of its five results and without the text of the note:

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

The answer repeats the `id` of the request. The same content also comes as plain text for models that do not read structured data. The [full recording](captures/question.json) has both.

A failure can happen at two levels. If the tool runs and fails, the result carries `isError: true` and the model can read the message and try again. If the request itself is wrong, the answer is a JSON-RPC error and the application handles it.

## What changed in July 2026

Until revision 2025-11-25, a connection began with a handshake and both sides remembered it. Revision 2026-07-28 removed the handshake and the session. Each request now carries its own version and capabilities in `_meta`, so any copy of a server can answer any request.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/sessions-dark.png">
  <img src="images/sessions-light.png" alt="Before, with a session open, every request had to reach the server copy that held it, or the copies had to share it. Now each request brings its version and what the app supports, so any copy can answer.">
</picture>

Under the old rules, whoever ran several copies of a server had to send each client back to the same copy or share the sessions among them. The maintainers call this change one of the most requested by people who run servers.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/handshake-dark.png">
  <img src="images/handshake-light.png" alt="Up to 2025-11-25 a tool call takes five messages: initialize, result, notifications/initialized, tools/call and result. Since 2026-07-28 it takes two: tools/call and complete.">
</picture>

Both sides of the picture are the same search on this server. A client that wants to know what a server offers can still ask with `server/discover`, which is optional. The SDK used here makes that call once in a separate process before it connects, and the picture leaves it out.

|                                 | Up to 2025-11-25                                         | Since 2026-07-28                                                                                                                                                                                                                                                              |
| ------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agreeing on a version           | `initialize`, its result and `notifications/initialized` | `_meta` of every request. A version the server does not know gets error -32022                                                                                                                                                                                                |
| Learning what the server offers | In the result of `initialize`                            | `server/discover`, at any time                                                                                                                                                                                                                                                |
| Session                         | Optional `Mcp-Session-Id` header over HTTP               | None. A server that needs state returns an identifier, and the model passes it back as an argument. The identifier does not prove who is calling, so the server [must check that](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices) |
| Question to the person          | The server sends its own request, `elicitation/create`   | The result is `input_required`, and the client repeats the call with the reply                                                                                                                                                                                                |
| Notices of change               | A GET stream and `resources/subscribe`                   | `subscriptions/listen`                                                                                                                                                                                                                                                        |
| Broken stream                   | The client could resume it with `Last-Event-ID`          | The client sends a new request                                                                                                                                                                                                                                                |
| Reuse of lists                  | No rule                                                  | `ttlMs` and `cacheScope` say how long a list is fresh and who may keep it                                                                                                                                                                                                     |
| Long work                       | Experimental tasks in the core                           | An extension                                                                                                                                                                                                                                                                  |
| Sampling, roots and logging     | Part of the protocol                                     | Deprecated. They keep working for at least twelve months                                                                                                                                                                                                                      |

The full list is in the [official changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog).

Many clients still use the older revisions, and this server answers both generations. The client of the TypeScript SDK also starts with the old handshake unless it is told otherwise, so [`connection.ts`](../src/host/connection.ts) asks for 2026-07-28 by name.

## Two ways to connect

|                | stdio                                         | Streamable HTTP                                    |
| -------------- | --------------------------------------------- | -------------------------------------------------- |
| How it runs    | The host starts the server as a child process | The server listens on an address such as `/mcp`    |
| One message is | One line of JSON on standard input or output  | One POST, answered with JSON or a stream of events |
| Reachable from | The same computer                             | Anywhere the address is reachable                  |
| Good for       | Local files and personal tools                | A server shared by a team, with authorization      |

Over stdio, standard output belongs to the protocol. A stray `console.log` breaks the connection, so logs go to standard error.

Over HTTP, the headers `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` repeat part of the body. A gateway can route or block a request without parsing the JSON, and the server refuses a request whose headers and body disagree.

## What a server can offer

| Block       | Who decides to use it                  | In this server                                      |
| ----------- | -------------------------------------- | --------------------------------------------------- |
| Tool        | The model                              | `search_notes`, `read_note` and `add_note`          |
| Resource    | The application or the person          | Every note, at `note:///{+path}`                    |
| Prompt      | The person                             | `explain`, which suggests note names while you type |
| Elicitation | The server, in the middle of a request | The question before a note is saved                 |

The description of a tool matters as much as its code, because it is all the model reads when it chooses.

## Asking the person first

A tool that changes something should not run only because a model asked. With `add_note`, the server stops and asks for confirmation.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/consent-dark.png">
  <img src="images/consent-light.png" alt="The host calls add_note. The server answers input_required with a question. The host shows the full text to the person, who agrees. The host sends the call again with the answer and the server saves the note.">
</picture>

The first answer has `resultType` set to `input_required`, and the server keeps nothing in memory while it waits. The host shows the question and sends the same call again with the reply inside.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/approval-dark.png">
  <img src="images/approval-light.png" alt="Terminal: the model calls add_note, the host shows the file name and the full text, asks for confirmation, and the note is saved.">
</picture>

In this recording the answer `y` came from a script, so the terminal does not show it.

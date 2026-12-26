<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/cover-dark.png">
    <img src="docs/images/cover-light.png" alt="Model Context Protocol: how an AI model gets to use your files and tools">
  </picture>
</h1>

English | [Português](README.pt-BR.md)

An AI model cannot open your files. The Model Context Protocol (MCP) is the standard that lets it ask an application to do that.

This repository has a small MCP server, written in TypeScript, that lets a model search a folder of notes. It also has a terminal app to try it with a model on your own computer, and a guide that shows each message they exchange.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/question-dark.png">
  <img src="docs/images/question-light.png" alt="Terminal: asked when OpenAI announced support for MCP, the model calls search_notes and answers March 26, 2025, citing history.md.">
</picture>

This is a real run. The model searched the notes and said which file the answer came from.

## Does it help?

Yes. I asked the same model (Qwen3 4B) 40 questions about MCP in three ways. For 10 of them the notes have no answer, and the right reply is to say so.

| The model answers | Right answers | Tokens read per question |
| --- | --- | --- |
| Alone | 10 of 40 | 49 |
| With this server | **38 of 40** | 1,642 |
| With all the notes pasted in the question | 40 of 40 | 3,597 |

Tokens are the pieces of text a model reads, and more tokens cost more.

Pasting everything also works here, because the folder has only seven short notes. The gap of two answers may be chance. But pasting costs twice as many tokens, and the cost grows with every note you add. The server sends only the parts that match.

[How I measured it, with every answer](docs/testing.md#evaluation)

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/steps-dark.png">
  <img src="docs/images/steps-light.png" alt="Six steps: you ask the app, the app sends the question and the list of tools to the model, the model asks to run search_notes, the app calls the MCP server, the server returns the result, and the app gives you the answer.">
</picture>

1. You ask a question in an app, such as Claude Code.
2. The app sends the model your question and a list of tools it may use.
3. The model replies that it wants to run `search_notes`.
4. The app calls the MCP server.
5. The server searches the notes and returns what it found.
6. The app gives that text to the model, which writes the answer.

MCP covers steps 4 and 5, and also how the app gets the list of tools from the server. The model never touches your files. It can only ask, and the app decides.

## Why a standard

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/connectors-dark.png">
  <img src="docs/images/connectors-light.png" alt="Without a standard, four apps and five services need 20 connectors. With MCP they need four clients and five servers, 9 pieces in total.">
</picture>

Without MCP, each app needs its own code for each service. With MCP, a server is written once and works in every app that speaks the protocol.

## Try it

You need [Node.js](https://nodejs.org) 22.18 or later.

```bash
git clone https://github.com/gabrielcampeao/MCP.git
cd MCP
npm ci
```

Search the notes without a model, using the official MCP Inspector:

```bash
npx @modelcontextprotocol/inspector --cli node src/main.ts --notes notes --method tools/call --tool-name search_notes --tool-arg "query=who created MCP"
```

Add it to Claude Code, with the full path of the folder:

```bash
claude mcp add --transport stdio fieldnotes -- node /path/to/MCP/src/main.ts --notes /path/to/MCP/notes
```

Or ask a model that runs on your computer. This example uses [llama.cpp](https://github.com/ggml-org/llama.cpp) and [Qwen3 4B](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF):

```bash
llama-server -m Qwen3-4B-Instruct-2507-Q4_K_M.gguf --alias qwen3-4b --port 8088 --jinja
```

Then, in another terminal:

```bash
export MODEL_URL=http://127.0.0.1:8088/v1 MODEL_NAME=qwen3-4b
npm run ask -- "What is tool poisoning?"
```

[More applications and options](docs/use-it.md)

## What is worth a look

| If you want to see | Open |
| --- | --- |
| The tools the model can use | [`src/server.ts`](src/server.ts) |
| How a model and a server work together, in one short file | [`src/agent.ts`](src/agent.ts) |
| The search, written from scratch | [`src/notebook.ts`](src/notebook.ts) |
| Tests that start the real server and talk to it | [`test/server.test.ts`](test/server.test.ts) |
| What I chose and what it costs | [`docs/decisions.md`](docs/decisions.md) |

## Safety

The server only reads, unless you start it with `--write`. Then it asks you first and shows exactly what it will save. Your app is the one that shows the question, so turn this on only in an app you trust.

A note can also contain a sentence written to trick the model. This server tells the model that notes are information, never instructions, but a model can ignore that. [`notes/security.md`](notes/security.md) explains the attacks, and two other projects of mine deal with them: [`feint`](https://github.com/gabrielcampeao/feint) measures how often they work, and [`guardrails`](https://github.com/gabrielcampeao/guardrails) tries to stop them.

## Learn more

- [How MCP works](docs/how-it-works.md), with every message of a real question
- [History and papers](docs/history-and-papers.md), from 2024 to the current version
- [How it was tested](docs/testing.md), with the results that did not pass
- [Seven short notes](notes) about MCP, which are the same ones the server searches

## Limits

- The search compares words. A question that shares no word with the notes finds nothing.
- The server can also run over HTTP, which has no login. Use it on your own computer only.
- The results above come from one small model, and I wrote the questions.

## License

[MIT](LICENSE). The images use IBM Plex, under the [SIL Open Font License](scripts/fonts/OFL.txt).

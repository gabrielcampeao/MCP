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

[Results](#does-it-help) | [How it works](#how-it-works) | [Try it](#try-it) | [The harness](#the-harness-the-program-in-the-middle) | [Old and new MCP](#the-old-mcp-and-the-new-one) | [History](#how-we-got-here) | [Papers](#papers-worth-reading) | [Safety](#safety) | [Limits](#limits)

## Does it help?

Yes. I asked the same model (Qwen3 4B) 84 questions about the official MCP documentation, which is too long to paste into it. Some use the words of the text, some use other words, some are in Portuguese, and 12 have no answer there. For those the right reply is to say so.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/results-dark.png">
  <img src="docs/images/results-light.png" alt="Right answers out of 84. Model alone: 18. With this server, search by words: 52. With this server, search by words and meaning: 61. By kind, alone: 2 of 24 in the same words, 3 of 24 in other words, 2 of 24 in Portuguese and 11 of 12 not in the text. By words: 24, 4, 13 and 11. By words and meaning: 23, 7, 20 and 11.">
</picture>

With the server, the right answers went from 18 to 52, and to 61 with the [search by meaning](docs/use-it.md#search-by-meaning) turned on. Questions in other words are still the weak point.

In a smaller test, with 40 questions about the seven notes of this repository, the model got 10 alone and 38 with the server. Pasting all the notes got 40, but the model read twice as much text, and that grows with every note you add. The server sends only the parts that match.

[How I measured it, with every answer](docs/testing.md)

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

## Try it

You need [Node.js](https://nodejs.org) 22.18 or later.

```bash
git clone https://github.com/gabrielcampeao/MCP.git
cd MCP
npm ci
```

Search the notes without a model, using the official MCP Inspector:

```bash
npx @modelcontextprotocol/inspector --cli node src/server/main.ts --notes notes --method tools/call --tool-name search_notes --tool-arg "query=who created MCP"
```

Add it to Claude Code. Run this inside the folder, because `$PWD` fills in the full path:

```bash
claude mcp add --transport stdio fieldnotes -- node "$PWD/src/server/main.ts" --notes "$PWD/notes"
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

It also works in Gemini CLI, VS Code and any other application that speaks MCP. [All the options](docs/use-it.md)

## What is worth a look

| If you want to see                                        | Open                                     |
| --------------------------------------------------------- | ---------------------------------------- |
| The tools the model can use                               | [`src/server/tools`](src/server/tools)   |
| How a model and a server work together, in one short file | [`src/host/agent.ts`](src/host/agent.ts) |
| The search, written from scratch                          | [`src/search`](src/search)               |
| What I chose and what it costs                            | [`docs/decisions.md`](docs/decisions.md) |

## Why a standard

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/connectors-dark.png">
  <img src="docs/images/connectors-light.png" alt="Without a standard, four apps and five services need 20 connectors. With MCP they need four clients and five servers, 9 pieces in total.">
</picture>

Without MCP, each app needs its own code for each service. With MCP, a server is written once and works in every app that speaks the protocol.

## The harness, the program in the middle

The app in those steps has a name. People who build agents call it the harness, and the MCP specification calls it the host. It is the program around the model: it keeps the conversation, offers the tools, runs them and decides when to stop. Claude Code and Codex are harnesses. The one in this repository is in [`src/host`](src/host): `main.ts` talks to you, `connection.ts` connects to the server, and `agent.ts` runs the conversation with the model.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/conversation-dark.png">
  <img src="docs/images/conversation-light.png" alt="The harness stands between the model and the MCP server. It asks the server for its tools, gives the model the question and the tool list, runs the tool the model asked for, adds the result and asks again, and shows the answer when the model asks for no tool.">
</picture>

The harness speaks two languages. With the model it uses the model's own API, and with the server it uses MCP. The model and the server never talk to each other.

The model also forgets everything between one call and the next, so the harness sends the whole conversation again each time. This is what the model read to answer the question at the top of this page:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/context-dark.png">
  <img src="docs/images/context-light.png" alt="What the model reads in each call. The first call has about 540 tokens and most are the rules and tool list of the server. The second has about 1,090: the same content again, plus the request and 5 sections of the notes.">
</picture>

Most of it came from the MCP server. Every tool on the list takes up tokens in every call, even a tool the model never uses.

## The old MCP and the new one

In July 2026 MCP had its [largest revision since launch](https://blog.modelcontextprotocol.io/posts/2026-07-28-release-candidate/), and it changed the way the two sides connect. Before, the app and the server introduced themselves first, and the server could keep a session to remember the app. Now there is no introduction and no session.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/sessions-dark.png">
  <img src="docs/images/sessions-light.png" alt="Before, with a session open, every request had to reach the server copy that held it, or the copies had to share it. Now each request brings its version and what the app supports, so any copy can answer.">
</picture>

This matters when a server has many users and runs in several copies. The same search shows the difference. It took five messages in the old version and takes two in the new one:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/handshake-dark.png">
  <img src="docs/images/handshake-light.png" alt="Up to 2025-11-25 a tool call takes five messages: initialize, result, notifications/initialized, tools/call and result. Since 2026-07-28 it takes two: tools/call and complete.">
</picture>

|                                    | Before, up to 2025-11-25                    | Now, 2026-07-28                                                                 |
| ---------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------- |
| First message                      | `initialize`, to agree on a version         | Any request. It already says its version                                        |
| Memory                             | The server could keep a session             | The protocol has no session                                                     |
| Asking you something in the middle | The server sent its own question to the app | The server answers "I need this first", and the app calls again with your reply |
| Connection drops                   | The app could pick up a broken stream       | The app sends the request again                                                 |
| Long tasks                         | Experimental, inside the protocol           | An optional extension                                                           |

The old version did not stop working. Many apps still use it, so this server answers both. The [official announcement](https://blog.modelcontextprotocol.io/posts/2026-07-28/) explains the reasons, and [this page](docs/how-it-works.md#what-changed-in-july-2026) has more detail.

## How we got here

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/history-dark.png">
  <img src="docs/images/history-light.png" alt="Two timelines side by side. The model and its harness: ReAct in October 2022, Toolformer in February 2023, function calling in June 2023, SWE-bench in October 2023, SWE-agent in May 2024, Claude Code in February 2025, the Codex harness explained in January 2026 and HarnessTax in December 2026. The protocol: the Language Server Protocol in June 2016, MCP announced in November 2024, OpenAI adopts it in March 2025, a neutral home in December 2025 and no more sessions in July 2026.">
</picture>

The idea behind MCP is older than AI agents. The Language Server Protocol, from 2016, let any code editor work with any programming language, and the MCP specification names it as an inspiration.

On the model side, ReAct showed in 2022 the loop that harnesses still run: think, act, read the result, repeat. In 2023 OpenAI gave its models a fixed format to ask for a function. But each app still had to be connected to each service by hand. Anthropic announced MCP in November 2024 to solve that. OpenAI and Google adopted it the next year, and in December 2025 it moved to a foundation under the Linux Foundation.

The harness then became a subject of its own. In December 2026 a study compared three of them with the same models. The success rate hardly changed, but the cost changed a lot.

## Papers worth reading

| Paper                                                                   | Why read it                                                                    |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [Attention Is All You Need](https://arxiv.org/abs/1706.03762), 2017     | Introduces the Transformer, the design behind today's language models          |
| [ReAct](https://arxiv.org/abs/2210.03629), 2022                         | The loop of reasoning and acting that agents use                               |
| [Toolformer](https://arxiv.org/abs/2302.04761), 2023                    | A model teaches itself when to call a tool                                     |
| [SWE-agent](https://arxiv.org/abs/2405.15793), 2024                     | Better tools and commands around the model make it solve more                  |
| [HarnessTax](https://arxiv.org/abs/2612.05657), 2026                    | What a harness adds to the cost, measured with eight models                    |
| [RAG-MCP](https://arxiv.org/abs/2505.03275), 2025                       | Too many tools confuse the model, and searching for the right ones first helps |
| [Not what you've signed up for](https://arxiv.org/abs/2302.12173), 2023 | The attack that hides orders in the text a model reads                         |
| [MCPTox](https://arxiv.org/abs/2508.14925), 2025                        | The same trick, hidden in the description of an MCP tool                       |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/studies-dark.png">
  <img src="docs/images/studies-light.png" alt="Results of five studies. SWE-agent: 12.5% of coding tasks solved. RAG-MCP: right tool chosen from 13.62% to 43.13% of the time. LiveMCPBench: the best model solves 78.95% of everyday tasks. MCPTox: 72.8% of attacks worked on the weakest agent. CaMeL: 77% of tasks solved with a strong defense and 84% without it.">
</picture>

Each line of the picture measures a different thing, so do not compare one with another. [All the papers, with what each one found](docs/history-and-papers.md#papers)

## Safety

The server only reads, unless you start it with `--write`. Then it asks you first and shows exactly what it will save. Your app is the one that shows the question, so turn this on only in an app you trust.

Your notes stay on your computer until an app sends a result to its model. The search by meaning is off by default. If you point it at a model on another computer, [all your notes and every question go there](docs/use-it.md#search-by-meaning).

A text can also contain a sentence written to trick the model. The model reads the whole conversation as one text, so it may take that sentence for an order:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/attack-dark.png">
  <img src="docs/images/attack-light.png" alt="A stranger writes a ticket with a hidden order to send the customer list. The MCP server returns the text, the harness puts it in front of the model, and the model may take it for an order. The harness can show you the request before running it, and you can say no.">
</picture>

Two places can stop it. The harness can ask you before the call leaves, and the server that receives the call should refuse what it does not allow. In this repository searches run without asking, because they only read, and saving a note always asks you first. The server also tells the model that notes are information, never instructions, but a model can ignore that. [`notes/security.md`](notes/security.md) explains the attacks, and two other projects of mine deal with them: [`feint`](https://github.com/gabrielcampeao/feint) measures how often they work, and [`guardrails`](https://github.com/gabrielcampeao/guardrails) tries to stop them.

## Learn more

- [How MCP works](docs/how-it-works.md), with every message of a real question
- [History and papers](docs/history-and-papers.md), with sources
- [How it was measured](docs/testing.md), with the results that did not pass
- [Seven short notes](notes) about MCP, which are the same ones the server searches

## Limits

- By default the search compares words, so a question that shares no word with the notes finds nothing. The [search by meaning](docs/use-it.md#search-by-meaning) finds other words, but it needs a second model.
- The server can also run over HTTP, which has no login. Use it on your own computer only.
- The results above come from one small model, and I wrote the questions.

## License

[MIT](LICENSE). The images use IBM Plex, under the [SIL Open Font License](scripts/fonts/OFL.txt).

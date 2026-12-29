# Use the server in your application

The server works in any application that speaks MCP. It needs absolute paths, because the application may start in another folder. In the commands below `$PWD` fills them in, so run them inside the folder of this repository.

## Claude Code

```bash
claude mcp add --transport stdio fieldnotes -- node "$PWD/src/server/main.ts" --notes "$PWD/notes"
```

Tested with version 2.1.358 on December 25, 2026. It connected with revision 2026-07-28 of the protocol, called `search_notes` and answered with the name of the note.

## Gemini CLI

```bash
gemini mcp add --scope user fieldnotes node "$PWD/src/server/main.ts" -- --notes "$PWD/notes"
```

Tested with version 0.74.1 on December 25, 2026. `gemini mcp list` shows the server as connected, with revision 2025-11-25 of the protocol. The folder you are in has to be trusted, otherwise Gemini CLI keeps every server disabled. I did not ask a question through it, because that needs a Google account.

## VS Code

Save this as `.mcp.json` in the root of your project:

```json
{
  "mcpServers": {
    "fieldnotes": {
      "command": "node",
      "args": ["/path/to/MCP/src/server/main.ts", "--notes", "/path/to/notes"]
    }
  }
}
```

Tested with version 1.150.0 on December 25, 2026, with an empty profile. VS Code found the file, started the server with revision 2025-11-25 and got a result from `search_notes`. A small test extension made that call. I did not use the chat, because that needs an account.

## Other applications

Claude Code reads the same `.mcp.json`, and Gemini CLI accepts the same shape in its `settings.json`. For any other application, look for the place where it asks for a command and its arguments.

## Options of the server

| Option             | Effect                                                 |
| ------------------ | ------------------------------------------------------ |
| `--notes <folder>` | The folder to serve. Required                          |
| `--write`          | Adds the `add_note` tool. Works over stdio only        |
| `--http <port>`    | Serves `http://127.0.0.1:<port>/mcp` in place of stdio |

## Limits

- A note of more than 4 MB, or with more than 10,000 pieces, stays out of the list and of the search. The search says how many notes it left out.
- `read_note` returns at most 20,000 characters at a time and says how to ask for the rest.

## Search by meaning

By default the search compares words. With an embedding model it also compares meaning, so it finds a note written in other words or in another language. The server uses any address that speaks the OpenAI embeddings format. This example runs [Qwen3 Embedding](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF) on your own computer:

```bash
llama-server -m Qwen3-Embedding-0.6B-Q8_0.gguf --embedding --pooling last --port 8089 -c 8192 -b 2048 -ub 2048
```

Then set these variables where the server starts:

| Variable       | What it is                                                                                                                                                                                            |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EMBED_URL`    | The address, for example `http://127.0.0.1:8089/v1`. Without it the search compares words only                                                                                                        |
| `EMBED_MODEL`  | The name of the model                                                                                                                                                                                 |
| `EMBED_KEY`    | The key, if the address needs one                                                                                                                                                                     |
| `EMBED_PREFIX` | Text to put before each question. Some models expect one. For Qwen3 Embedding it is `Instruct: Given a web search query, retrieve relevant passages that answer the query`, a line break and `Query:` |

In a JSON file they go in `env`, next to `command` and `args`:

```json
"env": {
  "EMBED_URL": "http://127.0.0.1:8089/v1",
  "EMBED_MODEL": "qwen3-embedding-0.6b",
  "EMBED_PREFIX": "Instruct: Given a web search query, retrieve relevant passages that answer the query\nQuery:"
}
```

The first time, the model has to read every note. Until it finishes, the results come from the search by words and say so. The vectors are kept in the folder `~/.cache/mcp-fieldnotes`, or in `mcp-fieldnotes` inside `XDG_CACHE_HOME` if you set it. The model gets pieces of up to 2,000 characters, plus the title of the note and the heading of the section, so it has to accept texts of that size.

Privacy:

- If `EMBED_URL` is not on your computer, the text of all your notes goes to that address as soon as the server starts, and every search goes there too. For a note without a title, the name of its file and folder goes too. Use an address that starts with `https`.
- The cache has hashes and numbers in place of the text, but [numbers like these can reveal much of the text](https://arxiv.org/abs/2310.06816) they came from. Keep the folder as private as the notes, and delete it to erase them.
- If the address needs a key, do not write the key in a file that you commit.

## Options of the terminal host

`npm run ask -- "your question"` reads the address of the model from `MODEL_URL`, its name from `MODEL_NAME` and, if there is one, its key from `MODEL_KEY`.

| Option             | Effect                                                 |
| ------------------ | ------------------------------------------------------ |
| `--notes <folder>` | The folder to ask about. The default is `notes`        |
| `--write`          | Lets the model propose notes. You approve each one     |
| `--log <file>`     | Records the messages between the client and the server |

The host passes the `EMBED_` variables on to the server.

With a remote model, your question and the note text it reads are sent to that provider. The log file stores the same text without encryption.

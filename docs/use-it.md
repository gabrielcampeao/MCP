# Use the server in your application

The server works in any application that speaks MCP. Use absolute paths, because the application may start in another folder.

## Claude Code

```bash
claude mcp add --transport stdio fieldnotes -- node /path/to/MCP/src/main.ts --notes /path/to/notes
```

Tested with version 2.1.358 on December 25, 2026. It connected with revision 2026-07-28 of the protocol, called `search_notes` and answered with the name of the note.

## Gemini CLI

```bash
gemini mcp add fieldnotes node /path/to/MCP/src/main.ts -- --notes /path/to/notes
```

This follows the Gemini CLI documentation. I have not run it.

## Applications that read a JSON file

VS Code and Claude Code read `.mcp.json` from the root of a project. Gemini CLI reads `settings.json`. All of them accept this shape:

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

I have not tested VS Code.

## Options of the server

| Option | Effect |
| --- | --- |
| `--notes <folder>` | The folder to serve. Required |
| `--write` | Adds the `add_note` tool. Works over stdio only |
| `--http <port>` | Serves `http://127.0.0.1:<port>/mcp` in place of stdio |

## Options of the terminal host

`npm run ask -- "your question"` reads the address of the model from `MODEL_URL`, its name from `MODEL_NAME` and, if there is one, its key from `MODEL_KEY`.

| Option | Effect |
| --- | --- |
| `--notes <folder>` | The folder to ask about. The default is `notes` |
| `--write` | Lets the model propose notes. You approve each one |
| `--log <file>` | Records the messages between the client and the server |

With a remote model, your question and the note text it reads are sent to that provider. The log file stores the same text without encryption.

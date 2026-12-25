# Transports

A transport carries the messages. The messages are the same in both.

## stdio

The host starts the server as a child process. It writes requests to the standard input of the server and reads answers from the standard output, one JSON message per line. Nothing is exposed to the network.

Standard output belongs to the protocol. A stray `console.log` breaks the connection, so logs go to standard error.

## Streamable HTTP

The server has one address, such as `/mcp`, and each message is a separate POST. The answer is either one JSON object or a stream of events that ends with the result. Three headers repeat part of the body: `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name`. A gateway can route or block a request from the headers alone, and the server rejects a request whose headers and body disagree.

There have been no sessions since 2026-07-28, so any copy of the server can answer any request.

## Which one to use

Use stdio for a server that runs on the same computer as the host. Use Streamable HTTP when several people or machines share the server, and add authorization.

## Protecting a local HTTP server

A web page can try to reach a server on your computer through DNS rebinding. The server has to check the `Origin` header, and it should listen on 127.0.0.1 only.

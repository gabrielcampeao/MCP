# Messages

Every MCP message is JSON-RPC 2.0. This note describes revision 2026-07-28.

## Requests, results and notifications

A request has an `id`, a `method` and `params`. The answer repeats the `id` and carries either a `result` or an `error`. A notification has no `id` and gets no answer.

## Every request explains itself

The protocol is stateless, so a server may not rely on anything it learned from an earlier request. The `_meta` field of each request states the protocol version and what the client can do. Most clients add their name and version.

## Finding out what a server offers

A client can call `server/discover` to get the versions, capabilities and identity of the server. The call is optional. `tools/list`, `resources/list` and `prompts/list` return the actual items. Their results carry `ttlMs` and `cacheScope`, which say for how long and for whom the answer may be cached.

## Complete or input required

Each result has a `resultType`. The value `complete` means the work is done. The value `input_required` means the server needs an answer from the person first. The client collects the answer and sends the same request again with `inputResponses`. The specification calls this a multi round trip request.

## Two kinds of failure

When a tool runs and fails, the result has `isError: true` and a message. The model reads it and can try something else. When the request itself is wrong, such as an unknown method, the answer is a JSON-RPC error and the application deals with it.

## Error codes

- -32601: the method does not exist.
- -32602: the parameters are invalid. A missing resource has also used this code since 2026-07-28.
- -32020: the HTTP headers do not match the body.
- -32021: the request needs a capability the client did not declare.
- -32022: the server does not support the requested version. The error lists the versions it does support.

## Older clients

Up to 2025-11-25, a connection began with `initialize`, followed by `notifications/initialized`. Many clients still work that way, so SDKs answer both.

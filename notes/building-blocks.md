# Building blocks

## Tools

A tool is an action the model can ask for. It has a name, a description and a schema for its arguments. The description matters as much as the code, because it is all the model reads when it chooses.

A tool can return plain text and structured data. Annotations such as `readOnlyHint` and `destructiveHint` tell the host how careful to be. They are only hints: a dishonest server can lie in them.

## Resources

A resource is something to read, identified by a URI. The application or the person decides when to use it, while a tool is chosen by the model. A template such as `note:///{+path}` describes many resources at once.

## Prompts

A prompt is a message template that the person picks, often as a slash command. The server can suggest values for its arguments while the person types.

## Elicitation

Elicitation lets a server ask the person a question in the middle of a request. The answer is `accept`, `decline` or `cancel`. A server must not use a form to ask for passwords or keys; for those the specification requires a web page outside the client.

## Extensions

Optional features live outside the core and both sides have to support them. Tasks handle long work, and MCP Apps show an interface inside the conversation.

## Deprecated in 2026-07-28

Sampling let a server borrow the model of the host. Roots told a server which folders it could use. Logging sent log messages through the protocol. They still work, but new code should not depend on them.

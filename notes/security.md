# Security

MCP gives a model the means to act, so a mistake or an attack can have real effects. The protocol cannot enforce safety by itself. The host and the server have to.

## Text from a tool is not an order

A note, a web page or an email can contain a sentence written to manipulate the model. This is called indirect prompt injection. Treat everything that comes from a tool as data, and limit what the model can do after reading it.

## Tool poisoning

The attack can also hide in the description of a tool, which the model reads before any call. MCPTox tested 20 agents against 1,348 cases of this kind, and the most vulnerable one obeyed 72.8% of them. Install only servers you trust and read what their tools say.

## A local server runs with your permissions

Adding a server to a host means running a program on your computer. It can read what you can read. Check the command and the package before you accept it.

## Tokens

A server must not accept a token that was issued for another service, and it must not forward the token it received to another API. The specification calls the second mistake token passthrough.

## Consent

The host should show the arguments of a tool that changes something and wait for the person. Clear wording matters: people approve what they do not understand when the question is vague.

## Least privilege

Give each server the smallest access that works. A server that only reads cannot delete anything, whatever the model asks.

## Source

https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices

# What MCP is

The Model Context Protocol (MCP) is an open standard for connecting AI applications to data and tools. It defines which messages the two sides exchange, so a server written once works in every application that speaks the protocol.

## The problem it solves

A language model only knows its training data and the text in front of it. To read your files or open a ticket, someone has to write code that connects the two. Without a shared standard, each application needs its own connector for each service. Four applications and five services make 20 connectors. With MCP, each application implements the client side once and each service implements the server side once, which makes 9 pieces.

The specification credits the Language Server Protocol for the idea. That protocol did the same thing for code editors and programming languages.

## Host, client and server

The host is the application the person uses, such as a chat app or a code editor. It talks to the model, decides what the model may see and asks the person for permission.

A client is the part of the host that holds the connection to one server. A host with three servers runs three clients.

The server offers data and actions. It never sees the conversation unless the host sends part of it, and it never talks to the model directly.

## Where the model fits

The model does not speak MCP. The host asks the server which tools it has, turns that list into the format the model expects and sends it along with the question. When the model asks for a tool, the host calls the server and gives the model the result. The model produces text; the host does everything else.

## How it relates to function calling

Function calling is the agreement between an application and a model: here are some functions, tell me when you want one. MCP is the agreement between the application and whoever runs the function. A host uses both, one on each side.

## When you do not need it

If one application calls one API that you control, a normal function is simpler. MCP pays off when several applications need the same tool, or when you want to use tools that other people wrote.

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/cover-dark.png">
    <img src="docs/images/cover-light.png" alt="Model Context Protocol: como um modelo de IA usa seus arquivos e ferramentas">
  </picture>
</h1>

[English](README.md) | Português

Um modelo de IA não consegue abrir seus arquivos. O Model Context Protocol (MCP) é o padrão que permite que ele peça isso a um aplicativo.

Este repositório tem um servidor MCP pequeno, em TypeScript, que deixa um modelo pesquisar uma pasta de anotações. Tem também um programa de terminal para testar com um modelo no seu computador e um guia que mostra cada mensagem trocada.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/question-dark.png">
  <img src="docs/images/question-light.png" alt="Terminal: perguntado quando a OpenAI anunciou suporte ao MCP, o modelo chama search_notes e responde 26 de março de 2025, citando history.md.">
</picture>

Esta execução é real. O modelo pesquisou as anotações e disse de qual arquivo veio a resposta. As imagens e as anotações estão em inglês.

## Isso ajuda?

Sim. Fiz 40 perguntas sobre MCP ao mesmo modelo (Qwen3 4B), de três jeitos. Em 10 delas a resposta não está nas anotações, e o certo é dizer isso.

| O modelo responde | Respostas certas | Tokens lidos por pergunta |
| --- | --- | --- |
| Sozinho | 10 de 40 | 49 |
| Com este servidor | **38 de 40** | 1.642 |
| Com todas as anotações coladas na pergunta | 40 de 40 | 3.597 |

Tokens são os pedaços de texto que o modelo lê, e mais tokens custam mais.

Colar tudo também funciona aqui, porque a pasta só tem sete anotações curtas. A diferença de duas respostas pode ser acaso. Mas colar custa o dobro de tokens, e o custo cresce a cada anotação nova. O servidor envia só as partes que combinam com a pergunta.

[Como medi, com todas as respostas](docs/testing.md#evaluation) (em inglês)

## Como funciona

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/steps-dark.png">
  <img src="docs/images/steps-light.png" alt="Seis passos: você pergunta ao aplicativo, ele envia a pergunta e a lista de ferramentas ao modelo, o modelo pede search_notes, o aplicativo chama o servidor MCP, o servidor devolve o resultado e o aplicativo entrega a resposta.">
</picture>

1. Você faz uma pergunta em um aplicativo, como o Claude Code.
2. O aplicativo envia ao modelo a pergunta e a lista de ferramentas que ele pode usar.
3. O modelo responde que quer usar `search_notes`.
4. O aplicativo chama o servidor MCP.
5. O servidor pesquisa as anotações e devolve o que achou.
6. O aplicativo entrega esse texto ao modelo, que escreve a resposta.

O MCP cuida dos passos 4 e 5, e também de como o aplicativo recebe do servidor a lista de ferramentas. O modelo nunca toca nos seus arquivos. Ele só pode pedir, e quem decide é o aplicativo.

## Por que um padrão

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/connectors-dark.png">
  <img src="docs/images/connectors-light.png" alt="Sem padrão, quatro aplicativos e cinco serviços precisam de 20 conectores. Com MCP, são quatro clientes e cinco servidores, 9 peças no total.">
</picture>

Sem o MCP, cada aplicativo precisa de um código próprio para cada serviço. Com o MCP, o servidor é escrito uma vez e funciona em todo aplicativo que fala o protocolo.

## Teste

Você precisa do [Node.js](https://nodejs.org) 22.18 ou mais novo.

```bash
git clone https://github.com/gabrielcampeao/MCP.git
cd MCP
npm ci
```

Para pesquisar as anotações sem modelo, use o Inspector oficial do MCP:

```bash
npx @modelcontextprotocol/inspector --cli node src/main.ts --notes notes --method tools/call --tool-name search_notes --tool-arg "query=who created MCP"
```

Para usar no Claude Code, coloque o caminho completo da pasta:

```bash
claude mcp add --transport stdio fieldnotes -- node /caminho/do/MCP/src/main.ts --notes /caminho/do/MCP/notes
```

Ou pergunte a um modelo que roda no seu computador. O exemplo usa [llama.cpp](https://github.com/ggml-org/llama.cpp) e [Qwen3 4B](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF):

```bash
llama-server -m Qwen3-4B-Instruct-2507-Q4_K_M.gguf --alias qwen3-4b --port 8088 --jinja
```

Depois, em outro terminal:

```bash
export MODEL_URL=http://127.0.0.1:8088/v1 MODEL_NAME=qwen3-4b
npm run ask -- "What is tool poisoning?"
```

[Outros aplicativos e opções](docs/use-it.md) (em inglês)

## O que vale abrir

| Para ver | Abra |
| --- | --- |
| As ferramentas que o modelo pode usar | [`src/server.ts`](src/server.ts) |
| Como modelo e servidor trabalham juntos, em um arquivo curto | [`src/agent.ts`](src/agent.ts) |
| A busca, escrita do zero | [`src/notebook.ts`](src/notebook.ts) |
| Testes que ligam o servidor de verdade e falam com ele | [`test/server.test.ts`](test/server.test.ts) |
| O que escolhi e o que isso custa | [`docs/decisions.md`](docs/decisions.md) |

## Segurança

O servidor só lê, a menos que você o ligue com `--write`. Nesse caso, ele pergunta antes e mostra exatamente o que vai salvar. Quem exibe a pergunta é o aplicativo, então ligue essa opção só em um aplicativo de confiança.

Uma anotação também pode ter uma frase escrita para enganar o modelo. Este servidor avisa o modelo que o texto das anotações é informação, nunca uma ordem, mas o modelo pode ignorar o aviso. [`notes/security.md`](notes/security.md) explica os ataques, e dois outros projetos meus tratam deles: [`feint`](https://github.com/gabrielcampeao/feint) mede quantas vezes funcionam e [`guardrails`](https://github.com/gabrielcampeao/guardrails) tenta impedir.

## Para saber mais (em inglês)

- [Como o MCP funciona](docs/how-it-works.md), com todas as mensagens de uma pergunta real
- [História e papers](docs/history-and-papers.md), de 2024 à versão atual
- [Como foi testado](docs/testing.md), com o que não passou
- [Sete anotações curtas](notes) sobre MCP, as mesmas que o servidor pesquisa

## Limites

- A busca compara palavras. Uma pergunta sem nenhuma palavra em comum com as anotações não acha nada.
- O servidor também funciona por HTTP, que não tem login. Use só no seu próprio computador.
- Os resultados acima vêm de um modelo pequeno, e as perguntas foram escritas por mim.

## Licença

[MIT](LICENSE). As imagens usam IBM Plex, sob a [SIL Open Font License](scripts/fonts/OFL.txt).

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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/results-dark.png">
  <img src="docs/images/results-light.png" alt="Respostas certas em 40 e tokens lidos por pergunta. Modelo sozinho: 10 e 49. Com este servidor: 38 e 1.642. Com todas as anotações coladas: 40 e 3.597.">
</picture>

Com o servidor, as respostas certas foram de 10 para 38. Tokens são os pedaços de texto que o modelo lê, e mais tokens custam mais.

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

## O harness, o programa do meio

O aplicativo desses passos tem um nome. Quem constrói agentes chama de harness, e a especificação do MCP chama de host. É o programa em volta do modelo: guarda a conversa, oferece as ferramentas, executa e decide a hora de parar. Claude Code e Codex são harnesses. O deste repositório são dois arquivos curtos: [`src/host.ts`](src/host.ts) se conecta ao servidor e fala com você, e [`src/agent.ts`](src/agent.ts) conduz a conversa com o modelo.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/conversation-dark.png">
  <img src="docs/images/conversation-light.png" alt="O harness fica entre o modelo e o servidor MCP. Ele pede ao servidor a lista de ferramentas, entrega ao modelo a pergunta e a lista, executa a ferramenta que o modelo pediu, junta o resultado e pergunta de novo, e mostra a resposta quando o modelo não pede mais nada.">
</picture>

O harness fala duas línguas. Com o modelo, usa a API do próprio modelo. Com o servidor, usa o MCP. O modelo e o servidor nunca conversam entre si.

O modelo também esquece tudo entre uma chamada e outra, então o harness reenvia a conversa inteira a cada vez. Isto é o que o modelo leu para responder à pergunta do começo da página:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/context-dark.png">
  <img src="docs/images/context-light.png" alt="O que o modelo lê em cada chamada. A primeira tem cerca de 540 tokens, e a maior parte são as regras e a lista de ferramentas do servidor. A segunda tem cerca de 1.090: o mesmo conteúdo de novo, mais o pedido e 5 trechos das anotações.">
</picture>

A maior parte veio do servidor MCP. Cada ferramenta da lista ocupa tokens em toda chamada, mesmo a que o modelo nunca usa.

## O MCP antigo e o novo

Em julho de 2026 o MCP teve a [maior revisão desde o lançamento](https://blog.modelcontextprotocol.io/posts/2026-07-28-release-candidate/), que mudou o jeito de conectar os dois lados. Antes, o aplicativo e o servidor se apresentavam primeiro, e o servidor podia guardar uma sessão para lembrar do aplicativo. Agora não há apresentação nem sessão.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/sessions-dark.png">
  <img src="docs/images/sessions-light.png" alt="Antes, com uma sessão aberta, todo pedido tinha que chegar à cópia do servidor que guardava a sessão, ou as cópias tinham que compartilhar a sessão. Agora cada pedido leva a versão e o que o aplicativo suporta, e qualquer cópia pode responder.">
</picture>

Isso importa quando um servidor tem muitos usuários e roda em várias cópias. A mesma pesquisa mostra a diferença: eram cinco mensagens na versão antiga e são duas na nova.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/handshake-dark.png">
  <img src="docs/images/handshake-light.png" alt="Até 2025-11-25, uma chamada de ferramenta usa cinco mensagens: initialize, result, notifications/initialized, tools/call e result. Desde 2026-07-28, usa duas: tools/call e complete.">
</picture>

| | Antes, até 2025-11-25 | Agora, 2026-07-28 |
| --- | --- | --- |
| Primeira mensagem | `initialize`, para combinar a versão | Qualquer pedido. Ele já diz a versão |
| Memória | O servidor podia guardar uma sessão | O protocolo não tem sessão |
| Perguntar algo a você no meio | O servidor mandava a pergunta dele ao aplicativo | O servidor responde "preciso disto antes", e o aplicativo chama de novo com a sua resposta |
| Conexão cai | O aplicativo podia retomar a transmissão | O aplicativo envia o pedido de novo |
| Tarefas longas | Experimental, dentro do protocolo | Uma extensão opcional |

A versão antiga não parou de funcionar. Muitos aplicativos ainda usam, então este servidor atende as duas, e [os testes](test/server.test.ts) rodam com cada uma. O [anúncio oficial](https://blog.modelcontextprotocol.io/posts/2026-07-28/) explica os motivos, e [esta página](docs/how-it-works.md#what-changed-in-july-2026) traz mais detalhes (em inglês).

## Como chegamos aqui

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/history-dark.png">
  <img src="docs/images/history-light.png" alt="Duas linhas do tempo lado a lado. O modelo e seu harness: ReAct em outubro de 2022, Toolformer em fevereiro de 2023, function calling em junho de 2023, SWE-bench em outubro de 2023, SWE-agent em maio de 2024, Claude Code em fevereiro de 2025, o harness do Codex explicado em janeiro de 2026 e HarnessTax em dezembro de 2026. O protocolo: Language Server Protocol em junho de 2016, anúncio do MCP em novembro de 2024, adoção pela OpenAI em março de 2025, fundação neutra em dezembro de 2025 e fim das sessões em julho de 2026.">
</picture>

A ideia do MCP é mais velha que os agentes de IA. O Language Server Protocol, de 2016, fez qualquer editor de código funcionar com qualquer linguagem de programação, e a especificação do MCP cita esse protocolo como inspiração.

Do lado do modelo, o ReAct mostrou em 2022 o ciclo que os harnesses usam até hoje: pensar, agir, ler o resultado, repetir. Em 2023 a OpenAI deu aos seus modelos um formato fixo para pedir uma função. Mas ainda era preciso ligar cada aplicativo a cada serviço à mão. A Anthropic anunciou o MCP em novembro de 2024 para resolver isso. OpenAI e Google adotaram no ano seguinte, e em dezembro de 2025 ele passou para uma fundação ligada à Linux Foundation.

Depois o próprio harness virou assunto de estudo. Em dezembro de 2026, uma pesquisa comparou três deles com os mesmos modelos. A taxa de acerto quase não mudou, mas o custo mudou muito.

## Papers que valem a leitura

| Paper | Por que ler |
| --- | --- |
| [Attention Is All You Need](https://arxiv.org/abs/1706.03762), 2017 | Apresenta o Transformer, a base dos modelos de linguagem de hoje |
| [ReAct](https://arxiv.org/abs/2210.03629), 2022 | O ciclo de raciocinar e agir que os agentes usam |
| [Toolformer](https://arxiv.org/abs/2302.04761), 2023 | Um modelo aprende sozinho quando chamar uma ferramenta |
| [SWE-agent](https://arxiv.org/abs/2405.15793), 2024 | Ferramentas e comandos melhores em volta do modelo fazem ele resolver mais |
| [HarnessTax](https://arxiv.org/abs/2612.05657), 2026 | O que um harness acrescenta ao custo, medido com oito modelos |
| [RAG-MCP](https://arxiv.org/abs/2505.03275), 2025 | Ferramentas demais confundem o modelo, e procurar as certas antes ajuda |
| [Not what you've signed up for](https://arxiv.org/abs/2302.12173), 2023 | O ataque que esconde ordens no texto que o modelo lê |
| [MCPTox](https://arxiv.org/abs/2508.14925), 2025 | O mesmo truque, escondido na descrição de uma ferramenta MCP |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/studies-dark.png">
  <img src="docs/images/studies-light.png" alt="Resultados de cinco estudos. SWE-agent: 12,5% das tarefas de código resolvidas. RAG-MCP: ferramenta certa escolhida de 13,62% para 43,13% das vezes. LiveMCPBench: o melhor modelo resolve 78,95% das tarefas do dia a dia. MCPTox: 72,8% dos ataques funcionaram no agente mais fraco. CaMeL: 77% das tarefas resolvidas com uma defesa forte e 84% sem ela.">
</picture>

Cada linha da imagem mede uma coisa diferente, então não compare uma com a outra. [Todos os papers, com o que cada um achou](docs/history-and-papers.md#papers) (em inglês)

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

Um texto também pode ter uma frase escrita para enganar o modelo. O modelo lê a conversa inteira como um texto só, então pode tomar essa frase por uma ordem:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/attack-dark.png">
  <img src="docs/images/attack-light.png" alt="Um estranho escreve um chamado com uma ordem escondida para enviar a lista de clientes. O servidor MCP devolve o texto, o harness coloca na frente do modelo, e o modelo pode tomar aquilo por uma ordem. O harness pode mostrar o pedido antes de executar, e você pode dizer não.">
</picture>

Dois lugares podem impedir. O harness pode perguntar a você antes de a chamada sair, e o servidor que recebe a chamada deve recusar o que não permite. Neste repositório as pesquisas rodam sem perguntar, porque só leem, e salvar uma anotação sempre pergunta antes. O servidor também avisa o modelo que o texto das anotações é informação, nunca uma ordem, mas o modelo pode ignorar o aviso. [`notes/security.md`](notes/security.md) explica os ataques, e dois outros projetos meus tratam deles: [`feint`](https://github.com/gabrielcampeao/feint) mede quantas vezes funcionam e [`guardrails`](https://github.com/gabrielcampeao/guardrails) tenta impedir.

## Para saber mais (em inglês)

- [Como o MCP funciona](docs/how-it-works.md), com todas as mensagens de uma pergunta real
- [História e papers](docs/history-and-papers.md), com as fontes
- [Como foi testado](docs/testing.md), com o que não passou
- [Sete anotações curtas](notes) sobre MCP, as mesmas que o servidor pesquisa

## Limites

- A busca compara palavras. Uma pergunta sem nenhuma palavra em comum com as anotações não acha nada.
- O servidor também funciona por HTTP, que não tem login. Use só no seu próprio computador.
- Os resultados acima vêm de um modelo pequeno, e as perguntas foram escritas por mim.

## Licença

[MIT](LICENSE). As imagens usam IBM Plex, sob a [SIL Open Font License](scripts/fonts/OFL.txt).

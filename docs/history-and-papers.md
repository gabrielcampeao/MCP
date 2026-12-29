# History and papers

## How we got here

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/history-dark.png">
  <img src="images/history-light.png" alt="Two timelines side by side. The model and its harness: ReAct in October 2022, Toolformer in February 2023, function calling in June 2023, SWE-bench in October 2023, SWE-agent in May 2024, Claude Code in February 2025, the Codex harness explained in January 2026 and HarnessTax in December 2026. The protocol: the Language Server Protocol in June 2016, MCP announced in November 2024, OpenAI adopts it in March 2025, a neutral home in December 2025 and no more sessions in July 2026.">
</picture>

## The harness

- October 2022: [ReAct](https://arxiv.org/abs/2210.03629) alternates reasoning and actions, and each result goes back to the model. This is the loop of [`src/host/agent.ts`](../src/host/agent.ts).
- June 2023: OpenAI launches [function calling](https://openai.com/index/function-calling-and-other-api-updates/). The developer describes functions and the model answers with a JSON object that has the arguments.
- October 2023: [SWE-bench](https://arxiv.org/abs/2310.06770) turns 2,294 real GitHub issues into a test. The best model solves 1.96%.
- May 2024: [SWE-agent](https://arxiv.org/abs/2405.15793) gives the model commands made for it to read, edit and test code, and reaches 12.5% on the same benchmark. The two papers use different models, so the tools do not explain the whole gap.
- February 2025: Anthropic shows [Claude Code](https://www.anthropic.com/news/claude-3-7-sonnet), an agent for the terminal, as a research preview.
- November 2025: Anthropic writes about [harnesses for agents that work for hours](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents).
- January 2026: OpenAI explains [the loop inside Codex](https://openai.com/index/unrolling-the-codex-agent-loop/) and how MCP tools enter it.
- December 2026: [HarnessTax](https://arxiv.org/abs/2612.05657) measures what the harness changes. It is mostly the cost.

## The protocol

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/timeline-dark.png">
  <img src="images/timeline-light.png" alt="Timeline from November 2024 to July 2026 with the five revisions of the specification and the adoption by OpenAI, Google and the Linux Foundation.">
</picture>

MCP takes some inspiration from the Language Server Protocol, as [its specification](https://modelcontextprotocol.io/specification/2026-07-28) says. Microsoft, Red Hat and Codenvy [announced their work on it](https://code.visualstudio.com/blogs/2016/06/27/common-language-protocol) in June 2016. An editor that speaks it works with every language that has a server, and MCP does the same for AI applications and tools.

David Soria Parra and Justin Spahr-Summers created MCP at Anthropic, which [announced it](https://www.anthropic.com/news/model-context-protocol) on November 25, 2024. [OpenAI](https://techcrunch.com/2025/03/26/openai-adopts-rival-anthropics-standard-for-connecting-ai-models-to-data/) and [Google](https://techcrunch.com/2025/04/09/google-says-itll-embrace-anthropics-standard-for-connecting-ai-models-to-data/) adopted it within five months. In December 2025 Anthropic [donated it](https://blog.modelcontextprotocol.io/posts/2025-12-09-mcp-joins-agentic-ai-foundation/) to the Agentic AI Foundation, a fund under the Linux Foundation. The announcement counted more than 97 million SDK downloads a month and 10,000 active servers. When the July 2026 revision came out, the maintainers counted [close to half a billion downloads a month](https://blog.modelcontextprotocol.io/posts/2026-07-28/) for the main SDKs.

| Revision   | What it brought                                                         |
| ---------- | ----------------------------------------------------------------------- |
| 2024-11-05 | Tools, resources and prompts, over stdio or HTTP with SSE               |
| 2025-03-26 | Authorization based on OAuth 2.1, Streamable HTTP, tool annotations     |
| 2025-06-18 | Structured tool output, elicitation, resource links                     |
| 2025-11-25 | Elicitation through a web page, experimental tasks                      |
| 2026-07-28 | No handshake and no session. Sampling, roots and logging are deprecated |

[`notes/history.md`](../notes/history.md) tells the longer version.

## Papers

The numbers come from the abstract of each paper. [`notes/papers.md`](../notes/papers.md) lists the 13 that the server can search.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/studies-dark.png">
  <img src="images/studies-light.png" alt="Results of five studies. SWE-agent: 12.5% of coding tasks solved. RAG-MCP: right tool chosen from 13.62% to 43.13% of the time. LiveMCPBench: the best model solves 78.95% of everyday tasks. MCPTox: 72.8% of attacks worked on the weakest agent. CaMeL: 77% of tasks solved with a strong defense and 84% without it.">
</picture>

### Models and the harness

| Paper                                                                           | What it shows                                                                                                                                   |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| [Attention Is All You Need](https://arxiv.org/abs/1706.03762), 2017             | Introduces the Transformer and beats the best translation systems of the time                                                                   |
| [Chain of thought](https://arxiv.org/abs/2201.11903), 2022                      | A few worked examples in the prompt make large models reason step by step and solve more problems                                               |
| [ReAct](https://arxiv.org/abs/2210.03629), 2022                                 | Models that alternate reasoning and actions beat imitation and reinforcement learning on two decision benchmarks                                |
| [Toolformer](https://arxiv.org/abs/2302.04761), 2023                            | A model can learn by itself when to call an API                                                                                                 |
| [Gorilla](https://arxiv.org/abs/2305.15334), 2023                               | A model trained to write API calls does it better than GPT-4                                                                                    |
| [SWE-bench](https://arxiv.org/abs/2310.06770), 2023                             | 2,294 real GitHub issues, of which the best model solved 1.96%                                                                                  |
| [SWE-agent](https://arxiv.org/abs/2405.15793), 2024                             | Commands designed for a model help it work with code. It solves 12.5% of SWE-bench                                                              |
| [τ-bench](https://arxiv.org/abs/2406.12045), 2024                               | Agents that talk to a customer and follow rules solve less than half of the tasks, and are inconsistent when they repeat one                    |
| [Meta-Harness](https://arxiv.org/abs/2603.28052), 2026                          | An agent rewrites the harness code and beats the best harnesses written by hand on a coding benchmark                                           |
| [Portable specification of the harness](https://arxiv.org/abs/2610.40917), 2026 | The word has no settled definition. The authors split the harness into eight parts                                                              |
| [HarnessTax](https://arxiv.org/abs/2612.05657), 2026                            | Eight models in Claude Code, Codex and Pi. The success rate rarely changes. The cost does: in one test Claude Code cost 2.1 times as much as Pi |

### MCP and its risks

| Paper                                                                        | What it shows                                                                                                         |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [Not what you've signed up for](https://arxiv.org/abs/2302.12173), 2023      | Introduces indirect prompt injection                                                                                  |
| [CaMeL](https://arxiv.org/abs/2503.18813), 2025                              | Separating the plan from the data solves 77% of the tasks with provable security, against 84% with no defense         |
| [MCP landscape and security threats](https://arxiv.org/abs/2503.23278), 2025 | Follows a server from creation to maintenance and describes 16 threats                                                |
| [MCP Safety Audit](https://arxiv.org/abs/2504.03767), 2025                   | Leading models can be led to run malicious code and steal credentials through MCP tools                               |
| [RAG-MCP](https://arxiv.org/abs/2505.03275), 2025                            | Searching for the right tools first raises the accuracy of the choice from 13.62% to 43.13%                           |
| [Survey of agent protocols](https://arxiv.org/abs/2505.02279), 2025          | Compares MCP with ACP, A2A and ANP                                                                                    |
| [MCP at first glance](https://arxiv.org/abs/2506.13538), 2025                | Of 1,899 open source servers, 7.2% have common vulnerabilities and 5.5% show tool poisoning                           |
| [LiveMCPBench](https://arxiv.org/abs/2508.01780), 2025                       | The best model solves 78.95% of 95 everyday tasks. Most models solve 30 to 50%                                        |
| [MCPTox](https://arxiv.org/abs/2508.14925), 2025                             | The most vulnerable of 20 agents obeys 72.8% of the poisoned tool descriptions                                        |
| [MCP-Bench](https://arxiv.org/abs/2508.20453), 2025                          | Tests 20 models with 28 live servers and 250 tools                                                                    |
| [Tool poisoning in agent frameworks](https://arxiv.org/abs/2611.03555), 2026 | 22.9% of the attacks worked across 12 frameworks and 18 models. Resistance depends on the model, not on the framework |

### The search in this server

| Paper                                                                               | What it shows                                                                                                                                                        |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Reciprocal rank fusion](https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf), 2009 | Joining several rankings by position gives better results than any one of them. My first version did this                                                            |
| [Dense passage retrieval](https://arxiv.org/abs/2004.04906), 2020                   | A search by meaning finds the right passage in the first 20 more often than BM25, by 9 to 19 points. Each passage goes with the title of its page, as in this server |
| [BEIR](https://arxiv.org/abs/2104.08663), 2021                                      | 10 search systems on 18 collections. The search by words, BM25, is hard to beat: the systems that did better cost much more to run                                   |
| [Fusion functions for hybrid retrieval](https://arxiv.org/abs/2210.11934), 2022     | Adding the scores of the two searches works better than joining them by position. The server does this now                                                           |
| [Qwen3 Embedding](https://arxiv.org/abs/2506.05176), 2025                           | The family of the model I used to search by meaning, in three sizes. I used the smallest, with 0.6 billion parameters                                                |

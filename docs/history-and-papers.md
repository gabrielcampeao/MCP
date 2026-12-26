# History and papers

## History

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/timeline-dark.png">
  <img src="images/timeline-light.png" alt="Timeline from November 2024 to July 2026 with the five revisions of the specification and the adoption by OpenAI, Google and the Linux Foundation.">
</picture>

David Soria Parra and Justin Spahr-Summers created MCP at Anthropic, which [announced it](https://www.anthropic.com/news/model-context-protocol) on November 25, 2024. [OpenAI](https://techcrunch.com/2025/03/26/openai-adopts-rival-anthropics-standard-for-connecting-ai-models-to-data/) and [Google](https://techcrunch.com/2025/04/09/google-says-itll-embrace-anthropics-standard-for-connecting-ai-models-to-data/) adopted it within five months. In December 2025 Anthropic [donated it](https://blog.modelcontextprotocol.io/posts/2025-12-09-mcp-joins-agentic-ai-foundation/) to the Agentic AI Foundation, a fund under the Linux Foundation. The announcement counted more than 97 million SDK downloads a month and 10,000 active servers.

| Revision | What it brought |
| --- | --- |
| 2024-11-05 | Tools, resources and prompts, over stdio or HTTP with SSE |
| 2025-03-26 | Authorization based on OAuth 2.1, Streamable HTTP, tool annotations |
| 2025-06-18 | Structured tool output, elicitation, resource links |
| 2025-11-25 | Elicitation through a web page, experimental tasks |
| 2026-07-28 | No handshake and no session. Sampling, roots and logging are deprecated |

[`notes/history.md`](../notes/history.md) tells the longer version.

## Papers

The numbers come from the abstract of each paper. [`notes/papers.md`](../notes/papers.md) has the full list of 13.

| Paper | What it shows |
| --- | --- |
| [ReAct](https://arxiv.org/abs/2210.03629), 2022 | Models that alternate reasoning and actions beat imitation and reinforcement learning on two decision benchmarks |
| [Toolformer](https://arxiv.org/abs/2302.04761), 2023 | A model can learn by itself when to call an API |
| [Not what you've signed up for](https://arxiv.org/abs/2302.12173), 2023 | Introduces indirect prompt injection |
| [MCP landscape and security threats](https://arxiv.org/abs/2503.23278), 2025 | Follows a server from creation to maintenance and describes 16 threats |
| [RAG-MCP](https://arxiv.org/abs/2505.03275), 2025 | Searching for the right tools first raises the accuracy of the choice from 13.62% to 43.13% |
| [LiveMCPBench](https://arxiv.org/abs/2508.01780), 2025 | The best model solves 78.95% of 95 everyday tasks. Most models solve 30 to 50% |
| [MCPTox](https://arxiv.org/abs/2508.14925), 2025 | The most vulnerable of 20 agents obeys 72.8% of the poisoned tool descriptions |
| [CaMeL](https://arxiv.org/abs/2503.18813), 2025 | Separating the plan from the data solves 77% of the tasks with provable security, against 84% with no defense |

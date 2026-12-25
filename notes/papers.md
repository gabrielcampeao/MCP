# Papers

Every number here comes from the abstract of the paper.

## Before the protocol

- ReAct (Yao et al., 2022): a model that alternates reasoning and actions beats imitation and reinforcement learning by 34 and 10 points of success rate on two decision benchmarks. https://arxiv.org/abs/2210.03629
- Toolformer (Schick et al., 2023): a model learns by itself when to call an API and what to send. https://arxiv.org/abs/2302.04761
- Not what you've signed up for (Greshake et al., 2023): introduces indirect prompt injection, where the attack is inside the data the model reads. https://arxiv.org/abs/2302.12173

## Overviews

- MCP landscape and security threats (Hou et al., 2025): follows a server from creation to maintenance and describes 16 threats. https://arxiv.org/abs/2503.23278
- Survey of agent protocols (Ehtesham et al., 2025): compares MCP with ACP, A2A and ANP. https://arxiv.org/abs/2505.02279

## How well models use it

- MCP-Bench (Wang et al., 2025): 20 models, 28 live servers and 250 tools. https://arxiv.org/abs/2508.20453
- LiveMCPBench (Mo et al., 2025): 95 everyday tasks over 527 tools. The best model solved 78.95% and most solved 30 to 50%. Nearly half of the failures came from not finding the right tool. https://arxiv.org/abs/2508.01780
- RAG-MCP (Gan and Sun, 2025): searching for the right tools first, in place of listing all of them, raised the accuracy of the choice from 13.62% to 43.13%. https://arxiv.org/abs/2505.03275

## How it is attacked and defended

- MCP Safety Audit (Radosevich and Halloran, 2025): leading models can be led to run malicious code and steal credentials through MCP tools. https://arxiv.org/abs/2504.03767
- MCP at first glance (Hasan et al., 2025): of 1,899 open source servers, 7.2% have common vulnerabilities and 5.5% show tool poisoning. https://arxiv.org/abs/2506.13538
- MCPTox (Wang et al., 2025): 1,348 poisoned descriptions against 20 agents. The worst case obeyed 72.8%, and more capable models were often easier to fool. https://arxiv.org/abs/2508.14925
- MCP Tool Poisoning in Agentic AI Frameworks (Shaikh and Montaruli, 2026): 12 frameworks and 18 models, with an overall attack success of 22.9%. Resistance depends on the model, not on the framework. https://arxiv.org/abs/2611.03555
- CaMeL (Debenedetti et al., 2025): separates the plan from the data it handles and solves 77% of the tasks with provable security, against 84% without the defense. https://arxiv.org/abs/2503.18813

# Decisions

What I chose, why, and what it costs.

| Decision | Why | Cost |
| --- | --- | --- |
| Search by words (BM25) unless you ask for more | No model to download, no index to keep, and the reason for each result is visible | A question that shares no word with the note finds nothing |
| Search by meaning is an option, with any model behind an OpenAI compatible address | It finds notes written in other words or in another language, and the server is not tied to one vendor | A second model has to run. On my graphics card, a GTX 1050 Ti, it took 11 minutes to read the 116 pages of the MCP documentation the first time |
| Add the two scores, 20% words and 80% meaning, both on a scale from 0 to 1 | The first version joined the lists by position, and that [lost good results](testing.md#what-i-changed-after-the-first-run). With this weight, a sum beat that method on the nine collections of [Bruch and others](https://arxiv.org/abs/2210.11934) | The weight is fixed. Other notes may do better with a different one, and so may a model that gives every text almost the same score |
| If the second model fails or takes more than 20 seconds, search by words and say so | You get an answer while the notes are still being read, and the model knows that the search was partial | The first questions about a big folder get the simpler search |
| Keep the vectors in a cache outside the notes, without the text | The next start is quick, because only new or changed sections go to the model | The cache only grows, and a vector can reveal part of the text it came from. Delete the folder to erase it |
| Read the folder again on every call | An edited note is found at once, with no cache to go stale | Each search reads every file. On my computer a search took about 55 ms with 1,000 notes of 300 words, and about 570 ms with 10,000 |
| Return sections, not whole notes, and cut them in pieces of up to 2,000 characters | The model reads less text and can say where the answer came from | A fact spread over several sections needs more than one call |
| Put the title of the note in front of each piece | A section called "Delivery modes" does not say what is delivered. The title does, to the search and to the model | A few more tokens for each result. A title written to trick the model also comes with every piece of that note |
| A search returns at most ten pieces, and `read_note` at most 20,000 characters at a time | One call cannot fill the context of the model | The model has to ask again for the rest |
| Two tools by default, and `--write` for the third | A server that cannot write cannot be tricked into writing | The person has to turn it on |
| Show the exact text before saving | People should approve what will be written, not a summary of it | A long note is a long question |
| No writing over HTTP | The HTTP endpoint has no login | To write, use stdio |
| Support the current protocol and the older one | Many applications have not moved to revision 2026-07-28 | The tests run twice |
| Check in code that the model looked before it answered | With instructions alone, a 4B model searched for only 2 or 3 of 6 questions | Sometimes one extra call to the model |
| TypeScript that Node runs directly | No build step and nothing generated in the repository | Needs Node 22.18 or later |

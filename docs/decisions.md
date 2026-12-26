# Decisions

What I chose, why, and what it costs.

| Decision | Why | Cost |
| --- | --- | --- |
| Search by words (BM25) unless you ask for more | No model to download, no index to keep, and the reason for each result is visible | A question that shares no word with the note finds nothing |
| Search by meaning is an option, with any model behind an OpenAI compatible address | It finds notes written in other words or in another language, and the server is not tied to one vendor | A second model has to run. On my graphics card, a GTX 1050 Ti, it took 9 minutes to read the 116 pages of the MCP documentation the first time |
| Merge the two rankings by position, with [reciprocal rank fusion](https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf) | The two searches score on different scales, so the scores cannot be added. Positions can. The constant is the 60 of the paper | The score in the result says only the order, not how good the match is |
| If the second model fails or takes more than 20 seconds, search by words and say so | You get an answer while the notes are still being read, and the model knows that the search was partial | The first questions about a big folder get the simpler search |
| Keep the vectors in a cache outside the notes, without the text | The next start is quick, because only new or changed sections go to the model | The cache only grows, and a vector can reveal part of the text it came from. Delete the folder to erase it |
| Read the folder again on every call | An edited note is found at once, with no cache to go stale | Each search reads every file. On my computer a search took about 50 ms with 1,000 notes of 300 words, and about 400 ms with 10,000 |
| Return sections, not whole notes | The model reads less text and can say where the answer came from | A fact spread over several sections needs more than one call |
| `read_note` hands over at most 20,000 characters at a time | One long file cannot fill the context of the model in a single call | The model has to ask again for the rest |
| Two tools by default, and `--write` for the third | A server that cannot write cannot be tricked into writing | The person has to turn it on |
| Show the exact text before saving | People should approve what will be written, not a summary of it | A long note is a long question |
| No writing over HTTP | The HTTP endpoint has no login | To write, use stdio |
| Support the current protocol and the older one | Many applications have not moved to revision 2026-07-28 | The tests run twice |
| Check in code that the model looked before it answered | With instructions alone, a 4B model searched for only 2 or 3 of 6 questions | Sometimes one extra call to the model |
| TypeScript that Node runs directly | No build step and nothing generated in the repository | Needs Node 22.18 or later |

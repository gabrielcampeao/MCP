# Decisions

What I chose, why, and what it costs.

| Decision | Why | Cost |
| --- | --- | --- |
| Search by words (BM25) unless you ask for more | No model to download, no index to keep, and the reason for each result is visible | A question that shares no word with the note finds nothing |
| Search by meaning is an option, with any model behind an OpenAI compatible address | It finds notes written in other words or in another language, and the server is not tied to one vendor | A second model has to run. On my graphics card, a GTX 1050 Ti, it took about 10 minutes to read the 116 pages of the MCP documentation the first time. If the model is on another computer, every note goes there |
| Add the two scores, 20% words and 80% meaning | The first version joined the lists by position, and that [lost good results](testing.md#what-i-changed-after-the-first-run). The weight comes from [Bruch and others](https://arxiv.org/abs/2210.11934), where a sum beat that method on nine collections, though with another scale | The weight is fixed. Other notes may do better with a different one, and so may a model that gives every text almost the same score |
| If the second model fails or takes more than 20 seconds, search by words and say so | You get an answer while the notes are still being read, and the model knows that the search was partial | The first questions about a big folder get the simpler search, and one text that the model refuses is enough to keep it that way |
| Keep the vectors in a cache outside the notes, without the text | The next start is quick, because only new or changed sections go to the model | The cache only grows, and past some 97,000 pieces it is too big to open. A vector can also reveal much of the text it came from. Delete the folder to erase it |
| Read the folder again on every call | An edited note is found at once, with no cache to go stale | Each search reads every file. On my computer a search took about 35 ms with 1,000 notes of 300 words, and about 420 ms with 10,000 |
| Return sections, not whole notes, and cut them in pieces of up to 2,000 characters | The model reads less text and can say where the answer came from | A fact spread over several sections needs more than one call |
| Put the title of the note in front of each piece | A section called "Delivery modes" does not say what is delivered. The title does, to the search and to the model | A few more tokens for each result. A title written to trick the model also comes with every piece of that note, and one full of common words can take every place in a search |
| A search returns at most ten pieces, and `read_note` at most 20,000 characters at a time | One call does not bury the model in text | The model has to ask again for the rest. Resources and the `explain` prompt still hand over the whole note, because there a person chose it |
| Remove the characters that nobody sees, when a note is read and when it is saved | They can carry an order that the model reads and the person does not | The flags of England, Scotland and Wales turn black, and a few rare forms of Chinese characters become the common one |
| Two tools by default, and `--write` for the third | A server that cannot write cannot be tricked into writing | The person has to turn it on |
| Show the exact text before saving | People should approve what will be written, not a summary of it | A long note is a long question |
| No writing over HTTP | The HTTP endpoint has no login | To write, use stdio |
| Support the current protocol and the older one | Many applications have not moved to revision 2026-07-28 | The tests run twice |
| Check in code that the model looked before it answered | With instructions alone, a 4B model searched for only 2 or 3 of 6 questions | Sometimes one extra call to the model |
| TypeScript that Node runs directly | No build step and nothing generated in the repository | Needs Node 22.18 or later |

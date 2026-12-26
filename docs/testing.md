# How it was tested

## Tests

```bash
npm test
npm run check
```

The tests start the real server as a separate process and talk to it over stdio and HTTP, with the current protocol and the older one. One test uses a small local server that returns broken answers, to check what the host says when a model fails. Nothing else is simulated.

Three tests need a model. They run when `MODEL_URL` and `MODEL_NAME` are set and are skipped otherwise.

## Evaluation

The tests say that the code works. They do not say that the server helps a model, so I measured it.

```bash
npm run evaluate
```

The same model, Qwen3 4B, answered [40 questions](../evaluation/notes/questions.json) in three ways. The notes answer 30 of them. For the other 10 the right reply is that the notes do not say.

| Way | Right | 95% interval | Answerable, of 30 | Not answerable, of 10 | Tokens read per question |
| --- | --- | --- | --- | --- | --- |
| Alone | 10 of 40 | 14 to 40% | 2 | 8 | 49 |
| With this server | 38 of 40 | 83 to 99% | 28 | 10 | 1,642 |
| All notes pasted | 40 of 40 | 91 to 100% | 30 | 10 | 3,597 |

The server beats the model alone on 28 questions and never loses to it (exact McNemar test, p < 0.001). Pasting beats the server on 2 questions, which is within chance (p = 0.5).

The server missed two questions. In both the model searched, did not get or did not recognize the right section, and said that the notes do not cover it. It did not make up an answer.

How far to trust this:

- I wrote the questions and the notes. Most questions share words with the notes, which helps a search by words.
- The questions and the marking rules were committed before the first run, and I changed neither after seeing the answers.
- Each question ran once, at temperature 0, on one small model.
- The run used the code of commit `61d8f03`.
- Simple rules in code mark the answers, and I read all 120. The rules are generous. Some answers marked right also make things up, mostly from the model alone: in questions 36 and 37 it takes MCP for something else and makes a claim about that. With the notes pasted, the answer to question 5 says that the number is missing and then quotes it, and the answer to question 38 says that no new revision is planned, which the notes do not say. I left the marks as the rules gave them.
- The rules also file some invented answers of the model alone under "declined". Every answer is in [the results](../evaluation/notes/results.json), so you can judge for yourself.

## Evaluation on the official documentation

The first evaluation has a weak point: I wrote the notes, and seven small notes fit in one prompt. The second one uses text that I did not write and that does not fit, the official MCP documentation at commit `c33716f`. That is 116 pages and 1.6 million characters, without the generated schema page.

Rules, written before the first run:

- 24 facts, each asked three times: with the words of the documentation, in other words, and in Portuguese. 12 more questions have no answer in the documentation. That makes 84.
- The same model answers in three ways: alone, with the search by words, and with the search by words and meaning.
- The marking code is the one of the first evaluation, plus the Portuguese ways of saying "the notes do not say". A run that breaks, for example because the text no longer fits in the model, counts as failed and not as right.
- Each question runs once, at temperature 0. The result is published whatever it says. If I change a question, a rule or the search after the first run, this page will say so.

The search is also measured alone, without a model that answers, on two public collections where people judged which texts are relevant: SciFact and NFCorpus, both from the BEIR benchmark. The measure is nDCG at 10, which rewards the right text near the top.

## Conformance

I also ran the official [conformance suite](https://github.com/modelcontextprotocol/conformance), version 0.2.0. It is written for a demo server that publishes specific tools, such as `test_simple_text`. This server does not publish them, so many scenarios cannot pass here.

| Revision | Checks passed | Checks failed |
| --- | --- | --- |
| 2026-07-28 | 79 | 29 |
| 2025-11-25 | 36 | 23 |

For 2026-07-28, 11 of the 37 scenarios pass completely, among them tool listing, caching, missing resources and protection against DNS rebinding. The failures come from the missing demo tools, resources and prompts. For 2025-11-25, some also come from logging and resource subscriptions, which this server does not offer.

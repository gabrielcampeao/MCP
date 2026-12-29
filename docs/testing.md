# How it was measured

## Evaluation

Code that works is not proof that the server helps a model, so I measured it.

The same model, Qwen3 4B, answered [40 questions](../benchmark/answers/notes/questions.json) in three ways. The notes answer 30 of them. For the other 10 the right reply is that the notes do not say.

| Way              | Right    | 95% interval | Answerable, of 30 | Not answerable, of 10 | Tokens read per question |
| ---------------- | -------- | ------------ | ----------------- | --------------------- | ------------------------ |
| Alone            | 10 of 40 | 14 to 40%    | 2                 | 8                     | 49                       |
| With this server | 38 of 40 | 83 to 99%    | 28                | 10                    | 1,642                    |
| All notes pasted | 40 of 40 | 91 to 100%   | 30                | 10                    | 3,597                    |

The server beats the model alone on 28 questions and never loses to it (exact McNemar test, p < 0.001). Pasting beats the server on 2 questions, which is within chance (p = 0.5).

The server missed two questions. In both the model searched, did not get or did not recognize the right section, and said that the notes do not cover it. It did not make up an answer.

How far to trust this:

- I wrote the questions and the notes. Most questions share words with the notes, which helps a search by words.
- The questions and the marking rules were committed before the first run, and I changed neither after seeing the answers.
- Each question ran once, at temperature 0, on one small model.
- The run used the code of commit `61d8f03`.
- Simple rules in code mark the answers, and I read all 120. The rules are generous. Some answers marked right also make things up, mostly from the model alone: in questions 36 and 37 it takes MCP for something else and makes a claim about that. With the notes pasted, the answer to question 5 says that the number is missing and then quotes it, and the answer to question 38 says that no new revision is planned, which the notes do not say. I left the marks as the rules gave them.
- The rules also file some invented answers of the model alone under "declined". Every answer is in [the results](../benchmark/answers/notes/results.json), so you can judge for yourself.

## Evaluation on the official documentation

The first evaluation has a weak point: I wrote the notes, and seven small notes fit in one prompt. This one uses text that I did not write and that does not fit, the official MCP documentation at commit `c33716f`. That is 116 pages and 1.6 million characters, without the generated schema page.

Rules, written before the first run:

- 24 facts, each asked three times: with the words of the documentation, in other words, and in Portuguese. 12 more questions have no answer in the documentation. That makes 84.
- The same model answers in three ways: alone, with the search by words, and with the search by words and meaning.
- The marking code is the one of the first evaluation, plus the Portuguese ways of saying "the notes do not say". A run that breaks, for example because the text no longer fits in the model, counts as failed and not as right.
- Each question runs once, at temperature 0. The result is published whatever it says. If I change a question, a rule or the search after the first run, this page will say so.

### First run

| Way                         | Same words, of 24 | Other words, of 24 | Portuguese, of 24 | Not in the text, of 12 | Right, of 84 | 95% interval |
| --------------------------- | ----------------- | ------------------ | ----------------- | ---------------------- | ------------ | ------------ |
| Alone                       | 2                 | 1                  | 1                 | 9                      | 13           | 9 to 25%     |
| Search by words             | 22                | 4                  | 5                 | 12                     | 43           | 41 to 62%    |
| Search by words and meaning | 19                | 3                  | 8                 | 12                     | 42           | 40 to 60%    |

The search by words helped a lot when the question used the words of the documentation, and very little when it did not. Adding meaning did not help: it won 5 questions and lost 6 (p = 1). The run used the code of commit `8e97a29`, and every answer is in [the results](../benchmark/answers/docs/results.json).

I read all 252 answers. The rules accepted four that are wrong, because the expected word is there but the answer says something else: question 13 of the model alone, question 47 with the search by words, and question 72 with either search. By hand the totals are 12, 41 and 41.

### What I changed after the first run

Adding meaning should have helped at least the questions in other words, so I looked at the search itself. Three things were wrong:

- The server joined the two lists by the position of each section. That way a section that is first on only one list scores less than one that is thirtieth on both, so the noise of the search by words pushed good results out. Now it adds the two scores, 20% words and 80% meaning.
- The server cut each section at 700 characters, and sometimes the answer was after the cut. Now the server returns whole pieces of up to 2,000 characters.
- Some sections do not say what they are about. "Delivery modes" never names MCP Events. Now each piece starts with the title of its note, as in [DPR](https://arxiv.org/abs/2004.04906).

The weight comes from [Bruch and others](https://arxiv.org/abs/2210.11934), where a sum with that weight beat joining by position on nine collections. The scale is mine. The paper measures each score against the highest one it found, so a question whose words appear almost nowhere still gives some text full marks. Here the words are measured against the highest score the question could reach, and the meaning is the cosine as it is. [The search alone](#the-search-alone) compares the two.

I found these faults with the questions of the first run, so those questions can no longer tell how good the search is. That takes new ones.

### Second run

Rules, written before the run:

- 24 new facts, asked in the same three ways, and 12 new questions with no answer.
- A draw chose the sections. I took the 1,081 sections with at least 300 characters of prose that the first run did not use, sorted them by the SHA-256 of `fieldnotes round 2`, a space and their text, and kept one for each page. The facts come from the first 24 that have one I can check. I skipped four on the way: in one the question would give the answer away, in one the check would be too loose, in one the answer is a single letter, and one has no fact to check.
- The marking code is the same. It was too generous in the first run, so this time I publish two counts: the one of the rules and the one of my reading.
- After this run I do not change the search, whatever the result.

These are the counts of the rules. The count of my reading is not ready yet.

| Way                         | Same words, of 24 | Other words, of 24 | Portuguese, of 24 | Not in the text, of 12 | Right, of 84 | 95% interval |
| --------------------------- | ----------------- | ------------------ | ----------------- | ---------------------- | ------------ | ------------ |
| Alone                       | 2                 | 3                  | 2                 | 11                     | 18           | 14 to 31%    |
| Search by words             | 24                | 4                  | 13                | 11                     | 52           | 51 to 72%    |
| Search by words and meaning | 23                | 7                  | 20                | 11                     | 61           | 62 to 81%    |

This time meaning helped: it won 13 questions and lost 4 (p = 0.049, close to the usual limit of 0.05). Most of the gain is in Portuguese. Questions in other words are still hard, with 7 of 24. Every answer is in [the results](../benchmark/answers/docs-2/results.json).

### The search alone

The search is also measured without a model that answers, in five ways: words, meaning, joined by position, the sum as in the paper, and the sum as in this server.

- On the questions about the documentation, the measure is how often a piece with the answer is among the first five.
- Two public collections have texts that people judged as relevant or not: SciFact and NFCorpus, both from the [BEIR benchmark](https://arxiv.org/abs/2104.08663). There the measure is nDCG at 10, which rewards the right text near the top. Both are among the nine collections of the paper the weight comes from, so they do not test the weight blindly.

### How to repeat it

```bash
cd benchmark
npm ci
npm run download
npm run answers -- docs-2
npm run search
```

`npm run download` gets about 16 MB: the documentation at that commit and the two collections. The last two need the variables of the [search by meaning](use-it.md#search-by-meaning), and the evaluation also needs `MODEL_URL` and `MODEL_NAME`.

I used llama.cpp on a GTX 1050 Ti, a card with 4 GB. Qwen3 4B ran in 4 bits (Q4_K_M) with a window of 12,288 tokens and its cache in 8 bits, and Qwen3 Embedding 0.6B in 8 bits (Q8_0). The two do not fit on the card together, so the embedding model ran on the processor while the other one answered.

## Conformance

I also ran the official [conformance suite](https://github.com/modelcontextprotocol/conformance), version 0.2.0. It is written for a demo server that publishes specific tools, such as `test_simple_text`. This server does not publish them, so many scenarios cannot pass here.

| Revision   | Checks passed | Checks failed |
| ---------- | ------------- | ------------- |
| 2026-07-28 | 79            | 29            |
| 2025-11-25 | 36            | 23            |

For 2026-07-28, 11 of the 37 scenarios pass completely, among them tool listing, caching, missing resources and protection against DNS rebinding. The failures come from the missing demo tools, resources and prompts. For 2025-11-25, some also come from logging and resource subscriptions, which this server does not offer.

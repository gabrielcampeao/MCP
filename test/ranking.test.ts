import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blend, byWords, order, pieces } from '../src/ranking.ts'

const texts = ['the cat sat on the mat', 'a dog and a cat', 'rain in spring']

test('gives points only to texts that share a word, and more to the rare word', () => {
  const scores = byWords('dog cat', texts)
  assert.equal(scores[2], 0)
  assert.ok((scores[1] ?? 0) > (scores[0] ?? 0))
  assert.deepEqual(order(scores), [1, 0])
})

test('returns no points when the query or the folder is empty', () => {
  assert.deepEqual(byWords('?!', texts), [0, 0, 0])
  assert.deepEqual(byWords('cat', []), [])
})

test('a text without words gets zero and not something that is not a number', () => {
  assert.deepEqual(byWords('cat', ['😀']), [0])
})

test('a score is the share of the question that the text covers', () => {
  const [whole = 0] = byWords('cat', ['cat', 'bird'])
  const [part = 0] = byWords('cat unicorn', ['cat', 'bird'])
  assert.ok(whole > 0 && whole < 1)
  assert.ok(part > 0 && part < whole / 2)
})

test('meaning decides unless the words of the question are really there', () => {
  assert.deepEqual(order(blend([0, 0.05], [0.7, 0.4])), [0, 1])
  assert.deepEqual(order(blend([0.1, 0.9], [0.6, 0.6])), [1, 0])
  assert.deepEqual(order(blend([1, 0], [0.2, 0.5])), [1, 0])
})

test('cuts a long text in pieces that say where they belong and loses nothing', () => {
  const straw = Array.from({ length: 1_500 }, (_, index) => `straw${index}`)
  const [first = '', ...rest] = pieces(`## Barn\n\n${straw.join(' ')}`, 'Haystack', 'Barn')
  assert.match(first, /^Haystack\n\n## Barn\n\nstraw0 /)
  assert.ok(rest.length > 5 && rest.every(piece => /^Haystack\n\nBarn\n\nstraw\d+ /.test(piece) && piece.length < 2_050))
  assert.deepEqual([first, ...rest].flatMap(piece => piece.match(/straw\d+/g)), straw)
})

test('neither a very long word nor blank lines leave a piece without text', () => {
  const long = pieces(`## Key\n\n${'A'.repeat(3_000)}`, 'Doc', 'Key')
  assert.ok(long.length === 2 && long.every(piece => piece.includes('AAA')))
  assert.deepEqual(pieces(`first${'\n'.repeat(6_000)}last`, 'Doc'), ['Doc\n\nfirst', 'Doc\n\nlast'])
  assert.deepEqual(pieces('no title'), ['no title'])
})

test('never cuts an emoji in half', () => {
  const cut = pieces(`a${'😀'.repeat(3_000)}`)
  assert.ok(cut.length > 1 && cut.every(piece => piece.isWellFormed()))
})

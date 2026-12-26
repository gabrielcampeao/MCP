import assert from 'node:assert/strict'
import { test } from 'node:test'
import { byWords, merge, order, words } from '../src/ranking.ts'

const entries = ['the cat sat on the mat', 'a dog and a cat', 'rain in spring'].map(text => ({ terms: words(text) }))

test('gives points only to texts that share a word, and more to the rare word', () => {
  const scores = byWords('dog cat', entries)
  assert.equal(scores[2], 0)
  assert.ok((scores[1] ?? 0) > (scores[0] ?? 0))
  assert.deepEqual(order(scores), [1, 0])
})

test('returns no points when the query or the folder is empty', () => {
  assert.deepEqual(byWords('?!', entries), [0, 0, 0])
  assert.deepEqual(byWords('cat', []), [])
})

test('merges two rankings by position and ignores the size of the scores', () => {
  const merged = merge([[20, 10, 30], [0, 0.9, 0.1]])
  assert.deepEqual(merged, [1 / 62, 1 / 63 + 1 / 61, 1 / 61 + 1 / 62])
  assert.deepEqual(order(merged), [2, 1, 0])
})

test('a text without points gets nothing', () => {
  assert.deepEqual(merge([[3, 0]]), [1 / 61, 0])
})

test('counts only the first hundred texts of each ranking', () => {
  const merged = merge([Array.from({ length: 150 }, (_, index) => 150 - index)])
  assert.equal(order(merged).length, 100)
})

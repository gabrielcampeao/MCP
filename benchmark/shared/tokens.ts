import { checkWebAddress } from '../../src/web-address.ts'

export async function countTokens(text: string): Promise<number> {
  const address = checkWebAddress('MODEL_URL', process.env.MODEL_URL ?? '')
  const response = await fetch(new URL('/tokenize', address), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content: text })
  })
  if (!response.ok) throw new Error(`The token counter of llama.cpp answered ${response.status}`)
  const { tokens } = (await response.json()) as { tokens: number[] }
  return tokens.length
}

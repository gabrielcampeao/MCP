const latinAccents = /(\p{Script=Latin})\p{M}+/gu
const word = /[\p{L}\p{M}\p{N}]+/gu

export function foldText(text: string): string {
  return text.normalize('NFD').replace(latinAccents, '$1').normalize('NFC').toLowerCase()
}

export function splitWords(text: string): string[] {
  return foldText(text).match(word) ?? []
}

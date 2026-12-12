const windowsLineBreak = /\r\n?/g
const unicodeLineBreak = /[\u2028\u2029]/g
const controlCharacter = /[^\P{Cc}\n\t]/gu
const invisibleCharacter = /(?!\u200c|\u200d|\ufe0f)\p{Default_Ignorable_Code_Point}/gu

export function cleanText(text: string): string {
  return text
    .replace(windowsLineBreak, '\n')
    .replace(unicodeLineBreak, ' ')
    .replace(controlCharacter, '')
    .replace(invisibleCharacter, '')
}

const invisible = /[^\P{Cc}\n\t]|(?![\u200c\u200d\ufe0f])\p{Default_Ignorable_Code_Point}/gu

export const plain = (text: string) => text.replace(/\r\n?/g, '\n').replace(/[\u2028\u2029]/g, ' ').replace(invisible, '')

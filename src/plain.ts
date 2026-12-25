const invisible = /[^\P{Cc}\n\t]|[\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff\u{e0000}-\u{e01ef}]/gu

export const plain = (text: string) => text.replace(/\r\n?/g, '\n').replace(invisible, '')

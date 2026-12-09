const passage = /[\s\S]{1000,2000}(?!\S)|[\s\S]{1,2000}/gu

export function splitPassages(text: string, title = '', heading = ''): string[] {
  const parts = (text.match(passage) ?? []).map(part => part.trim()).filter(Boolean)
  return parts.map((part, index) => {
    const isFirst = index === 0
    return [...chooseLabels(isFirst, title, heading), part].join('\n\n')
  })
}

function chooseLabels(isFirst: boolean, title: string, heading: string): string[] {
  if (isFirst) return title && title !== heading ? [title] : []
  return [...new Set([title, heading])].filter(Boolean)
}

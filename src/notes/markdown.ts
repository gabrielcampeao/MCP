export type Section = {
  heading: string
  level: number
  line: number
  lines: string[]
}

const maxTitleLength = 200
const frontMatter = /^---\n([\s\S]*?)\n---(?:\n|$)/
const titleField = /^title:(.*)$/m
const yamlString = /^(?:"([^"]+)"|'([^']+)'|([^\s"'>|#].*?))(?:\s+#.*)?$/
const headingLine = /^(#{1,6})\s+([^\s].*)$/
const closingHashes = /(?<!\s)\s+#+$/
const fenceLine = /^ {0,3}(`{3,}|~{3,})(.*)$/

export function parseSections(text: string): Section[] {
  const sections: Section[] = [{ heading: '', level: 0, line: 1, lines: [] }]
  const bodyStart = countFrontMatterLines(text)
  let openFence = ''

  for (const [index, line] of text.split('\n').entries()) {
    const isBody = index >= bodyStart
    const heading = isBody && !openFence ? line.match(headingLine) : null
    if (isBody) openFence = trackFence(openFence, line)
    if (heading) sections.push(startSection(heading, line, index + 1))
    else sections.at(-1)?.lines.push(line)
  }
  return sections.filter(({ lines }) => lines.some(isVisible))
}

export function findTitle(text: string, sections: Section[]): string {
  return readFrontMatterTitle(text) || sections.find(({ heading }) => heading)?.heading || ''
}

export function sectionText({ lines }: Section): string {
  return lines.join('\n').trim()
}

export function hasBody({ level, lines }: Section): boolean {
  return lines.slice(level > 0 ? 1 : 0).some(isVisible)
}

export function selectSections(sections: Section[], matches: (heading: string) => boolean) {
  const selected = new Set<Section>()
  for (const [start, section] of sections.entries()) {
    if (!matches(section.heading)) continue
    selected.add(section)
    for (const nested of sections.slice(start + 1)) {
      if (nested.level <= section.level) break
      selected.add(nested)
    }
  }
  return [...selected]
}

export function shortenTitle(title: string): string {
  return [...title.slice(0, 2 * maxTitleLength)].slice(0, maxTitleLength).join('')
}

function countFrontMatterLines(text: string): number {
  const header = text.match(frontMatter)?.[0]
  return header ? header.split('\n').length - 1 : 0
}

function readFrontMatterTitle(text: string): string {
  const header = text.match(frontMatter)?.[1] ?? ''
  const value = header.match(titleField)?.[1] ?? ''
  const [, doubleQuoted, singleQuoted, plain] =
    value
      .slice(0, 2 * maxTitleLength)
      .trim()
      .match(yamlString) ?? []
  return shortenTitle((doubleQuoted ?? singleQuoted ?? plain ?? '').trim())
}

function startSection([, hashes = '', title = '']: RegExpMatchArray, text: string, line: number) {
  const heading = shortenTitle(title.trimEnd().replace(closingHashes, ''))
  return { heading, level: hashes.length, line, lines: [text] }
}

function trackFence(openFence: string, line: string): string {
  const [, marker = '', rest = ''] = line.match(fenceLine) ?? []
  if (!marker) return openFence
  if (openFence) return marker.startsWith(openFence) && !rest.trim() ? '' : openFence
  const isInlineCode = marker.startsWith('`') && rest.includes('`')
  return isInlineCode ? '' : marker
}

function isVisible(line: string): boolean {
  return line.trim() !== ''
}

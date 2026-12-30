import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import * as harness from './figures/drawings/harness.ts'
import * as messages from './figures/drawings/messages.ts'
import * as overview from './figures/drawings/overview.ts'
import * as research from './figures/drawings/research.ts'
import * as terminal from './figures/drawings/terminal.ts'
import { colors } from './figures/palette.ts'
import { compose, createPen, type Drawing, width } from './figures/pen.ts'
import type { Language } from './figures/translation.ts'
import { font } from './figures/typography.ts'

const images = join(import.meta.dirname, '..', 'docs', 'images')
const gap = 16
const englishOnly = ['roles', 'exchange', 'consent', 'timeline', 'question', 'approval']
const drawings: Record<string, Drawing> = {
  ...overview,
  ...messages,
  ...harness,
  ...research,
  ...terminal
}

async function save(name: string, drawing: Drawing, language: Language) {
  const [w, h] = [width + gap * 2, drawing.height + gap * 2]
  const canvas = `x="${-gap}" y="${-gap}" width="${w}" height="${h}"`
  const paper = `<rect ${canvas} fill="${colors.paper}"/>`
  const hand = `<filter id="hand" filterUnits="userSpaceOnUse" ${canvas}><feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="4.5" xChannelSelector="R" yChannelSelector="G"/></filter>`
  const body = compose(drawing.draw(createPen(language)))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${-gap} ${-gap} ${w} ${h}">${paper}${hand}${body}</svg>`
  const image = new Resvg(svg, { font, fitTo: { mode: 'width', value: w * 2 } }).render()
  await writeFile(join(images, `${name}.png`), image.asPng())
}

await mkdir(images, { recursive: true })
for (const [name, drawing] of Object.entries(drawings)) {
  await save(name, drawing, 'en')
  if (!englishOnly.includes(name)) await save(`${name}-pt`, drawing, 'pt')
}
await save('social', overview.cover, 'en')

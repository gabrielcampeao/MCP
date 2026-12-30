import { colors } from './palette.ts'
import { dot, stroke } from './pen.ts'

type Sketch = (x: number, y: number, scale?: number, faded?: boolean) => string

const { paper, ink, faint, app, server } = colors

const place = (x: number, y: number, scale: number, parts: string[]) =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${parts.join('')}</g>`

export const typewriter: Sketch = (x, y, scale = 1) => {
  const thick = 2.6 / scale
  const line = { thick, fill: paper }
  const keys = [
    [-28, -14, 0, 14, 28].map(key => dot(key, -37, 3.6, ink)),
    [-35, -21, -7, 7, 21, 35].map(key => dot(key, -25, 3.6, ink))
  ]
  return place(x, y, scale, [
    stroke('M-32 -60V-116H32V-60', line),
    stroke('M-21 -104H20M-21 -93H12M-21 -82H20', { thick: thick * 0.8 }),
    stroke('M-62 -66H-50M50 -66H64L70 -78', { thick }),
    stroke('M-50 -73H50V-59H-50Z', { thick, fill: ink }),
    stroke('M-46 -52H46L61 -8Q62 0 54 0H-54Q-62 0 -61 -8Z', line),
    ...keys.flat(),
    stroke('M-22 -12H22', { thick: thick * 1.3 })
  ])
}

export const laptop: Sketch = (x, y, scale = 1) => {
  const thick = 2.6 / scale
  return place(x, y, scale, [
    stroke('M-50 -98H50Q58 -98 58 -90V-13H-58V-90Q-58 -98 -50 -98Z', { thick, fill: app }),
    stroke('M-39 -76L-27 -65L-39 -54M-18 -53H6', { thick: thick * 1.3, color: paper }),
    stroke('M-76 -13H76L70 -2Q69 0 66 0H-66Q-69 0 -70 -2Z', { thick, fill: paper }),
    stroke('M-13 -13Q-12 -8 -8 -8H8Q12 -8 13 -13', { thick: thick * 0.8 })
  ])
}

export const cabinet: Sketch = (x, y, scale = 1, faded = false) => {
  const color = faded ? faint : ink
  const thick = 2.6 / scale
  const fill = faded ? paper : server
  const plates = [-101, -64, -27].map(top =>
    stroke(`M-13 ${top}H13V${top + 9}H-13Z`, { color, thick: thick * 0.8, fill: paper })
  )
  return place(x, y, scale, [
    stroke('M-39 -116H39V-3H-39Z', { color, thick, fill }),
    stroke('M-39 -79H39M-39 -41H39M-31 -3V2M31 -3V2', { color, thick }),
    ...plates,
    ...[-85, -48, -11].map(top => stroke(`M-8 ${top}H8`, { color, thick }))
  ])
}

export const person: Sketch = (x, y, scale = 1) => {
  const thick = 2.6 / scale
  return place(x, y, scale, [
    stroke('M-42 0V-18Q-42 -52 -13 -54H13Q42 -52 42 -18V0Z', { thick, fill: ink }),
    stroke('M-13 -54L0 -38L13 -54', { thick, fill: paper }),
    stroke('M-19 -84Q-19 -108 0 -108T19 -84Q19 -60 0 -60T-19 -84Z', { thick, fill: paper }),
    stroke('M-20 -84Q-23 -112 2 -112Q25 -111 20 -85Q14 -94 4 -97Q-10 -92 -20 -84Z', {
      thick,
      fill: ink
    })
  ])
}

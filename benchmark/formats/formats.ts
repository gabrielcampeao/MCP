import { encode } from '@toon-format/toon'
import { stringify } from 'yaml'

export type Format = 'json' | 'indented json' | 'yaml' | 'toon'

export const formats: Record<Format, (value: unknown) => string> = {
  json: value => JSON.stringify(value),
  'indented json': value => JSON.stringify(value, null, 2),
  yaml: value => stringify(value, { lineWidth: 0 }).trimEnd(),
  toon: value => encode(value)
}

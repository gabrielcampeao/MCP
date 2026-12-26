export function webAddress(name: string, value: string) {
  if (!/^https?:$/.test(URL.parse(value)?.protocol ?? '')) throw new Error(`${name} is not a valid address. It has to start with http:// or https://`)
  return value.replace(/\/+$/, '')
}

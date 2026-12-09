export function checkWebAddress(variable: string, value: string): string {
  const protocol = URL.parse(value)?.protocol
  if (protocol !== 'http:' && protocol !== 'https:') {
    throw new Error(`${variable} is not a valid address. It has to start with http:// or https://`)
  }
  return value.replace(/\/+$/, '')
}

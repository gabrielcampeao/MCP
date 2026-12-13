export const noteUriTemplate = 'note:///{+path}'

export function toNoteUri(name: string): string {
  return `note:///${name.split('/').map(encodeURIComponent).join('/')}`
}

export function toNoteName(uri: URL): string {
  return decodeURIComponent(uri.pathname.slice(1))
}

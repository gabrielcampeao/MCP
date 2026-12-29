export type Advisory = {
  ghsa_id: string
  cve_id: string | null
  published_at: string
  severity: string
  summary: string
  cwes: { cwe_id: string; name: string }[] | null
  vulnerabilities: { package: { ecosystem: string; name: string } | null }[] | null
}

const apiAddress = 'https://api.github.com'
const nextPage = /<([^>]+)>; rel="next"/

export async function* readAdvisories(from: string, to: string): AsyncGenerator<Advisory> {
  const { GITHUB_TOKEN } = process.env
  if (!GITHUB_TOKEN) throw new Error('Set GITHUB_TOKEN, because this needs about 200 requests')
  const headers = {
    accept: 'application/vnd.github+json',
    authorization: `Bearer ${GITHUB_TOKEN}`
  }
  const filters = new URLSearchParams({
    type: 'reviewed',
    is_withdrawn: 'false',
    published: `${from}..${to}`,
    per_page: '100'
  })
  let address: string | undefined = `${apiAddress}/advisories?${filters}`
  while (address) {
    const response: Response = await fetch(address, { headers, redirect: 'error' })
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
    yield* (await response.json()) as Advisory[]
    const next = response.headers.get('link')?.match(nextPage)?.[1]
    if (next && new URL(next).origin !== apiAddress)
      throw new Error('GitHub sent an unknown address')
    address = next
  }
}

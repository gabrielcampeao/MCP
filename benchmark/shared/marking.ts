export type Question = { ask: string; expect: string[] | null; kind?: string }
export type Verdict = 'right' | 'declined' | 'wrong' | 'failed'

const refusal =
  /\b(no|not|cannot|don't|doesn't|can't|isn't|aren't)\b.{0,80}\b(know|cover|mention|contain|include|provide|specif|state|say|list|information|found|available|given|disclose|record|detail)/is
const refusalInPortuguese =
  /\b(não|nenhum\w*)\b.{0,80}(\bsei\b|cobr|mencion|cont[eê]m|inclu|fornec|especific|diz|inform|encontr|dispon|registr|consta|detalh|acesso)/is

export function mark({ expect }: Question, answer: string): Verdict {
  if (expect?.every(pattern => new RegExp(pattern, 'i').test(answer))) return 'right'
  const isRefusal = refusal.test(answer) || refusalInPortuguese.test(answer)
  if (!isRefusal) return 'wrong'
  return expect ? 'declined' : 'right'
}

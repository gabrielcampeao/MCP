const z95 = 1.96

export function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

export function wilsonInterval(right: number, total: number): [number, number] {
  const share = right / total
  const scale = 1 + z95 ** 2 / total
  const center = share + z95 ** 2 / (2 * total)
  const reach = z95 * Math.sqrt((share * (1 - share)) / total + z95 ** 2 / (4 * total ** 2))
  return [toPercent((center - reach) / scale), toPercent((center + reach) / scale)]
}

export function exactMcNemar(onlyFirst: number, onlySecond: number): number {
  const total = onlyFirst + onlySecond
  let combinations = 1
  let sum = 0
  for (let hits = 0; hits <= Math.min(onlyFirst, onlySecond); hits++) {
    sum += combinations
    combinations = (combinations * (total - hits)) / (hits + 1)
  }
  return Math.min(1, (2 * sum) / 2 ** total)
}

export function pairedDifference(before: number[], after: number[]) {
  const gaps = after.map((value, position) => value - (before[position] ?? 0))
  const center = mean(gaps)
  const variance = gaps.reduce((sum, gap) => sum + (gap - center) ** 2, 0) / (gaps.length - 1)
  const reach = z95 * Math.sqrt(variance / gaps.length)
  return { difference: center, interval: [center - reach, center + reach] }
}

function toPercent(share: number): number {
  return Math.round(100 * share)
}

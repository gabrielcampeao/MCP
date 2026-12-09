const meaningWeight = 0.8

export function blendScores(wordScores: number[], meaningScores: number[]): number[] {
  return wordScores.map((score, position) => {
    const meaning = meaningScores[position] ?? 0
    return (1 - meaningWeight) * score + meaningWeight * meaning
  })
}

export function rankPositions(scores: number[]): number[] {
  return scores
    .map((score, position) => ({ score, position }))
    .filter(({ score }) => score > 0)
    .sort((first, second) => second.score - first.score)
    .map(({ position }) => position)
}

const interval = 15_000

setInterval(() => {
  globalThis.gc?.()
  const { rss, heapUsed } = process.memoryUsage()
  const second = Math.round(performance.now() / 1_000)
  console.error(`memory ${JSON.stringify({ second, rss, heapUsed })}`)
}, interval).unref()

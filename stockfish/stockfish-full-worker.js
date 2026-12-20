/* eslint-disable no-undef */
;(function () {
  const TOTAL_BYTES = 99169054
  const PART_COUNT = 5
  const baseUrl = new URL('.', self.location.href).href
  const origFetch = globalThis.fetch.bind(globalThis)

  globalThis.fetch = function (input, init) {
    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input && input.url
            ? input.url
            : ''

    if (urlStr.includes('.wasm') && !urlStr.includes('.wasm.part')) {
      const partPromises = Array.from({ length: PART_COUNT }, (_, i) =>
        origFetch(`${baseUrl}stockfish-19-single.wasm.part${i}`, {
          credentials: 'same-origin',
        })
      )

      let loadedBytes = 0
      let lastReport = 0

      const stream = new ReadableStream({
        async start(controller) {
          try {
            for (let i = 0; i < PART_COUNT; i++) {
              const res = await partPromises[i]
              if (!res.ok || !res.body) {
                throw new Error(
                  `Stockfish parçası indirilemedi (part${i}: HTTP ${res.status})`
                )
              }
              const reader = res.body.getReader()
              while (true) {
                const { done, value } = await reader.read()
                if (done) break
                loadedBytes += value.byteLength
                controller.enqueue(value)
                const now = Date.now()
                if (now - lastReport > 80) {
                  lastReport = now
                  postMessage({
                    __downloadProgress: Math.min(1, loadedBytes / TOTAL_BYTES),
                    loadedBytes,
                    totalBytes: TOTAL_BYTES,
                  })
                }
              }
            }
            postMessage({
              __downloadProgress: 1,
              loadedBytes: TOTAL_BYTES,
              totalBytes: TOTAL_BYTES,
            })
            controller.close()
          } catch (err) {
            controller.error(err)
          }
        },
      })

      return Promise.resolve(
        new Response(stream, {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/wasm' },
        })
      )
    }

    return origFetch(input, init)
  }

  importScripts(`${baseUrl}stockfish-19-single.js`)
})()

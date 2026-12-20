/* eslint-disable no-undef */
;(function () {
  const TOTAL_BYTES = 99169054
  const PART_COUNT = 5
  const CACHE_NAME = 'stockfish-wasm-v19'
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
      const partUrls = Array.from(
        { length: PART_COUNT },
        (_, i) => `${baseUrl}stockfish-19-single.wasm.part${i}`
      )

      const stream = new ReadableStream({
        async start(controller) {
          try {
            let cache = null
            try {
              if (typeof caches !== 'undefined') {
                cache = await caches.open(CACHE_NAME)
              }
            } catch {
              cache = null
            }

            // Check which parts are already stored in persistent CacheStorage
            const cachedResponses = cache
              ? await Promise.all(partUrls.map((u) => cache.match(u)))
              : partUrls.map(() => null)

            const allCached = cachedResponses.every(Boolean)

            // Start network fetches only for parts not yet cached
            const fetchTasks = partUrls.map((url, i) => {
              if (cachedResponses[i]) {
                return Promise.resolve({ res: cachedResponses[i], fromCache: true, url })
              }
              return origFetch(url, { credentials: 'same-origin' }).then((res) => ({
                res,
                fromCache: false,
                url,
              }))
            })

            let loadedBytes = 0
            let lastReport = 0
            const cachePuts = []

            for (let i = 0; i < PART_COUNT; i++) {
              const { res, fromCache, url } = await fetchTasks[i]
              if (!res.ok || !res.body) {
                throw new Error(
                  `Stockfish parçası indirilemedi (part${i}: HTTP ${res.status})`
                )
              }

              // Persist newly downloaded chunk into CacheStorage for future visits
              if (!fromCache && cache) {
                try {
                  cachePuts.push(cache.put(url, res.clone()))
                } catch {
                  // Ignore quota/storage errors
                }
              }

              const reader = res.body.getReader()
              while (true) {
                const { done, value } = await reader.read()
                if (done) break
                loadedBytes += value.byteLength
                controller.enqueue(value)

                if (!allCached) {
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
            }

            if (cachePuts.length > 0) {
              await Promise.allSettled(cachePuts)
            }
            if (!allCached) {
              postMessage({
                __downloadProgress: 1,
                loadedBytes: TOTAL_BYTES,
                totalBytes: TOTAL_BYTES,
              })
            }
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

export interface AssetLoadProgress {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  done: boolean;
}

const FALLBACK_TOTAL_BYTES = 180_000;

/** Stream static textures/GLBs and count real bytes loaded (PRD 9.9). */
export async function preloadHallAssets(
  urls: readonly string[],
  onProgress: (progress: AssetLoadProgress) => void,
  fetchImpl: typeof fetch | undefined = typeof fetch !== 'undefined' ? fetch.bind(globalThis) : undefined,
): Promise<AssetLoadProgress> {
  if (!fetchImpl || urls.length === 0) {
    const doneState: AssetLoadProgress = { loadedBytes: 0, totalBytes: 0, percent: 100, done: true };
    onProgress(doneState);
    return doneState;
  }

  let loadedBytes = 0;
  let totalBytes = 0;

  for (const url of urls) {
    try {
      const res = await fetchImpl(url);
      if (!res.ok) continue;
      const lenHeader = Number(res.headers.get('content-length') ?? 0);
      totalBytes += Number.isFinite(lenHeader) && lenHeader > 0 ? lenHeader : FALLBACK_TOTAL_BYTES;

      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            loadedBytes += value.byteLength;
            const denom = Math.max(loadedBytes, totalBytes, 1);
            onProgress({
              loadedBytes,
              totalBytes: denom,
              percent: Math.min(99, Math.round((loadedBytes / denom) * 100)),
              done: false,
            });
          }
        }
      } else {
        const buf = await res.arrayBuffer();
        loadedBytes += buf.byteLength;
      }
    } catch {
      // Allow scene to render procedural base materials cleanly if offline/asset missing
    }
  }

  const finalTotal = Math.max(loadedBytes, totalBytes);
  const finalState: AssetLoadProgress = {
    loadedBytes,
    totalBytes: finalTotal,
    percent: 100,
    done: true,
  };
  onProgress(finalState);
  return finalState;
}

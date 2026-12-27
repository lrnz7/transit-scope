type RailSnapshot = { stations: string; walking: string }

export async function fetchRailFile(url: string, kind: keyof RailSnapshot, signal: AbortSignal | undefined,
  snapshot: RailSnapshot | undefined = import.meta.env?.RAIL_SNAPSHOT) {
  const integrity = snapshot?.[kind]
  if (!integrity) return fetch(url, { signal })
  try {
    return await fetch(url, { signal, integrity })
  } catch (error) {
    if (signal?.aborted) throw error
    // A mismatched cached response fails Fetch integrity before JSON parsing.
    return fetch(url + '?refresh=' + encodeURIComponent(integrity), { signal, integrity, cache: 'reload' })
  }
}

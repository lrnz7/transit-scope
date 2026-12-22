import type { Feature, LineString, Point } from 'geojson'

type Proposal = Feature<
  LineString | Point,
  {
    name: string
    source: string
    status: 'planned'
    mode?: string
  }
>

export async function loadPlanned(signal: AbortSignal) {
  async function read(name: string): Promise<Proposal[]> {
    const response = await fetch('/data/planned-' + name + '.geojson', { signal })
    if (!response.ok) throw new Error(name)
    const { features } = await response.json()
    if (
      !Array.isArray(features) ||
      !features.length ||
      features.some((f) => f.properties.status !== 'planned')
    )
      throw new Error(name)
    return features
  }

  const [lines, stations] = await Promise.all([read('lines'), read('stations')])
  return [...lines, ...stations]
}

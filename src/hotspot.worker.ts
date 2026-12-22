import { buildGrid, type RailData } from './lib/hotspot'

self.onmessage = ({ data }: MessageEvent<RailData>) => {
  self.postMessage(buildGrid(data))
}

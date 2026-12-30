import { requireCoverage } from '../../coverage.ts'
import type { AdminData } from '../../adminBoundaries.ts'
import type { Gate } from '../../saw.ts'
import type { ComparisonSnapshot } from '../buildSummary.ts'
import { buildReceipt } from './builder.ts'
import { width } from './layout.ts'
import { colors } from './themes.ts'

export async function renderPng(snapshot: ComparisonSnapshot, gates: Gate[] = [], boundaries?: AdminData) {
  requireCoverage(snapshot.pins)
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas tidak tersedia')
  const { height, steps } = buildReceipt(ctx, snapshot, gates, new Date(), boundaries)
  canvas.width = width
  canvas.height = height
  ctx.fillStyle = colors.paper
  ctx.fillRect(0, 0, width, height)
  for (const draw of steps) draw(ctx)
  return new Promise<File>((resolve, reject) => canvas.toBlob(blob => {
    if (blob?.size) resolve(new File([blob], 'Jangkau-' + snapshot.mode + '.png', { type: 'image/png' }))
    else reject(new Error('PNG gagal dibuat'))
  }, 'image/png'))
}

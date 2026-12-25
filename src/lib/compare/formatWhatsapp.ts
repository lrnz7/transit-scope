import type { ComparisonSnapshot } from './buildSummary.ts'

export function formatWhatsapp(snapshot: ComparisonSnapshot, url: string) {
  const { title, verdict, pins, mode, caveats } = snapshot
  const other = mode === 'tj' ? 'Rel' : 'TJ'
  return [
    '*Jangkau · ' + title + '*', verdict, '',
    ...pins.flatMap(pin => [
      pin.slot + '. ' + pin.label + ' · ' + pin.score + '/100',
      ...(pins.length > 1 ? [pin.nearest.name + ' · ' + pin.nearest.distance + ' garis lurus'] : []),
      pin.zone ? 'Jalan kaki · ' + pin.walk : pin.walk,
      ...(pin.other ? [other + ' terdekat · ' + pin.other.name + ' (' + pin.other.distance + ' lurus)'] : []),
      '',
    ]),
    ...caveats, '', url,
  ].join('\n')
}

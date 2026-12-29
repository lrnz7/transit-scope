import { readFileSync } from 'node:fs'
import { topology } from 'topojson-server'
import { quantize } from 'topojson-client'

const { snapshot, features } = JSON.parse(readFileSync(0, 'utf8'))
const regions = { type: 'FeatureCollection', features }
const { arcs, ...header } = quantize(topology({ regions }), { scale: [1e-7, 1e-7], translate: [0, 0] })
const lines = arcs.map(arc => JSON.stringify(arc))
console.log(JSON.stringify({ ...header, snapshot }).slice(0, -1) + ',"arcs":[\n' + lines.join(',\n') + '\n]}')

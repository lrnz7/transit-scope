import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { build } from 'vite'

test('precache produksi memuat manifest dan setiap ikon tepat sekali', async t => {
  const outDir = mkdtempSync(join(tmpdir(), 'jangkau-pwa-'))
  t.after(() => rmSync(outDir, { recursive: true, force: true }))
  await build({ logLevel: 'error', build: { outDir } })
  const worker = readFileSync(join(outDir, 'sw.js'), 'utf8')
  const urls = [...worker.matchAll(/url:"([^"]+)",revision:/g)].map(match => match[1])
  assert.equal(new Set(urls).size, urls.length, 'URL precache duplikat')
  assert(urls.includes('manifest.webmanifest'))
  const manifest = JSON.parse(readFileSync(join(outDir, 'manifest.webmanifest')))
  assert.deepEqual(manifest.icons.map(icon => icon.sizes), ['192x192', '512x512'])
  for (const icon of manifest.icons) {
    const path = icon.src.replace(/^\//, '')
    assert(urls.includes(path), path)
    assert.equal(icon.type, 'image/png')
    const png = readFileSync(join(outDir, path))
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes)
  }
})

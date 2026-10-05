import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { UNIT1_CATALOG } from '../../backend/src/student/animation/english-unit1-catalog.ts'
const directory = new URL('../public/learning-media/english-unit1/v1/', import.meta.url)
const file = url => {
  assert.match(url, /^\/learning-media\/english-unit1\/v1\/u1-\d{2}-[a-f0-9]{8}\.(mp4|vtt|jpg)$/)
  return fileURLToPath(new URL(url.split('/').at(-1), directory))
}
test('Unit 1 ships all eleven timed, content-addressed clips without public answers', () => {
  const raw = readFileSync(new URL('media-manifest.json', directory), 'utf8')
  const manifest = JSON.parse(raw)
  assert.equal(manifest.catalogVersion, UNIT1_CATALOG.catalogVersion)
  assert.equal(manifest.sourcePdfSha256, UNIT1_CATALOG.sourcePdfSha256)
  assert.deepEqual(manifest.clips, UNIT1_CATALOG.clips.map(({checkpoint,...clip}) => ({...clip,checkpoint:{id:checkpoint.id,prompt:checkpoint.prompt,options:checkpoint.options}})))
  assert.equal(manifest.sourcePdfSha256, 'a628409a0bccc66f03f99cc0020392215f721c4f295da248674a7a8ca699472e')
  assert.deepEqual(manifest.clips.map(c => c.id), Array.from({length:11}, (_,i) => `u1-${String(i+1).padStart(2,'0')}`))
  assert.equal(manifest.clips.filter(c => !c.optional).length, 10)
  assert.doesNotMatch(raw, /correctOptionId|explanation|"hint"/)
  let bytes = 0
  for (const clip of manifest.clips) {
    const data = readFileSync(file(clip.video))
    assert.equal(createHash('sha256').update(data).digest('hex'), clip.videoSha256)
    assert.ok(data.length < 25 * 1024 * 1024)
    bytes += data.length + statSync(file(clip.poster)).size + statSync(file(clip.captions)).size
    for (const url of [clip.video,clip.captions,clip.poster]) {
      const hash = createHash('sha256').update(readFileSync(file(url))).digest('hex').slice(0,8)
      assert.ok(url.includes('-'+hash+'.'), 'Every asset uses its own content hash: '+url)
    }
    assert.ok(clip.gateMs > 0 && clip.gateMs < clip.durationMs)
    assert.match(readFileSync(file(clip.captions), 'utf8'), /^WEBVTT/)
    assert.ok(clip.cues.every(c => c.startMs >= 0 && c.endMs <= clip.durationMs))
  }
  assert.ok(bytes < 180 * 1024 * 1024)
})

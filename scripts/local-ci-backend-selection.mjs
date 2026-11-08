// Avoid loading a second time the exact photo PostgreSQL fixtures already run
// by the successful photo migration stage. Any edited/new file is retained.
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const reviewed = {
  "test/photo-agent-model.postgres.integration.spec.ts": "16cbc7c889d3de2cbbce2b43b9e88a5713e2b8d2460b9354411df3153b6cfd60",
  "test/photo-coaching.postgres.integration.spec.ts": "7c9bf73da4c1b2f31a98e75586912579a26c029dcc26666de2b153f16fe2e438",
  "test/photo-direct-map.postgres.integration.spec.ts": "0f63424715ff7fd8135a966820a7b3432fd44fe652261e44da65684f316a2df2",
  "test/photo-page-agent.postgres.integration.spec.ts": "08b44d7a0effe2c0626064ce4f7edf824c469952653517fb0b53f7d62ed46697",
  "test/photo-page-agent.real.postgres.integration.spec.ts": "6e9323c133109ade8e04f418ab399cbd6e40643ebaf719788e7e7caf0a401895",
  "test/photo-source-first.postgres.integration.spec.ts": "307f5bf7a2c593bd8267ebafce8eaf9fcaeed623ac7876b8c37132f56a889096",
  "test/photo-study-batch.postgres.integration.spec.ts": "37bd14e861e7163440e0b9d816954d70e6dcd90872f5d6e217cef72aa30a110d",
  "test/photo-study-collection.postgres.integration.spec.ts": "731f158528ad72e5225a96d8f725342d2b43d6f1cd0d25bf0ebae2660c119a4b",
  "test/photo-study-manual-real-http.postgres.integration.spec.ts": "a99ebec4461c87d96a0abf5cbcd0bc01386953f7979de22afc42f2d31e034ee3",
  "test/photo-study-revision.postgres.integration.spec.ts": "f930905a3aecfbd992eb2bd4340a45b5307583fe4e153bdfa7ecbacb0e53e814",
  "test/photo-subject-collection.postgres.integration.spec.ts": "44424ec36a9ef5fe850182a8306ee434a4f51a8f9d1828f2bc567a752c9d929a"
}
export function requiresIssue1074(files, root = resolve(dirname(fileURLToPath(import.meta.url)), '..')) {
  if (files !== null && (!Array.isArray(files) || files.some(file => typeof file !== 'string' || !/^test\/[^/]+\.spec\.ts$/.test(file)))) throw Error('invalid backend test selection')
  if (files === null) return true
  return files.some(file => {
    try { const path = resolve(root, 'backend', file), info = lstatSync(path); if (!info.isFile() || info.isSymbolicLink()) return true; return readFileSync(path, 'utf8').includes('ISSUE1074_DATABASE_URL') }
    catch { return true } // A missing or unreadable test cannot narrow database setup.
  })
}
export function remainingTests(files, root = process.cwd()) {
  if (!Array.isArray(files) || !files.length || files.some(f => typeof f !== 'string' || !/^test\/[^/]+\.spec\.ts$/.test(f))) throw Error('invalid backend test selection')
  const script = readFileSync(resolve(root, 'backend/scripts/test-photo-study-postgres.sh'), 'utf8')
  return files.filter(file => {
    const expected = reviewed[file]
    if (!expected || !script.split('\n').includes('node --test --require ts-node/register ' + file)) return true
    try { const path = resolve(root, 'backend', file), info = lstatSync(path); if (!info.isFile() || info.isSymbolicLink()) return true; return createHash('sha256').update(readFileSync(path)).digest('hex') !== expected } catch { return true }
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const selected = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null
  if (process.argv[2] === '--issue1074') console.log(requiresIssue1074(selected) ? '1' : '0')
  else console.log(JSON.stringify(remainingTests(selected)))
}

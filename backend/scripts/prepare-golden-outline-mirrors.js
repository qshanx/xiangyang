const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { dirname, resolve } = require('node:path')

function argument(name) {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

function buildGoldenMirrorReport(goldenReport, manifest) {
  const goldenByHash = new Map(
    goldenReport.results
      .filter(record => record.status === 'GOLDEN_READY')
      .map(record => [record.fileHash, record]),
  )
  const results = []

  for (const source of manifest.sources) {
    if (!Array.isArray(source.documentIds) || source.documentIds.length < 2) continue
    const canonical = goldenByHash.get(source.fileHash)
    if (!canonical) throw new Error(`同哈希副本缺少金标准: ${source.fileHash}`)
    for (let index = 0; index < source.documentIds.length; index++) {
      const documentId = source.documentIds[index]
      if (documentId === canonical.documentId) continue
      results.push({
        ...canonical,
        documentId,
        mirrorOfDocumentId: canonical.documentId,
        mirrorKnowledgeBaseId: source.knowledgeBaseIds[index],
        parserEvidence: {
          ...canonical.parserEvidence,
          fileName: source.fileNames[index],
        },
      })
    }
  }

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    reportType: 'SAME_FILE_HASH_GOLDEN_OUTLINE_MIRRORS',
    summary: {
      total: results.length,
      ready: results.filter(record => record.status === 'GOLDEN_READY').length,
    },
    results,
  }
}

if (require.main === module) {
  const backendRoot = resolve(__dirname, '..')
  const goldenPath = resolve(argument('golden') || resolve(backendRoot, 'reports/mineru-staging/golden-outline-prototype.json'))
  const manifestPath = resolve(argument('manifest') || resolve(backendRoot, 'reports/mineru-staging/full-toc-manifest.json'))
  const outputPath = resolve(argument('output') || resolve(backendRoot, 'reports/mineru-staging/golden-outline-mirror-copies.json'))
  const report = buildGoldenMirrorReport(
    JSON.parse(readFileSync(goldenPath, 'utf8')),
    JSON.parse(readFileSync(manifestPath, 'utf8')),
  )
  mkdirSync(dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`)
  console.log(`Prepared ${report.summary.ready} same-hash golden mirrors -> ${outputPath}`)
}

module.exports = { buildGoldenMirrorReport }

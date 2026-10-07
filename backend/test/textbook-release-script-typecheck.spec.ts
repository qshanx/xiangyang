import * as assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { test } from 'node:test'
import * as ts from 'typescript'

test('the local textbook review verifier remains in the TypeScript gate', () => {
  const backendRoot = resolve(__dirname, '..')
  const configPath = resolve(backendRoot, 'tsconfig.json')
  const config = ts.readConfigFile(configPath, ts.sys.readFile)
  assert.equal(config.error, undefined, ts.flattenDiagnosticMessageText(config.error?.messageText || '', '\n'))

  const parsed = ts.parseJsonConfigFileContent({
    ...config.config,
    files: ['scripts/verify-textbook-structure-local.ts'],
    compilerOptions: { ...config.config.compilerOptions, incremental: false, noEmit: true },
  }, ts.sys, backendRoot, undefined, configPath)
  const program = ts.createProgram({ rootNames: parsed.fileNames, options: parsed.options })
  const diagnostics = ts.getPreEmitDiagnostics(program)
  assert.deepEqual(diagnostics.map(diagnostic => ({
    code: diagnostic.code,
    message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
  })), [])
})

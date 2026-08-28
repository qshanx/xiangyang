import { PrismaClient } from '@prisma/client'
import { chmod, readFile, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

export type SnapshotAuditCounts = { present: number; missing: number; unprovable: number; invalid: number }
export type SnapshotAuditInput = { cursor: number; batchSize: number; checkpointFile?: string; resume: boolean }
type Checkpoint = { schemaVersion: 1; scriptVersion: 1; lastPublicationId: number; counts: SnapshotAuditCounts }

const emptyCounts = (): SnapshotAuditCounts => ({ present: 0, missing: 0, unprovable: 0, invalid: 0 })
const invalidArgument = () => Object.assign(new Error('invalid argument'), { exitCode: 2 })

export function parseAuditArgs(args: string[]): SnapshotAuditInput {
  let cursor = 0
  let batchSize = 200
  let checkpointFile: string | undefined
  let resume = false
  for (let index = 0; index < args.length; index += 1) {
    const key = args[index]
    if (key === '--resume') {
      if (resume) throw invalidArgument()
      resume = true
      continue
    }
    const value = args[index + 1]
    if (typeof value !== 'string') throw invalidArgument()
    if (key === '--cursor') cursor = Number(value)
    else if (key === '--batch-size') batchSize = Number(value)
    else if (key === '--checkpoint-file') checkpointFile = value
    else throw invalidArgument()
    index += 1
  }
  if (!Number.isSafeInteger(cursor) || cursor < 0 || !Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 1000
    || (checkpointFile !== undefined && !checkpointFile.trim()) || (resume && !checkpointFile)) throw invalidArgument()
  return { cursor, batchSize, ...(checkpointFile ? { checkpointFile } : {}), resume }
}

function isCounts(value: unknown): value is SnapshotAuditCounts {
  return typeof value === 'object' && value !== null && ['present', 'missing', 'unprovable', 'invalid'].every(key => (
    Number.isSafeInteger((value as Record<string, unknown>)[key]) && (value as Record<string, number>)[key] >= 0
  ))
}

export function parseCheckpoint(value: unknown): Checkpoint {
  if (typeof value !== 'object' || value === null) throw invalidArgument()
  const checkpoint = value as Partial<Checkpoint>
  if (checkpoint.schemaVersion !== 1 || checkpoint.scriptVersion !== 1 || !Number.isSafeInteger(checkpoint.lastPublicationId)
    || (checkpoint.lastPublicationId ?? -1) < 0 || !isCounts(checkpoint.counts)) throw invalidArgument()
  return checkpoint as Checkpoint
}

export function auditExitCode(counts: SnapshotAuditCounts): 0 | 4 {
  return counts.invalid > 0 || counts.unprovable > 0 ? 4 : 0
}

export async function readCheckpoint(file: string): Promise<Checkpoint> {
  try {
    return parseCheckpoint(JSON.parse(await readFile(file, 'utf8')))
  } catch (error) {
    if ((error as { exitCode?: number }).exitCode === 2) throw error
    throw invalidArgument()
  }
}

export async function writeCheckpoint(file: string, checkpoint: Checkpoint): Promise<void> {
  const temporary = join(dirname(file), `.${basename(file)}.tmp-${process.pid}`)
  try {
    await writeFile(temporary, `${JSON.stringify(checkpoint)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'w' })
    await chmod(temporary, 0o600)
    await rename(temporary, file)
    await chmod(file, 0o600)
  } catch (error) {
    throw Object.assign(error instanceof Error ? error : new Error('checkpoint failed'), { exitCode: 2 })
  }
}

export async function auditTeacherTaskDisplaySnapshots(
  prisma: Pick<PrismaClient, 'teacherTaskPublication'>,
  input: Pick<SnapshotAuditInput, 'cursor' | 'batchSize'>,
  existing: SnapshotAuditCounts = emptyCounts(),
): Promise<{ summary: SnapshotAuditCounts; nextCursor: number | null; lastPublicationId: number }> {
  const rows = await prisma.teacherTaskPublication.findMany({
    where: { id: { gt: input.cursor } }, orderBy: { id: 'asc' }, take: input.batchSize,
    select: { id: true, publisherDisplayNameSnapshot: true },
  })
  const summary = { ...existing }
  for (const row of rows) {
    if (row.publisherDisplayNameSnapshot === null) summary.missing++
    else if (typeof row.publisherDisplayNameSnapshot !== 'string') summary.unprovable++
    else if (!row.publisherDisplayNameSnapshot.trim() || row.publisherDisplayNameSnapshot.length > 200) summary.invalid++
    else summary.present++
  }
  return { summary, nextCursor: rows.length === input.batchSize ? rows.at(-1)!.id : null, lastPublicationId: rows.at(-1)?.id ?? input.cursor }
}

async function main() {
  let prisma: PrismaClient | undefined
  try {
    const input = parseAuditArgs(process.argv.slice(2))
    const checkpoint = input.resume ? await readCheckpoint(input.checkpointFile!) : undefined
    const cursor = checkpoint ? checkpoint.lastPublicationId : input.cursor
    prisma = new PrismaClient()
    const result = await auditTeacherTaskDisplaySnapshots(prisma, { cursor, batchSize: input.batchSize }, checkpoint?.counts)
    if (input.checkpointFile) {
      await writeCheckpoint(input.checkpointFile, {
        schemaVersion: 1, scriptVersion: 1, lastPublicationId: result.lastPublicationId, counts: result.summary,
      })
    }
    process.stdout.write(`${JSON.stringify({ summary: result.summary, counts: result.summary, nextCursor: result.nextCursor })}\n`)
    process.exitCode = auditExitCode(result.summary)
  } catch (error) {
    process.stderr.write('teacher task display snapshot audit failed\n')
    process.exitCode = (error as { exitCode?: number }).exitCode || 3
  } finally {
    await prisma?.$disconnect()
  }
}

if (require.main === module) void main()

/*
 * Operations-only legacy inventory. It deliberately returns aggregates, never
 * report bodies or person-level rows. Do not run it from application startup.
 */
import { PrismaClient } from '@prisma/client'

async function main() {
  const prisma = new PrismaClient()
  try {
    const [aggregate, typeDistribution, dateRange, missingAccuracy, identityAggregate, rangeIssues] = await Promise.all([
      prisma.studyReport.aggregate({ _count: { _all: true } }),
      prisma.studyReport.groupBy({ by: ['reportType'], _count: { _all: true }, orderBy: { reportType: 'asc' } }),
      prisma.studyReport.aggregate({ _min: { reportDate: true }, _max: { reportDate: true } }),
      prisma.studyReport.count({ where: { accuracy: null } }),
      prisma.$queryRawUnsafe<Array<{ totalUsers: bigint }>>('SELECT COUNT(DISTINCT "user_id")::bigint AS "totalUsers" FROM "study_reports"'),
      prisma.$queryRawUnsafe<Array<{ duplicateRanges: bigint; invalidRanges: bigint }>>('SELECT COUNT(*) FILTER (WHERE duplicate_count > 1)::bigint AS "duplicateRanges", COUNT(*) FILTER (WHERE invalid_range)::bigint AS "invalidRanges" FROM (SELECT "report_type", "report_date", COUNT(*) AS duplicate_count, BOOL_OR("week_start" IS NOT NULL AND "week_end" IS NOT NULL AND "week_start" >= "week_end") AS invalid_range FROM "study_reports" GROUP BY "report_type", "report_date") ranges'),
    ])
    console.log(JSON.stringify({
      totalRows: aggregate._count._all,
      totalUsers: Number(identityAggregate[0]?.totalUsers || 0),
      typeDistribution: typeDistribution.map(item => ({ type: item.reportType, count: item._count._all })),
      dateRange: { earliest: dateRange._min.reportDate?.toISOString() || null, latest: dateRange._max.reportDate?.toISOString() || null },
      keyNulls: { accuracy: missingAccuracy },
      rangeAnomalies: { duplicateRanges: Number(rangeIssues[0]?.duplicateRanges || 0), invalidRanges: Number(rangeIssues[0]?.invalidRanges || 0) },
      note: 'Aggregate-only legacy inventory; individual rows and report content are excluded.',
    }))
  } finally { await prisma.$disconnect() }
}

void main()

import { PrismaClient } from '@prisma/client'

type Row = Record<string, unknown>

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
  const prisma = new PrismaClient()
  try {
    const result = await prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY')
      const [states, events, projections, failures, migrations] = await Promise.all([
        tx.$queryRawUnsafe<Row[]>('SELECT id, parent_id, child_id, status, version FROM guardian_relation_states'),
        tx.$queryRawUnsafe<Row[]>('SELECT id, relation_state_id, parent_id, child_id, actor_ref, action, from_status, to_status, state_version, relationship_label FROM guardian_relation_events'),
        tx.$queryRawUnsafe<Row[]>('SELECT parent_id, child_id FROM parent_children'),
        tx.$queryRawUnsafe<Row[]>(`
          WITH ordered_events AS (
            SELECT e.*, lag(e.state_version) OVER (PARTITION BY e.relation_state_id ORDER BY e.state_version, e.id) AS previous_version,
              lag(e.to_status) OVER (PARTITION BY e.relation_state_id ORDER BY e.state_version, e.id) AS previous_to_status
            FROM guardian_relation_events e
          ), lifecycle AS (
            SELECT s.id, s.parent_id, s.child_id, s.status, s.version,
              count(e.id)::int AS event_count,
              min(e.state_version)::int AS first_version,
              max(e.state_version)::int AS last_version,
              max(e.to_status) FILTER (WHERE e.state_version = s.version) AS terminal_status
            FROM guardian_relation_states s LEFT JOIN guardian_relation_events e ON e.relation_state_id = s.id
            GROUP BY s.id
          )
          SELECT id, 'projection_drift' AS category FROM guardian_relation_states s
          WHERE (s.status = 'active') <> EXISTS (SELECT 1 FROM parent_children p WHERE p.parent_id=s.parent_id AND p.child_id=s.child_id)
          UNION ALL SELECT id, 'event_chain_drift' FROM lifecycle WHERE event_count <> version OR first_version <> 1 OR last_version <> version OR terminal_status <> status
          UNION ALL SELECT relation_state_id, 'event_status_chain_drift' FROM ordered_events
          WHERE state_version > 1 AND (previous_version IS DISTINCT FROM state_version - 1 OR previous_to_status IS DISTINCT FROM from_status)
          UNION ALL SELECT e.relation_state_id, 'event_owner_drift' FROM guardian_relation_events e LEFT JOIN guardian_relation_states s ON s.id=e.relation_state_id
          WHERE s.id IS NULL OR s.parent_id <> e.parent_id OR s.child_id <> e.child_id
          UNION ALL SELECT e.relation_state_id, 'event_transition_drift' FROM guardian_relation_events e
          WHERE NOT (
            (e.action = 'request_guardian_binding' AND e.to_status = 'pending' AND (e.from_status IS NULL OR e.from_status IN ('rejected', 'unbound'))) OR
            (e.action = 'confirm_guardian_binding' AND e.from_status = 'pending' AND e.to_status = 'active') OR
            (e.action = 'reject_guardian_binding' AND e.from_status = 'pending' AND e.to_status = 'rejected') OR
            (e.action = 'unbind_guardian_binding' AND e.from_status = 'active' AND e.to_status = 'unbound') OR
            (e.actor_ref = 'system:migration' AND e.action = 'migrate_guardian_binding' AND e.from_status IS NULL AND e.to_status = 'active' AND e.state_version = 1)
          )
          UNION ALL SELECT e.relation_state_id, 'migration_baseline_drift' FROM guardian_relation_events e
          WHERE e.actor_ref = 'system:migration' AND NOT (e.action = 'migrate_guardian_binding' AND e.from_status IS NULL AND e.to_status = 'active' AND e.state_version = 1)
          UNION ALL SELECT relation_state_id, 'migration_baseline_drift' FROM guardian_relation_events
          WHERE actor_ref = 'system:migration' GROUP BY relation_state_id HAVING count(*) <> 1
          UNION ALL SELECT id, 'relationship_label_drift' FROM guardian_relation_states
          WHERE relationship_label IS NOT NULL AND relationship_label NOT IN ('father', 'mother', 'guardian', 'other')
          UNION ALL SELECT relation_state_id, 'relationship_label_drift' FROM guardian_relation_events
          WHERE relationship_label IS NOT NULL AND relationship_label NOT IN ('father', 'mother', 'guardian', 'other')
        `),
        tx.$queryRawUnsafe<Row[]>('SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at ASC'),
      ])
      const stateIds = new Set(states.map(row => Number(row.id)))
      for (const event of events) if (!stateIds.has(Number(event.relation_state_id))) failures.push({ id: event.relation_state_id, category: 'event_orphan' })
      return { states: states.length, events: events.length, projections: projections.length, failures, migrations: migrations.map(row => row.migration_name).filter((name): name is string => typeof name === 'string') }
    })
    const categories = [...new Set(result.failures.map(row => String(row.category)))].sort()
    const refs = [...new Set(result.failures.map(row => `guardian-relation:${Number(row.id)}`))].sort()
    process.stdout.write(`${JSON.stringify({ migrationIds: result.migrations, counts: { states: result.states, events: result.events, projections: result.projections }, failureCategories: categories, relationRefs: refs })}\n`)
    if (categories.length) process.exitCode = 1
  } finally { await prisma.$disconnect() }
}

main().catch(error => { console.error(error instanceof Error ? error.message : 'audit failed'); process.exitCode = 1 })

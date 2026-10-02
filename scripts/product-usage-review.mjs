#!/usr/bin/env node
// Read an existing administrator aggregate export. This command never calls a business API or writes a database.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const labels = { ai_coach: 'AI 教练', wrong_book: '错题本' }
const stageLabels = { started: '开始作答（首次有效保存）', submitted: '提交试卷', published: '教师公布结果' }
const blockLabels = { deadline_blocked: '截止后保存被拒', save_conflict: '并发保存冲突' }
const count = (value, field) => {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${field} 必须是非负整数`)
  return value
}
const optionalCount = (value, field) => value === undefined || value === null ? null : count(value, field)
const date = (value, field) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T[0-9:.]+Z$/.test(value) || !Number.isFinite(Date.parse(value))) throw new Error(`${field} 必须是 UTC 时间`)
  return new Date(value).toISOString()
}
const day = (value, field) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) throw new Error(`${field} 必须是有效日期`)
  return value
}
const label = (value, field) => {
  // Provenance labels are descriptive names, never credential-bearing URLs or free-form logs.
  if (typeof value !== 'string' || !value.length || value.length > 300 || !/^[\p{L}\p{N} _.\/#()：:，,;；+\-]+$/u.test(value)) throw new Error(`${field} 必须是脱敏来源说明`)
  return value
}
const version = (value, field) => {
  if (value !== 'unknown' && (typeof value !== 'string' || !/^[0-9a-f]{40}$/.test(value))) throw new Error(`${field} 必须是完整提交或 unknown`)
  return value
}
const rate = (numerator, denominator) => denominator ? numerator / denominator : null

// pg_restore writes COPY text to stdout only. These projections discard identities and content before aggregation.
const snapshotTables = {
  users: ['id', 'status', 'created_at'], user_roles: ['user_id', 'role_id'], roles: ['id', 'name'],
  product_analytics_collection: ['id', 'started_at'], product_analytics_events: ['user_id', 'event_id', 'module', 'action', 'received_at'],
  chat_sessions: ['id', 'user_id'], chat_sessions_v2: ['id', 'user_id'],
  chat_messages: ['session_id', 'role', 'created_at'], chat_messages_v2: ['session_id', 'role', 'created_at'],
  wrong_questions: ['user_id', 'source_type', 'created_at'], ai_call_metrics: ['operation', 'outcome', 'created_at'],
  test_center_attempts: ['id', 'student_id', 'started_at', 'submitted_at', 'reviewed_at'],
}
const copyValue = value => value === '\\N' ? null : value.replace(/\\([\\tnr])/g, (_, code) => ({ t: '\t', n: '\n', r: '\r', '\\': '\\' })[code])
const timestamp = value => {
  if (value === null || value === undefined) return null
  // Plain project timestamps are UTC; timestamptz output (AI metrics) carries its explicit offset.
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[+-]\d{2}(?::\d{2})?)?$/.test(value)) throw new Error('快照时间列格式不受支持；未输出原始行')
  const zoned = /[+-]\d{2}(?::\d{2})?$/.test(value) ? value.replace(/([+-]\d{2})$/, '$1:00') : value + 'Z'
  const parsed = Date.parse(zoned.replace(' ', 'T'))
  if (!Number.isFinite(parsed)) throw new Error('快照时间列无效；未输出原始行')
  return parsed
}

export function aggregateSnapshotCopy(sql, input) {
  if (input?.source?.kind !== 'domestic-snapshot' || !input.dashboard) throw new Error('快照模式需要 domestic-snapshot 来源和统计区间')
  const tables = {}, lines = sql.split('\n')
  let table = null, columns
  for (const line of lines) {
    const header = /^COPY public\.([a-z_0-9]+) \(([^)]+)\) FROM stdin;$/.exec(line)
    if (header) {
      if (!Object.hasOwn(snapshotTables, header[1]) || tables[header[1]]) throw new Error('快照 COPY 表未知或重复')
      table = header[1]; columns = header[2].split(', ')
      if (snapshotTables[table].some(name => !columns.includes(name))) throw new Error('快照缺少必需列')
      tables[table] = []; continue
    }
    if (line === '\\.') { table = null; continue }
    if (!table) continue
    const values = line.split('\t')
    if (values.length !== columns.length) throw new Error('快照 COPY 行列数不匹配；未输出原始行')
    tables[table].push(Object.fromEntries(snapshotTables[table].map(name => [name, copyValue(values[columns.indexOf(name)])])))
  }
  if (Object.keys(snapshotTables).some(name => !tables[name])) throw new Error('快照缺少必需表')
  const asOf = Date.parse(date(input.dashboard.asOf, 'asOf'))
  const startDate = day(input.dashboard.startDate, 'startDate'), endDate = day(input.dashboard.endDate, 'endDate')
  const start = Date.parse(`${startDate}T00:00:00+08:00`), cutoff = Math.min(Date.parse(`${endDate}T00:00:00+08:00`) + 86400000, asOf)
  if (start >= cutoff) throw new Error('快照统计区间没有可观察时间')
  const collection = tables.product_analytics_collection.find(row => row.id === '1')
  if (!collection) throw new Error('快照使用采集尚未启用')
  const collected = timestamp(collection.started_at), covered = Math.max(start, collected)
  // An exclusion list is optional private input. Unknown exclusion stays unknown, never silently becomes verified.
  const exclusions = new Set(input.source.trafficExclusion?.userIds || [])
  if ([...exclusions].some(id => !Number.isSafeInteger(id) || id < 1)) throw new Error('排除账号列表无效；未输出身份')
  const studentRole = new Set(tables.roles.filter(row => row.name === 'student').map(row => row.id))
  const studentIds = new Set(tables.user_roles.filter(row => studentRole.has(row.role_id)).map(row => row.user_id))
  const students = new Map(tables.users.filter(row => studentIds.has(row.id) && row.status !== '-1' && !exclusions.has(Number(row.id))).map(row => [row.id, row]))
  const inWindow = value => { const at = timestamp(value); return at !== null && at >= covered && at < cutoff }
  const activities = []
  const add = (userId, module, action, value) => { if (students.has(userId) && inWindow(value)) activities.push({ userId, module, action, at: timestamp(value) }) }
  for (const suffix of ['', '_v2']) {
    const sessions = new Map(tables['chat_sessions' + suffix].map(row => [row.id, row.user_id]))
    for (const row of tables['chat_messages' + suffix]) if (row.role === 'user') add(sessions.get(row.session_id), 'ai_coach', 'question_sent', row.created_at)
  }
  for (const row of tables.wrong_questions) if (row.source_type === 'student_upload') add(row.user_id, 'wrong_book', 'question_uploaded', row.created_at)
  for (const row of tables.product_analytics_events) if (labels[row.module] && row.action !== 'active_time') add(row.user_id, row.module, row.action, row.received_at)
  const newUsers = [...students.values()].filter(row => { const created = timestamp(row.created_at); return created >= start && created < cutoff })
  const eligible = newUsers.filter(row => timestamp(row.created_at) >= collected && timestamp(row.created_at) + 86400000 <= cutoff)
  const activated = new Set(activities.filter(row => row.action !== 'module_viewed' && row.at >= timestamp(students.get(row.userId).created_at) && row.at < timestamp(students.get(row.userId).created_at) + 86400000).map(row => row.userId))
  const reliability = tables.ai_call_metrics.filter(row => inWindow(row.created_at) && (row.operation === 'coach_chat' || ['recognition', 'learning_map', 'guidance', 'teachback'].includes(row.operation) || row.operation.startsWith('wrongbook_')))
  const modules = Object.keys(labels).map(module => {
    const rows = activities.filter(row => row.module === module), activity = rows.filter(row => row.action !== 'module_viewed'), views = rows.filter(row => row.action === 'module_viewed')
    const calls = reliability.filter(row => module === 'ai_coach' ? row.operation === 'coach_chat' : row.operation !== 'coach_chat')
    const outcomes = Object.fromEntries(['success', 'failed', 'cancelled'].map(outcome => [outcome, calls.filter(row => row.outcome === outcome).length]))
    return { module, users: new Set(activity.map(row => row.userId)).size, visitors: new Set(views.map(row => row.userId)).size,
      visits: views.length, actions: activity.length, questions: rows.filter(row => row.action === 'question_sent').length,
      uploads: rows.filter(row => row.action === 'question_uploaded').length, details: rows.filter(row => row.action === 'question_viewed').length,
      coaching: rows.filter(row => row.action === 'coaching_opened').length, reliability: { ...outcomes, unknown: calls.length - outcomes.success - outcomes.failed - outcomes.cancelled } }
  })
  const cohort = tables.test_center_attempts.filter(row => students.has(row.student_id) && inWindow(row.started_at))
  const submitted = cohort.filter(row => timestamp(row.submitted_at) !== null && timestamp(row.submitted_at) >= timestamp(row.started_at) && timestamp(row.submitted_at) <= asOf)
  const published = submitted.filter(row => timestamp(row.reviewed_at) !== null && timestamp(row.reviewed_at) >= timestamp(row.submitted_at) && timestamp(row.reviewed_at) <= asOf)
  const blocked = Object.keys(blockLabels).map(action => {
    const eventAction = action === 'deadline_blocked' ? 'test_deadline_blocked' : 'test_save_conflict'
    const attempts = cohort.filter(attempt => tables.product_analytics_events.some(row => row.user_id === attempt.student_id && row.module === 'test_center' && row.action === eventAction && row.event_id === `test-center:${attempt.id}:${action}` && timestamp(row.received_at) >= timestamp(attempt.started_at) && timestamp(row.received_at) <= asOf))
    return { action, attempts: attempts.length, students: new Set(attempts.map(row => row.student_id)).size }
  })
  const excludedUsers = input.source.trafficExclusion?.userIds ? tables.users.filter(row => studentIds.has(row.id) && row.status !== '-1' && exclusions.has(Number(row.id))).length : null
  return { ...input, source: { ...input.source, trafficExclusion: { ...input.source.trafficExclusion, excludedUsers } }, dashboard: { startDate, endDate, collectedAt: new Date(collected).toISOString(), asOf: new Date(asOf).toISOString(), observedThrough: new Date(cutoff).toISOString(),
    newUsers: newUsers.length, activation: { users: eligible.filter(row => activated.has(row.id)).length, eligible: eligible.length,
      pending: newUsers.filter(row => timestamp(row.created_at) >= collected).length - eligible.length, uncovered: newUsers.filter(row => timestamp(row.created_at) < collected).length }, modules,
    sample: { eligibleStudentAccounts: students.size, learnerActivityRecords: activities.length, aiCallRecords: reliability.length },
    testCenter: { sample: { attempts: cohort.length, students: new Set(cohort.map(row => row.student_id)).size }, inProgress: cohort.length - submitted.length,
      stages: [['started', cohort], ['submitted', submitted], ['published', published]].map(([action, rows]) => ({ action, attempts: rows.length, students: new Set(rows.map(row => row.student_id)).size })), blocked } } }
}

export function readSnapshotAggregate(snapshotPath, input) {
  const expected = input?.source?.snapshotSha256
  if (typeof expected !== 'string' || !/^[0-9a-f]{64}$/.test(expected)) throw new Error('快照模式必须给出可信 SHA-256')
  let actual
  try { actual = createHash('sha256').update(readFileSync(snapshotPath)).digest('hex') } catch { throw new Error('无法读取快照；未输出路径或原始数据') }
  if (actual !== expected) throw new Error('快照 SHA-256 与来源证明不一致')
  const result = spawnSync('pg_restore', ['--data-only', '--no-owner', '--no-privileges', '--file=-', ...Object.keys(snapshotTables).map(name => `--table=${name}`), resolve(snapshotPath)], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 })
  if (result.status !== 0 || result.error) throw new Error('离线 pg_restore 失败；未连接数据库，未输出原始日志')
  return aggregateSnapshotCopy(result.stdout, input)
}

export function buildUsageReview(input) {
  if (!input || input.schemaVersion !== 1 || !input.source || !input.dashboard) throw new Error('需要 schemaVersion=1、source、dashboard 汇总导出')
  const source = input.source, dashboard = input.dashboard
  if (!['dashboard-export', 'domestic-snapshot'].includes(source.kind)) throw new Error('source.kind 不受支持')
  if (!['production', 'staging', 'test', 'unknown'].includes(source.environment)) throw new Error('source.environment 缺失或无效')
  if (!source.trafficExclusion || !['verified', 'partial', 'unknown'].includes(source.trafficExclusion.status)) throw new Error('source.trafficExclusion 必须明确核实程度')
  const provenance = {
    kind: source.kind, reference: label(source.reference, 'source.reference'),
    capturedAt: date(source.capturedAt, 'source.capturedAt'), environment: source.environment,
    codeCommit: version(source.codeCommit, 'source.codeCommit'), deployedVersion: version(source.deployedVersion, 'source.deployedVersion'),
    trafficExclusion: { status: source.trafficExclusion.status,
      policy: label(source.trafficExclusion.policy, 'trafficExclusion.policy'),
      excludedUsers: optionalCount(source.trafficExclusion.excludedUsers, 'trafficExclusion.excludedUsers') },
  }
  for (const key of ['snapshotSha256', 'analysisScriptSha256']) if (source[key] !== undefined) {
    if (!/^[0-9a-f]{64}$/.test(source[key])) throw new Error(`${key} 无效`)
    provenance[key] = source[key]
  }
  const window = { startDate: day(dashboard.startDate, 'startDate'), endDate: day(dashboard.endDate, 'endDate'),
    collectedAt: date(dashboard.collectedAt, 'collectedAt'), asOf: date(dashboard.asOf, 'asOf'),
    observedThrough: date(dashboard.observedThrough, 'observedThrough'), timezone: 'Asia/Shanghai' }
  if (window.startDate > window.endDate || window.observedThrough > window.asOf || window.asOf > provenance.capturedAt) throw new Error('统计区间或来源时间顺序无效')
  if (!Array.isArray(dashboard.modules)) throw new Error('modules 缺失')
  const seen = new Set()
  const modules = dashboard.modules.map(item => {
    if (!Object.hasOwn(labels, item.module) || seen.has(item.module)) throw new Error('module 未知或重复')
    seen.add(item.module)
    const reliability = item.reliability
    const aiCalls = reliability ? {
      success: count(reliability.success, 'AI success'), failed: count(reliability.failed, 'AI failed'), cancelled: count(reliability.cancelled, 'AI cancelled'),
      unknownOutcome: optionalCount(reliability.unknown, 'AI unknown'), inProgress: null,
      unit: '逻辑调用记录', scope: '同一时间窗 operation 汇总；未按学生、测试排除或 learning journey 关联，不能表示失败学生数',
    } : null
    return { module: item.module, label: labels[item.module], activeStudents: count(item.users, 'module.users'),
      visitingStudents: optionalCount(item.visitors, 'module.visitors'), views: optionalCount(item.visits, 'module.visits'),
      actions: count(item.actions, 'module.actions'), questions: optionalCount(item.questions, 'module.questions'),
      uploads: optionalCount(item.uploads, 'module.uploads'), detailViews: optionalCount(item.details, 'module.details'),
      coachingOpens: optionalCount(item.coaching, 'module.coaching'), aiCalls,
      failedStudents: null, inProgressStudents: null, completionStudents: null,
      unknown: '现有模块汇总没有同一 journey 的开始、完成、失败与退出关联；浏览/提问/上传数不能串成学生转化漏斗' }
  })
  let testCenter = null
  if (dashboard.testCenter) {
    const funnel = dashboard.testCenter
    const attempts = count(funnel.sample?.attempts, 'testCenter.sample.attempts'), students = count(funnel.sample?.students, 'testCenter.sample.students')
    if (students > attempts || !Array.isArray(funnel.stages) || !Array.isArray(funnel.blocked)) throw new Error('测试中心 cohort 样本无效')
    const stages = ['started', 'submitted', 'published'].map(action => {
      const matches = funnel.stages.filter(stage => stage.action === action)
      if (matches.length !== 1) throw new Error('测试中心阶段缺失或重复')
      const reached = count(matches[0].attempts, `stage.${action}`)
      const people = action === 'started' ? students : optionalCount(matches[0].students, `stage.${action}.students`)
      if (reached > attempts || people !== null && (people > reached || people > students)) throw new Error('测试中心阶段超出同一 cohort')
      return { action, label: stageLabels[action], attempts: reached, students: people, rate: rate(reached, attempts) }
    })
    if (stages[0].attempts !== attempts || stages[1].attempts > stages[0].attempts || stages[2].attempts > stages[1].attempts) throw new Error('测试中心阶段不是合法同一 cohort')
    const inProgress = count(funnel.inProgress, 'testCenter.inProgress')
    if (inProgress !== attempts - stages[1].attempts) throw new Error('testCenter.inProgress 与同 cohort 尚未提交数不一致')
    const seenBlocks = new Set()
    const blocks = funnel.blocked.map(block => {
      if (!blockLabels[block.action] || seenBlocks.has(block.action)) throw new Error('受阻分类未知或重复')
      seenBlocks.add(block.action)
      const blocked = count(block.attempts, 'blocked.attempts'), people = count(block.students, 'blocked.students')
      if (blocked > attempts || people > students || people > blocked) throw new Error('受阻记录超出同一 cohort')
      return { action: block.action, label: blockLabels[block.action], attempts: blocked, students: people }
    })
    testCenter = { cohort: '统计区间内开始的 attempt，后续行为观察至 asOf；同一 attempt 每阶段去重',
      sample: { attempts, students }, stages, blocks, inProgressAttempts: inProgress,
      awaitingPublicationAttempts: stages[1].attempts - stages[2].attempts,
      failedAttempts: null, unknown: '没有终态失败或退出原因；受阻可恢复，分类可能重叠，不相加推断受阻学生或流失' }
  }
  const activation = dashboard.activation ? {
    users: count(dashboard.activation.users, 'activation.users'), eligible: count(dashboard.activation.eligible, 'activation.eligible'),
    pending: count(dashboard.activation.pending, 'activation.pending'), uncovered: count(dashboard.activation.uncovered, 'activation.uncovered'),
    definition: '采集后创建学生在注册后 24 小时内有有效活动；这是当前实现的激活口径，不是 #773 首次学习完成率',
  } : null
  if (activation && activation.users > activation.eligible) throw new Error('activation 分子超过分母')
  const sample = dashboard.sample ? Object.fromEntries(['eligibleStudentAccounts', 'learnerActivityRecords', 'aiCallRecords'].map(key => [key, count(dashboard.sample[key], `sample.${key}`)])) : null
  const limitations = [
    '当前看板的模块活跃统计不能替代 #773 的学习完成、独立作答正确率或知识掌握效果。',
    '模块人数、浏览次数、AI 调用记录采用不同统计单位，不能跨 cohort 计算掉队人数或原因。',
    'AI 失败记录没有学生身份、测试流量和 journey 关联，可能包含验收流量；不能据此推断真实学生受阻率。',
    '缺少共同学习 cohort、明确退出终态及样本代表性证据，不能排名三大退出点或推断因果。',
  ]
  if (provenance.codeCommit === 'unknown') limitations.push('分析脚本尚未对应已提交版本；以脚本 SHA-256 固定本次复算版本。')
  if (provenance.deployedVersion === 'unknown') limitations.push('部署版本未知；分析代码版本和数据库快照不能证明实际用户当时使用的部署版本。')
  if (provenance.trafficExclusion.status !== 'verified') limitations.push('测试流量排除未完整核实；本报告是可复算观测，不作为真实学生排名依据。')
  if (window.collectedAt.slice(0, 10) >= window.startDate) limitations.push('采集起始时间覆盖或晚于查询起始日；采集前交互未知，不能补造为零。')
  if (!testCenter) limitations.push('导出未包含测试中心同 cohort 汇总，其阶段、受阻和仍在进行均未知。')
  return { schemaVersion: 1, source: provenance, window,
    sample, newStudents: optionalCount(dashboard.newUsers, 'newUsers'), activation, modules, testCenter,
    ranking: { available: false, items: [], reason: '缺少可比较的同一学习 cohort、完整测试排除和代表性证明，不能给主要受阻或退出点排名' },
    limitations,
    nextEvidence: [
      '核实生产测试账号排除清单及采集覆盖；保留来源和生效时间，不公开身份。',
      '导出按学习模式与产品版本分组的同一 journey cohort：开始、完成、确认受阻、仍在进行、未知；不得按相邻时间强行关联。',
      '对确认受阻的代表样本结合独立用户反馈定位；修复后比较相同口径和观察窗口的数据。',
    ] }
}

export function renderUsageReview(review) {
  const number = value => value === null ? '未知' : String(value)
  const ratio = value => value === null ? '—（无分母）' : `${(value * 100).toFixed(1)}%`
  const source = review.source, window = review.window
  const lines = ['# 产品使用复盘（汇总事实）', '',
    `来源：${source.reference}；环境：${source.environment}；取得时间：${source.capturedAt}。`,
    `统计：${window.startDate} 至 ${window.endDate}（${window.timezone}）；行为截止：${window.observedThrough}；查询观察截止：${window.asOf}；采集起始：${window.collectedAt}。`,
    `分析代码：${source.codeCommit}；部署版本：${source.deployedVersion}。`,
    `测试排除：${source.trafficExclusion.status}；${source.trafficExclusion.policy}；明确排除人数：${number(source.trafficExclusion.excludedUsers)}。`,
  ]
  if (source.snapshotSha256) lines.push(`数据库快照 SHA-256：${source.snapshotSha256}。`)
  if (source.analysisScriptSha256) lines.push(`本次分析脚本 SHA-256：${source.analysisScriptSha256}（可用于复算版本核对）。`)
  if (review.sample) lines.push(`可观察账号范围：${review.sample.eligibleStudentAccounts} 个未禁用学生角色账号；区间学生活动记录 ${review.sample.learnerActivityRecords} 条；同窗 AI 调用记录 ${review.sample.aiCallRecords} 条（不表示真实学生人数）。`)
  lines.push('', `区间新建学生账号：${number(review.newStudents)}。`)
  if (review.activation) lines.push(`注册后 24 小时活动：${review.activation.users}/${review.activation.eligible}；观察中 ${review.activation.pending}；采集前未知 ${review.activation.uncovered}。${review.activation.definition}。`)
  lines.push('', '| 功能 | 活跃学生 | 浏览学生 | 浏览次数 | 活动次数 | 失败学生 | 仍在进行学生 |',
    '| --- | ---: | ---: | ---: | ---: | --- | --- |')
  for (const module of review.modules) lines.push(`| ${module.label} | ${module.activeStudents} | ${number(module.visitingStudents)} | ${number(module.views)} | ${module.actions} | 未知 | 未知 |`)
  lines.push('', '以上人数只表示观测到使用。各模块人数可能重叠，不能求和为学生总数，也不能与浏览次数串成漏斗。', '', '| AI 调用范围 | 成功记录 | 失败记录 | 主动取消记录 | 其他终态 | 仍在进行 |', '| --- | ---: | ---: | ---: | --- | --- |')
  for (const module of review.modules) if (module.aiCalls) lines.push(`| ${module.label}（operation 时间窗，含未知测试流量） | ${module.aiCalls.success} | ${module.aiCalls.failed} | ${module.aiCalls.cancelled} | ${number(module.aiCalls.unknownOutcome)} | 未知 |`)
  if (review.testCenter) {
    const funnel = review.testCenter
    lines.push('', `测试中心：${funnel.sample.attempts} 次开始尝试、${funnel.sample.students} 名学生；${funnel.cohort}。`, '',
      '| 阶段 | 已达成尝试 | 学生人数 | 占开始尝试比例 |', '| --- | ---: | --- | --- |')
    for (const stage of funnel.stages) lines.push(`| ${stage.label} | ${stage.attempts} | ${number(stage.students)} | ${ratio(stage.rate)} |`)
    lines.push('', `仍在进行（尚未提交）：${funnel.inProgressAttempts} 次；已提交待公布：${funnel.awaitingPublicationAttempts} 次。终态失败、退出学生及原因：未知。`, '', '| 确认受阻分类 | 尝试数 | 学生数 |', '| --- | ---: | ---: |')
    for (const block of funnel.blocks) lines.push(`| ${block.label} | ${block.attempts} | ${block.students} |`)
    lines.push('', funnel.unknown + '。')
  }
  lines.push('', `主要受阻排名：${review.ranking.reason}。`, '', '## 限制', '', ...review.limitations.map(item => `- ${item}`), '', '## 下一次补证', '', ...review.nextEvidence.map(item => `- ${item}`), '')
  return lines.join('\n')
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    process.stdout.write('用法：node scripts/product-usage-review.mjs --input 汇总或来源.json [--snapshot 国内快照.dump] [--output 报告.md] [--json-output 脱敏报告.json]\n')
    return
  }
  const options = {}
  for (let index = 0; index < args.length; index += 2) {
    const option = args[index]
    if (!['--input', '--snapshot', '--output', '--json-output'].includes(option) || options[option] || !args[index + 1] || args[index + 1].startsWith('--')) throw new Error('无效参数；请使用 --help')
    options[option] = args[index + 1]
  }
  if (!options['--input']) throw new Error('必须提供 --input')
  const paths = Object.values(options).map(path => resolve(path))
  if (new Set(paths).size !== paths.length) throw new Error('输入与输出必须是不同文件')
  let input
  try { input = JSON.parse(readFileSync(options['--input'], 'utf8')) } catch { throw new Error('无法读取有效汇总 JSON；未输出输入内容') }
  if (options['--snapshot']) input = readSnapshotAggregate(options['--snapshot'], input)
  const review = buildUsageReview(input), markdown = renderUsageReview(review)
  try {
    if (options['--output']) writeFileSync(options['--output'], markdown, { mode: 0o600 })
    else process.stdout.write(markdown)
    if (options['--json-output']) writeFileSync(options['--json-output'], JSON.stringify(review, null, 2) + '\n', { mode: 0o600 })
  } catch { throw new Error('无法保存报告；未输出输入内容') }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main(process.argv.slice(2)) } catch (error) {
    process.stderr.write(`product-usage-review: ${error.message}\n`)
    process.exitCode = 1
  }
}

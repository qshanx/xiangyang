import type { AuthorizationDecision, LearningAccess } from '../../access/public/v1'
import type { LearnerInsightReader, LearnerInsightSnapshot } from '../../insight/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  GuardianLearningOverviewProjection,
  GuardianLearningOverviewProjectionQuery,
  GuardianWrongQuestionSummaryProjection,
  GuardianWrongQuestionSummaryProjectionQuery,
  IndividualProjectionQuery,
  LearnerDashboardProjection,
  LearnerDashboardProjectionQuery,
  LearnerActivityCalendarProjection,
  LearnerActivityCalendarProjectionQuery,
  LearnerActivityDetailProjection,
  LearnerActivityDetailProjectionQuery,
  LearnerActivityTimelineProjection,
  LearnerActivityTimelineProjectionQuery,
  LearnerStudyAnalysisProjection,
  LearnerStudyAnalysisProjectionQuery,
  LearnerPracticeProjection,
  LearnerPracticeProjectionQuery,
  LearnerSyncPracticeProjection,
  LearnerSyncPracticeProjectionQuery,
  LearningProjection,
  LearningProjectionQuery,
  LearningProjectionResult,
  TeacherWorklistLearnerProjection,
  TeacherWorklistProjection,
  TeacherWorklistProjectionQuery,
  TeacherClassCourseProgressProjection,
  TeacherClassCourseProgressProjectionQuery,
  TeacherPreparationWorkspaceProjection,
  TeacherPreparationWorkspaceProjectionQuery,
  TeacherClassTeachingReviewDetailProjection,
  TeacherClassTeachingReviewDetailProjectionQuery,
  TeacherClassTeachingReviewHistoryProjection,
  TeacherClassTeachingReviewHistoryProjectionQuery,
  TeacherClassTeachingReviewJobProjection,
  TeacherClassTeachingReviewJobProjectionQuery,
  TeacherClassTeachingReviewLatestProjection,
  TeacherClassTeachingReviewLatestProjectionQuery,
  TeacherClassTeachingReviewRevisionsProjection,
  TeacherClassTeachingReviewRevisionsProjectionQuery,
  TeacherPaperBatchResultProjection,
  TeacherPaperBatchResultProjectionQuery,
} from '../public/v1'
import type { LearningProjectionFreshness } from './learning-projection-freshness'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { GuardianLearningOverviewSource } from './guardian-learning-overview-source'
import type { GuardianWrongQuestionSummarySource } from './guardian-wrong-question-summary-source'
import type { LearnerDashboardSource } from './learner-dashboard-source'
import type { LearnerStudyAnalysisSource } from './learner-study-analysis-source'
import type { LearnerPracticeSource } from './learner-practice-source'
import type { LearnerSyncPracticeSource } from './learner-sync-practice-source'
import type { LearnerActivityTimelineSource } from './learner-activity-timeline-source'
import {
  TeacherClassCourseProgressInvalidStateError,
  type TeacherClassCourseProgressSource,
} from './teacher-class-course-progress-source'
import type { PeriodicLearningSummarySource, PeriodicSummaryAudience } from './periodic-learning-summary-source'
import type { LearningPlan } from '../../plan/public/v1'
import type { CollaborationReminder } from '../../collaboration-reminder/public/v1'
import type { PeriodicSummaryStudentNotifications } from '../../periodic-summary/public/v1/student-periodic-summary-notification.interface'
import type { Intervention } from '../../public/v1/intervention.interface'
import { AttentionCenterCursorCodec } from './attention-center-cursor'
import type { ClassTeachingReviewApi } from '../../periodic-summary/public/v1/class-teaching-review-api.interface'
import type { PaperAssessmentBatchResultReader } from '../../implementation/paper-assessment-batch-result-reader'
import type { GuardianPracticeReport } from '../public/v1/guardian-practice-report'
import type { GuardianProgressReport, GuardianReportDates } from '../public/v1/guardian-progress-report'
import { guardianReportPeriod } from './guardian-report-period'

export class LearningProjectionHandler implements LearningProjection {
  constructor(
    private readonly access: LearningAccess,
    private readonly insights: LearnerInsightReader,
    private readonly freshness: LearningProjectionFreshness,
    private readonly guardianOverview?: GuardianLearningOverviewSource,
    private readonly learnerDashboard?: LearnerDashboardSource,
    private readonly learnerStudyAnalysis?: LearnerStudyAnalysisSource,
    private readonly learnerPractice?: LearnerPracticeSource,
    private readonly learnerSyncPractice?: LearnerSyncPracticeSource,
    private readonly guardianWrongQuestionSummary?: GuardianWrongQuestionSummarySource,
    private readonly periodicSummary?: PeriodicLearningSummarySource,
    private readonly learningPlan?: LearningPlan,
    private readonly collaboration?: CollaborationReminder,
    private readonly periodicNotifications?: PeriodicSummaryStudentNotifications,
    private readonly intervention?: Intervention,
    private readonly learnerActivity?: LearnerActivityTimelineSource,
    private readonly attentionCursor = new AttentionCenterCursorCodec(),
    private readonly teacherClassCourseProgress?: TeacherClassCourseProgressSource,
    private readonly classTeachingReviews?: ClassTeachingReviewApi,
    private readonly teacherPaperBatchResults?: Pick<PaperAssessmentBatchResultReader, 'read'>,
    private readonly guardianPracticeReport?: { read(learnerId: number): Promise<GuardianPracticeReport>; readProgress?(dates: Partial<GuardianReportDates>, learnerId: number): Promise<GuardianProgressReport> },
  ) {}

  async read(query: LearningProjectionQuery): Promise<LearningProjectionResult> {
    if (query.view === 'guardian_practice_report' || query.view === 'guardian_progress_report') {
      const authorizedQuery = { ...query, view: 'guardian_wrong_question_summary' as const }
      this.assertValidGuardianWrongQuestionSummaryQuery(authorizedQuery)
      const decision = await this.access.authorize({ ...authorizedQuery, capability: 'guardian_wrong_question_summary.read' })
      if (decision.decision !== 'allow' || decision.projectionScope !== 'guardian_summary'
        || decision.learnerRef !== query.learnerRef || decision.capability !== 'guardian_wrong_question_summary.read'
        || !decision.auditRef?.trim()) throw new LearningCoreError('forbidden', '学习报告未获授权')
      if (!this.guardianPracticeReport) throw new LearningCoreError('dependency_unavailable', '学习报告暂不可用')
      if (query.view === 'guardian_progress_report') {
        const period = guardianReportPeriod(query.dates)
        if (!this.guardianPracticeReport.readProgress) throw new LearningCoreError('dependency_unavailable', '学习报告暂不可用')
        try {
          const report = await this.guardianPracticeReport.readProgress({ from: period.from, to: period.to }, Number(query.learnerRef.slice('student:'.length)))
          return { view: 'guardian_progress_report', scope: 'guardian_summary', learnerRef: query.learnerRef, report }
        } catch { throw new LearningCoreError('dependency_unavailable', '学习进度暂不可用') }
      }
      try {
        const report = await this.guardianPracticeReport.read(Number(query.learnerRef.slice('student:'.length)))
        return { view: 'guardian_practice_report', scope: 'guardian_summary', learnerRef: query.learnerRef, report }
      } catch { throw new LearningCoreError('dependency_unavailable', '学习报告暂不可用') }
    }
    if (query.view === 'periodic_learning_summary_history') return this.readPeriodicHistory(query)
    if (query.view === 'periodic_learning_summary_detail') return this.readPeriodicDetail(query)
    if (query.view === 'periodic_learning_summary_revisions') return this.readPeriodicRevisions(query)
    if (query.view === 'learner_attention_center') return this.readLearnerAttentionCenter(query)
    if (query.view === 'learner_attention_summary') return this.readLearnerAttentionSummary(query)
    if (query.view === 'teacher_worklist') return this.readTeacherWorklist(query)
    if (query.view === 'teacher_class_course_progress') return this.readTeacherClassCourseProgress(query)
    if (query.view === 'teacher_preparation_workspace') return this.readTeacherPreparationWorkspace(query)
    if (query.view === 'teacher_class_teaching_review_latest') return this.readTeacherClassTeachingReviewLatest(query)
    if (query.view === 'teacher_class_teaching_review_history') return this.readTeacherClassTeachingReviewHistory(query)
    if (query.view === 'teacher_class_teaching_review_detail') return this.readTeacherClassTeachingReviewDetail(query)
    if (query.view === 'teacher_class_teaching_review_revisions') return this.readTeacherClassTeachingReviewRevisions(query)
    if (query.view === 'teacher_class_teaching_review_job') return this.readTeacherClassTeachingReviewJob(query)
    if (query.view === 'teacher_paper_batch_result') return this.readTeacherPaperBatchResult(query)
    if (query.view === 'guardian_learning_overview') return this.readGuardianLearningOverview(query)
    if (query.view === 'guardian_wrong_question_summary') return this.readGuardianWrongQuestionSummary(query)
    if (query.view === 'learner_dashboard') return this.readLearnerDashboard(query)
    if (query.view === 'learner_study_analysis') return this.readLearnerStudyAnalysis(query)
    if (query.view === 'learner_practice') return this.readLearnerPractice(query)
    if (query.view === 'learner_sync_practice') return this.readLearnerSyncPractice(query)
    if (query.view === 'learner_activity_timeline') return this.readLearnerActivityTimeline(query)
    if (query.view === 'learner_activity_calendar') return this.readLearnerActivityCalendar(query)
    if (query.view === 'learner_activity_detail') return this.readLearnerActivityDetail(query)
    return this.readLearnerInsight(query)
  }

  private async readLearnerActivityTimeline(query: LearnerActivityTimelineProjectionQuery): Promise<LearnerActivityTimelineProjection> {
    this.assertValidActivityTimelineQuery(query)
    const decision = await this.authorize(query)
    this.assertValidDecision(query, decision)
    if (decision.decision === 'deny' || decision.projectionScope !== 'learner_full') throw new LearningCoreError('forbidden', '学生学习足迹未获授权')
    try {
      const timeline = await this.requireLearnerActivity().read({
        learnerRef: query.learnerRef as `student:${number}`,
        occurredAt: query.context.occurredAt,
        filter: query.filter,
        limit: query.limit ?? 20,
        ...(query.from ? { from: query.from } : {}),
        ...(query.until ? { until: query.until } : {}),
        ...(query.cursor ? { cursor: query.cursor } : {}),
      })
      return {
        view: 'learner_activity_timeline',
        scope: 'learner_full',
        learnerRef: query.learnerRef,
        accessAuditRef: decision.auditRef,
        timezone: timeline.timezone,
        freshness: 'current',
        items: timeline.items.map(item => ({ ...item })),
        ...(timeline.nextCursor ? { nextCursor: timeline.nextCursor } : {}),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生学习足迹暂时不可用')
    }
  }

  private async readLearnerActivityCalendar(query: LearnerActivityCalendarProjectionQuery): Promise<LearnerActivityCalendarProjection> {
    this.assertValidActivityCalendarQuery(query)
    const decision = await this.authorize(query)
    this.assertValidDecision(query, decision)
    if (decision.decision === 'deny' || decision.projectionScope !== 'learner_full') throw new LearningCoreError('forbidden', '学生学习足迹未获授权')
    try {
      const calendar = await this.requireLearnerActivity().readCalendar({ learnerRef: query.learnerRef as `student:${number}`, month: query.month, occurredAt: query.context.occurredAt })
      return { view: 'learner_activity_calendar', scope: 'learner_full', learnerRef: query.learnerRef, accessAuditRef: decision.auditRef, timezone: calendar.timezone, freshness: 'current', month: query.month, monthActiveDays: calendar.monthActiveDays, currentStreakDays: calendar.currentStreakDays, days: calendar.days.map(day => ({ localDate: day.localDate, activities: day.activities.map(item => ({ ...item })) })) }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生学习日历暂时不可用')
    }
  }

  private async readLearnerActivityDetail(query: LearnerActivityDetailProjectionQuery): Promise<LearnerActivityDetailProjection> {
    this.assertValidActivityDetailQuery(query)
    const decision = await this.authorize(query)
    this.assertValidDecision(query, decision)
    if (decision.decision === 'deny' || decision.projectionScope !== 'learner_full') throw new LearningCoreError('forbidden', '学生学习足迹未获授权')
    try {
      const item = await this.requireLearnerActivity().readDetail({ learnerRef: query.learnerRef as `student:${number}`, activityRef: query.activityRef })
      return { view: 'learner_activity_detail', scope: 'learner_full', learnerRef: query.learnerRef, accessAuditRef: decision.auditRef, item: { ...item } }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生学习足迹详情暂时不可用')
    }
  }

  private async readLearnerAttentionCenter(query: Extract<LearningProjectionQuery, { view: 'learner_attention_center' }>) {
    const limit = query.limit ?? 20
    if (query.actor.role !== 'student' || query.actor.actorId !== query.learnerRef || !isCanonicalNumericLearningRef(query.learnerRef, 'student') || !['requires_response', 'unread', 'resolved'].includes(query.tab) || !Number.isSafeInteger(limit) || limit < 1 || limit > 20 || (query.source && !this.attentionSourceAllowed(query.tab, query.source)) || (query.cursor && !query.source) || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)) throw new LearningCoreError('invalid_command', '学生待办查询无效')
    let decision: AuthorizationDecision
    try { decision = await this.access.authorize({ actor: query.actor, learnerRef: query.learnerRef, capability: 'learner_attention.read', context: query.context }) }
    catch { throw new LearningCoreError('dependency_unavailable', '学生待办授权暂时不可用') }
    if (decision.decision !== 'allow' || decision.capability !== 'learner_attention.read' || decision.projectionScope !== 'learner_full') throw new LearningCoreError('forbidden', '学生待办未获授权')
    const ownerCursor = query.cursor ? this.attentionCursor.open(query.cursor, { learnerRef: query.learnerRef, role: 'student', tab: query.tab, source: query.source! }) : undefined
    const cursorFor = (source: import('../public/v1').LearnerAttentionSource) => query.source === source ? ownerCursor : undefined
    const [agreements, collaboration, reports, support] = await Promise.all([
      this.readAttentionSource(() => this.requireAttentionDependency(this.learningPlan, '家庭约定').read({ view: 'learner_family_agreements', actor: query.actor, ...(cursorFor('family_agreements') ? { cursor: cursorFor('family_agreements') } : {}), ...(query.tab === 'unread' ? {} : { status: query.tab }), limit, context: query.context })),
      this.readAttentionSource(async () => {
        const owner = this.requireAttentionDependency(this.collaboration, '协作提醒')
        const [inbox, count] = await Promise.all([
          owner.listInbox({ actor: query.actor, learnerRef: query.learnerRef as `student:${number}`, ...(cursorFor('collaboration') ? { cursor: cursorFor('collaboration') } : {}), ...(query.tab === 'unread' ? {} : { status: query.tab }), limit, context: query.context }),
          owner.countInbox({ actor: query.actor, learnerRef: query.learnerRef as `student:${number}`, context: query.context }),
        ])
        return { inbox, count }
      }),
      this.readAttentionSource(async () => {
        const owner = this.requireAttentionDependency(this.periodicNotifications, '周期报告')
        const [page, count] = await Promise.all([
          owner.list({ learnerRef: query.learnerRef, ...(cursorFor('periodic_reports') ? { cursor: cursorFor('periodic_reports') } : {}), ...(query.tab === 'unread' ? { readState: 'unread' } : {}), limit }),
          owner.unreadCount({ learnerRef: query.learnerRef }),
        ])
        return { page, count }
      }),
      this.readAttentionSource(async () => {
        const page = await this.requireAttentionDependency(this.intervention, '家庭支持').progress({ view: 'learner_support_inbox_page', actor: query.actor, ...(cursorFor('parent_support') ? { cursor: cursorFor('parent_support') } : {}), ...(query.tab === 'unread' ? {} : { status: query.tab }), limit, context: query.context })
        if (page.view !== 'learner_support_inbox_page') throw new LearningCoreError('dependency_unavailable', '家庭支持提醒返回无效')
        return page
      }),
    ])
    if ([agreements, collaboration, reports, support].every(result => result.partial)) throw new LearningCoreError('dependency_unavailable', '学生待办暂时不可用')
    const source = (kind: import('../public/v1').LearnerAttentionSource, items: import('../public/v1').LearnerAttentionItem[], nextCursor: string | null, count: number, partial = false) => ({ items, nextCursor: partial || !nextCursor ? null : this.attentionCursor.seal(nextCursor, { learnerRef: query.learnerRef, role: 'student', tab: query.tab, source: kind }), count, partial })
    const unavailable = (kind: import('../public/v1').LearnerAttentionSource) => source(kind, [], null, 0, true)
    const family = agreements.partial ? unavailable('family_agreements') : source('family_agreements', agreements.value.agreements.map(item => ({ source: 'family_agreement' as const, itemRef: item.agreementRef, occurredAt: item.statusChangedAt ?? item.proposedAt, status: item.status === 'proposed' ? 'requires_response' as const : 'resolved' as const, title: '家庭学习约定' })), agreements.value.nextCursor, query.tab === 'requires_response' ? agreements.value.count.requiresResponse : agreements.value.count.resolved)
    const collab = collaboration.partial ? unavailable('collaboration') : source('collaboration', collaboration.value.inbox.items.map(item => ({ source: 'collaboration_reminder' as const, itemRef: item.reminderRef, occurredAt: item.repliedAt ?? item.sentAt, status: item.receipt === null ? 'requires_response' as const : 'resolved' as const, title: '协作学习提醒' })), collaboration.value.inbox.nextCursor, query.tab === 'requires_response' ? collaboration.value.count.requiresResponse : collaboration.value.count.resolved)
    const report = reports.partial ? unavailable('periodic_reports') : query.tab === 'unread' ? source('periodic_reports', reports.value.page.items.map(item => ({ source: 'periodic_summary' as const, itemRef: item.notificationRef, occurredAt: item.generatedAt, status: 'unread' as const, title: item.type === 'week' ? '周学习报告' : '月学习报告' })), reports.value.page.nextCursor, reports.value.count) : source('periodic_reports', [], null, 0)
    const parentSupport = support.partial ? unavailable('parent_support') : source('parent_support', support.value.reminders.map(item => ({ source: 'parent_support' as const, itemRef: item.supportRef, occurredAt: item.repliedAt ?? item.sentAt, status: item.status === 'sent' ? 'requires_response' as const : 'resolved' as const, title: '家庭支持提醒' })), support.value.nextCursor, query.tab === 'requires_response' ? support.value.count.requiresResponse : support.value.count.resolved)
    return { view: 'learner_attention_center' as const, scope: 'learner_full' as const, learnerRef: query.learnerRef, accessAuditRef: decision.auditRef, tab: query.tab, sources: {
      familyAgreements: query.tab === 'unread' ? source('family_agreements', [], null, 0) : family,
      collaboration: query.tab === 'unread' ? source('collaboration', [], null, 0) : collab,
      periodicReports: report,
      parentSupport: query.tab === 'unread' ? source('parent_support', [], null, 0) : parentSupport,
    } }
  }

  private async readLearnerAttentionSummary(query: Extract<LearningProjectionQuery, { view: 'learner_attention_summary' }>) {
    if (query.actor.role !== 'student' || query.actor.actorId !== query.learnerRef || !isCanonicalNumericLearningRef(query.learnerRef, 'student') || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)) throw new LearningCoreError('invalid_command', '学生待办摘要查询无效')
    let decision: AuthorizationDecision
    try { decision = await this.access.authorize({ actor: query.actor, learnerRef: query.learnerRef, capability: 'learner_attention.read', context: query.context }) }
    catch { throw new LearningCoreError('dependency_unavailable', '学生待办授权暂时不可用') }
    if (decision.decision !== 'allow' || decision.capability !== 'learner_attention.read' || decision.projectionScope !== 'learner_full') throw new LearningCoreError('forbidden', '学生待办摘要未获授权')
    const [agreements, collaboration, reports, support] = await Promise.all([
      this.readAttentionSource(() => this.requireAttentionDependency(this.learningPlan, '家庭约定').countLearnerFamilyAgreements({ actor: query.actor, context: query.context })),
      this.readAttentionSource(() => this.requireAttentionDependency(this.collaboration, '协作提醒').countInbox({ actor: query.actor, learnerRef: query.learnerRef as `student:${number}`, context: query.context })),
      this.readAttentionSource(() => this.requireAttentionDependency(this.periodicNotifications, '周期报告').unreadCount({ learnerRef: query.learnerRef })),
      this.readAttentionSource(async () => {
        const result = await this.requireAttentionDependency(this.intervention, '家庭支持').progress({ view: 'learner_support_inbox_count', actor: query.actor, context: query.context })
        if (result.view !== 'learner_support_inbox_count' || result.learnerRef !== query.learnerRef) throw new LearningCoreError('dependency_unavailable', '家庭支持提醒返回无效')
        return result.count
      }),
    ])
    if ([agreements, collaboration, reports, support].every(result => result.partial)) throw new LearningCoreError('dependency_unavailable', '学生待办摘要暂时不可用')
    const unavailableSources: import('../public/v1').LearnerAttentionSource[] = []
    if (agreements.partial) unavailableSources.push('family_agreements')
    if (collaboration.partial) unavailableSources.push('collaboration')
    if (reports.partial) unavailableSources.push('periodic_reports')
    if (support.partial) unavailableSources.push('parent_support')
    const requiresResponseCount = agreements.partial || collaboration.partial || support.partial
      ? null
      : agreements.value.requiresResponse + collaboration.value.requiresResponse + support.value.requiresResponse
    const unreadNotificationCount = reports.partial ? null : reports.value
    return {
      view: 'learner_attention_summary' as const,
      scope: 'learner_full' as const,
      learnerRef: query.learnerRef,
      accessAuditRef: decision.auditRef,
      countStatus: unavailableSources.length === 0 ? 'complete' as const : 'partial' as const,
      requiresResponseCount,
      unreadNotificationCount,
      totalAttentionCount: requiresResponseCount === null || unreadNotificationCount === null ? null : requiresResponseCount + unreadNotificationCount,
      unavailableSources,
      asOf: query.context.occurredAt,
    }
  }

  private async readAttentionSource<T>(read: () => Promise<T>): Promise<{ partial: false; value: T } | { partial: true }> {
    try {
      return { partial: false, value: await read() }
    } catch (error) {
      if (error instanceof LearningCoreError && error.code !== 'dependency_unavailable') throw error
      return { partial: true }
    }
  }

  private attentionSourceAllowed(tab: 'requires_response' | 'unread' | 'resolved', source: 'family_agreements' | 'collaboration' | 'periodic_reports' | 'parent_support'): boolean {
    return tab === 'unread' ? source === 'periodic_reports' : source !== 'periodic_reports'
  }

  private requireAttentionDependency<T>(value: T | undefined, label: string): T {
    if (!value) throw new LearningCoreError('dependency_unavailable', `${label}模块暂时不可用`)
    return value
  }

  private async readPeriodicHistory(query: Extract<LearningProjectionQuery, { view: 'periodic_learning_summary_history' }>) {
    const { decision, audience, scope } = await this.authorizePeriodic(query)
    const limit = query.limit ?? 20
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new LearningCoreError('invalid_command', '阶段总结分页参数无效')
    const result = await this.requirePeriodicSummary().history({ learnerRef: query.learnerRef, audience, type: query.type, ...(query.cursor ? { cursor: query.cursor } : {}), limit })
    return { view: 'periodic_learning_summary_history' as const, scope, learnerRef: query.learnerRef, accessAuditRef: decision.auditRef, items: result.items, nextCursor: result.nextCursor }
  }

  private async readPeriodicDetail(query: Extract<LearningProjectionQuery, { view: 'periodic_learning_summary_detail' }>) {
    const { decision, audience, scope } = await this.authorizePeriodic(query)
    const summary = await this.requirePeriodicSummary().detail({ learnerRef: query.learnerRef, audience, summaryRef: query.summaryRef })
    if (!summary) throw new LearningCoreError('not_found', '阶段总结不存在')
    return { view: 'periodic_learning_summary_detail' as const, scope, learnerRef: query.learnerRef, accessAuditRef: decision.auditRef, summary }
  }

  private async readPeriodicRevisions(query: Extract<LearningProjectionQuery, { view: 'periodic_learning_summary_revisions' }>) {
    const { decision, audience, scope } = await this.authorizePeriodic(query)
    const revisions = await this.requirePeriodicSummary().revisions({ learnerRef: query.learnerRef, audience, summaryRef: query.summaryRef })
    if (!revisions) throw new LearningCoreError('not_found', '阶段总结不存在')
    return { view: 'periodic_learning_summary_revisions' as const, scope, learnerRef: query.learnerRef, accessAuditRef: decision.auditRef, revisions }
  }

  private async authorizePeriodic(query: Extract<LearningProjectionQuery, { view: 'periodic_learning_summary_history' | 'periodic_learning_summary_detail' | 'periodic_learning_summary_revisions' }>) {
    if (!['student', 'parent', 'teacher'].includes(query.actor.role) || !isCanonicalNumericLearningRef(query.actor.actorId, query.actor.role) || !isCanonicalNumericLearningRef(query.learnerRef, 'student') || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt) || (query.view === 'periodic_learning_summary_history' && !['stage', 'week', 'month'].includes(query.type)) || (query.view !== 'periodic_learning_summary_history' && !/^periodic-learning-summary:[A-Za-z0-9-][A-Za-z0-9:_-]{0,158}$/.test(query.summaryRef))) throw new LearningCoreError('invalid_command', '阶段总结查询无效')
    let decision: AuthorizationDecision
    try { decision = await this.access.authorize({ actor: query.actor, capability: 'periodic_learning_summary.read', learnerRef: query.learnerRef, context: query.context }) } catch { throw new LearningCoreError('dependency_unavailable', '阶段总结授权暂时不可用') }
    if (decision.decision === 'deny' || decision.capability !== 'periodic_learning_summary.read' || decision.learnerRef !== query.learnerRef || !decision.auditRef.trim()) throw new LearningCoreError('forbidden', '阶段总结未获授权')
    const audience: PeriodicSummaryAudience = query.actor.role === 'student' ? 'student' : query.actor.role === 'parent' ? 'guardian' : 'teacher'
    const scope = decision.projectionScope
    if ((audience === 'student' && scope !== 'learner_full') || (audience === 'guardian' && scope !== 'guardian_summary') || (audience === 'teacher' && scope !== 'instructor_summary')) throw new LearningCoreError('forbidden', '阶段总结授权范围无效')
    return { decision, audience, scope }
  }

  private requirePeriodicSummary(): PeriodicLearningSummarySource { if (!this.periodicSummary) throw new LearningCoreError('dependency_unavailable', '阶段总结模块暂时不可用'); return this.periodicSummary }

  private async readGuardianWrongQuestionSummary(
    query: GuardianWrongQuestionSummaryProjectionQuery,
  ): Promise<GuardianWrongQuestionSummaryProjection> {
    this.assertValidGuardianWrongQuestionSummaryQuery(query)
    let decision: AuthorizationDecision
    try {
      decision = await this.access.authorize({ ...query, capability: 'guardian_wrong_question_summary.read' })
    } catch {
      throw new LearningCoreError('dependency_unavailable', '家长错题概览授权暂时不可用')
    }
    if (
      decision.decision === 'deny'
      || decision.projectionScope !== 'guardian_summary'
      || decision.capability !== 'guardian_wrong_question_summary.read'
      || decision.learnerRef !== query.learnerRef
      || !decision.auditRef.trim()
    ) throw new LearningCoreError('forbidden', '家长错题概览未获授权')
    try {
      const summary = await this.requireGuardianWrongQuestionSummary().read({ learnerRef: query.learnerRef })
      if (summary.learnerRef !== query.learnerRef) throw new Error('summary learner mismatch')
      const { learnerRef: _learnerRef, ...sourceOutput } = summary
      const safe = this.readGuardianWrongQuestionSummaryOutput(sourceOutput)
      return { ...safe, view: 'guardian_wrong_question_summary', scope: 'guardian_summary', learnerRef: query.learnerRef, accessAuditRef: decision.auditRef }
    } catch { return { freshness: 'unavailable', subjects: [], view: 'guardian_wrong_question_summary', scope: 'guardian_summary', learnerRef: query.learnerRef, accessAuditRef: decision.auditRef } }
  }

  private async readLearnerPractice(query: LearnerPracticeProjectionQuery): Promise<LearnerPracticeProjection> {
    this.assertValidPracticeQuery(query)
    const decision = await this.authorize(query)
    this.assertValidDecision(query, decision)
    if (decision.decision === 'deny' || decision.projectionScope !== 'learner_full') {
      throw new LearningCoreError('forbidden', '学生练习推荐未获授权')
    }
    try {
      return {
        view: 'learner_practice', kind: query.kind, scope: 'learner_full', learnerRef: query.learnerRef,
        accessAuditRef: decision.auditRef,
        items: await this.requireLearnerPractice().read({ learnerRef: query.learnerRef, kind: query.kind }),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生练习推荐暂时不可用')
    }
  }

  private async readLearnerSyncPractice(query: LearnerSyncPracticeProjectionQuery): Promise<LearnerSyncPracticeProjection> {
    this.assertValidSyncPracticeQuery(query)
    const decision = await this.authorize(query)
    this.assertValidDecision(query, decision)
    if (decision.decision === 'deny' || decision.projectionScope !== 'learner_full') {
      throw new LearningCoreError('forbidden', '学生同步练习未获授权')
    }
    try {
      return {
        view: 'learner_sync_practice', scope: 'learner_full', learnerRef: query.learnerRef,
        accessAuditRef: decision.auditRef,
        courses: await this.requireLearnerSyncPractice().read({ learnerRef: query.learnerRef }),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生同步练习暂时不可用')
    }
  }

  private async readLearnerStudyAnalysis(
    query: LearnerStudyAnalysisProjectionQuery,
  ): Promise<LearnerStudyAnalysisProjection> {
    this.assertValidStudyAnalysisQuery(query)
    const decision = await this.authorize(query)
    this.assertValidDecision(query, decision)
    if (decision.decision === 'deny' || decision.projectionScope !== 'learner_full') {
      throw new LearningCoreError('forbidden', '学生学习分析未获授权')
    }
    try {
      const analysis = await this.requireLearnerStudyAnalysis().read({
        learnerRef: query.learnerRef,
        occurredAt: query.context.occurredAt,
      })
      return {
        view: 'learner_study_analysis',
        scope: 'learner_full',
        learnerRef: query.learnerRef,
        accessAuditRef: decision.auditRef,
        analysis,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生学习分析暂时不可用')
    }
  }

  private async readLearnerDashboard(
    query: LearnerDashboardProjectionQuery,
  ): Promise<LearnerDashboardProjection> {
    this.assertValidDashboardQuery(query)
    const decision = await this.authorize(query)
    this.assertValidDecision(query, decision)
    if (decision.decision === 'deny' || decision.projectionScope !== 'learner_full') {
      throw new LearningCoreError('forbidden', '学生学习看板未获授权')
    }
    const source = this.requireLearnerDashboard()
    try {
      const dashboard = await source.read({
        learnerRef: query.learnerRef,
        occurredAt: query.context.occurredAt,
      })
      if (dashboard.profile.userId <= 0 || dashboard.profile.userId !== Number(query.learnerRef.slice(8))) {
        throw new LearningCoreError('dependency_unavailable', '学生学习看板数据不一致')
      }
      return {
        view: 'learner_dashboard',
        scope: 'learner_full',
        learnerRef: query.learnerRef,
        accessAuditRef: decision.auditRef,
        dashboard,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生学习看板暂时不可用')
    }
  }

  private async readGuardianLearningOverview(
    query: GuardianLearningOverviewProjectionQuery,
  ): Promise<GuardianLearningOverviewProjection> {
    this.assertValidGuardianOverviewQuery(query)
    const decision = await this.authorize(query)
    this.assertValidDecision(query, decision)
    if (decision.decision === 'deny' || decision.projectionScope !== 'guardian_summary') {
      throw new LearningCoreError('forbidden', '家长学习概览未获授权')
    }
    const source = this.requireGuardianOverview()
    const occurredAt = new Date(query.context.occurredAt)
    const taskDateFrom = new Date(Date.UTC(
      occurredAt.getUTCFullYear(), occurredAt.getUTCMonth(), occurredAt.getUTCDate(),
    ))
    const taskDateUntil = new Date(taskDateFrom)
    taskDateUntil.setUTCDate(taskDateUntil.getUTCDate() + 8)
    const evidenceSince = new Date(occurredAt)
    evidenceSince.setUTCDate(evidenceSince.getUTCDate() - 30)
    try {
      const data = await source.read({
        learnerRef: query.learnerRef,
        taskDateFrom: taskDateFrom.toISOString(),
        taskDateUntil: taskDateUntil.toISOString(),
        evidenceSince: evidenceSince.toISOString(),
      })
      if (
        data.learnerRef !== query.learnerRef
        || !data.child.displayName.trim()
        || data.tasks.some(task => (
          !isCanonicalNumericLearningRef(task.taskRef, 'daily-task')
          || !task.title.trim()
          || !['pending', 'completed', 'skipped'].includes(task.status)
          || !this.isCanonicalUtcInstant(task.scheduledFor)
        ))
      ) {
        throw new LearningCoreError('dependency_unavailable', '家长学习概览数据不一致')
      }
      const weakCounts = new Map<string, { attempts: number; latestScore: number }>()
      const initialMastery = new Set<string>()
      let recentMicroAssessments = 0
      for (const fact of data.facts) {
        if (!['practice_submitted', 'teachback_submitted', 'task_completed'].includes(fact.behaviorType)) {
          throw new LearningCoreError('dependency_unavailable', '家长学习概览数据不一致')
        }
        if (fact.behaviorType === 'practice_submitted') recentMicroAssessments += 1
        for (const ref of fact.knowledgePointRefs) {
          if (!isCanonicalNumericLearningRef(ref, 'knowledge-point')) {
            throw new LearningCoreError('dependency_unavailable', '家长学习概览数据不一致')
          }
          if (fact.behaviorType === 'teachback_submitted' && fact.result.correct === true) {
            initialMastery.add(ref)
          } else if (fact.behaviorType === 'practice_submitted' && fact.result.correct !== true) {
            const current = weakCounts.get(ref) || { attempts: 0, latestScore: 0 }
            current.attempts += 1
            current.latestScore = Number.isFinite(Number(fact.result.score))
              ? Number(fact.result.score)
              : 0
            weakCounts.set(ref, current)
          }
        }
      }
      const knowledgePointRefs = [...new Set([...weakCounts.keys(), ...initialMastery])]
      const points = await source.findKnowledgePoints({ knowledgePointRefs })
      const byRef = new Map(points.map(point => [point.knowledgePointRef, point]))
      if (points.some(point => !knowledgePointRefs.includes(point.knowledgePointRef))) {
        throw new LearningCoreError('dependency_unavailable', '家长学习概览知识点不一致')
      }
      return {
        view: 'guardian_learning_overview',
        scope: 'guardian_summary',
        learnerRef: query.learnerRef,
        child: { ...data.child },
        summary: {
          pendingTasks: data.tasks.filter(task => task.status === 'pending').length,
          completedTasks: data.tasks.filter(task => task.status === 'completed').length,
          recentMicroAssessments,
          initialMasteryCount: initialMastery.size,
        },
        tasks: data.tasks.map(task => ({ ...task })),
        weakKnowledgePoints: [...weakCounts.entries()].map(([knowledgePointRef, stats]) => {
          const point = byRef.get(knowledgePointRef)
          return {
            knowledgePointRef,
            displayName: point?.displayName || knowledgePointRef,
            chapterTitle: point?.chapterTitle || '',
            ...stats,
            initialMastery: initialMastery.has(knowledgePointRef),
          }
        }),
        privacyBoundary: 'learning_summary_without_private_content',
        accessAuditRef: decision.auditRef,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '家长学习概览暂时不可用')
    }
  }

  private async readLearnerInsight(
    query: IndividualProjectionQuery,
  ): Promise<LearningProjectionResult> {
    this.assertValidQuery(query)
    const decision = await this.authorize(query)
    this.assertValidDecision(query, decision)
    if (decision.decision === 'deny') {
      throw new LearningCoreError('forbidden', 'Learner insight projection is not authorized')
    }
    try {
      const snapshot = await this.insights.snapshot({ learnerRef: query.learnerRef })
      const latestVersion = await this.freshness.latestVersion(query.learnerRef)
      this.assertValidSources(query.learnerRef, snapshot, latestVersion)
      const base = {
        view: 'learner_insight',
        learnerRef: snapshot.learnerRef,
        status: snapshot.status,
        sourceVersion: snapshot.sourceVersion,
        asOf: snapshot.asOf ?? null,
        correlationId: snapshot.correlationId ?? null,
        freshness: snapshot.sourceVersion === latestVersion ? 'current' : 'updating',
        masteryStatus: snapshot.status === 'insufficient_data'
          ? 'insufficient_data'
          : snapshot.masteryThroughSourceVersion && snapshot.sourceVersion === latestVersion
            ? 'current'
            : 'rebuild_required',
        accessAuditRef: decision.auditRef,
        activity: { ...snapshot.activity },
      } as const
      if (decision.projectionScope === 'guardian_summary') {
        return {
          ...base,
          scope: 'guardian_summary',
          knowledgePoints: snapshot.knowledgePoints.map(item => ({
            knowledgePointRef: item.knowledgePointRef,
            stage: item.stage,
            ...(item.masteryIndex === undefined ? {} : { masteryIndex: item.masteryIndex }),
            ...(item.masteryBand === undefined ? {} : { masteryBand: item.masteryBand }),
            ...(item.evidenceSummary === undefined ? {} : { evidenceSummary: { ...item.evidenceSummary } }),
            lastObservedAt: item.lastObservedAt,
          })),
        }
      }
      if (decision.projectionScope === 'instructor_summary') {
        return {
          ...base,
          scope: 'instructor_summary',
          knowledgePoints: snapshot.knowledgePoints.map(item => ({ ...item })),
          evidenceRefs: [...snapshot.recentEvidenceRefs],
          teachingScope: decision.teachingScope,
        }
      }
      return {
        ...base,
        scope: 'learner_full',
        knowledgePoints: snapshot.knowledgePoints.map(item => ({ ...item })),
        evidenceRefs: [...snapshot.recentEvidenceRefs],
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError(
        'dependency_unavailable',
        'Learner insight projection is unavailable',
      )
    }
  }

  private async readTeacherWorklist(
    query: TeacherWorklistProjectionQuery,
  ): Promise<TeacherWorklistProjection> {
    this.assertValidTeacherWorklistQuery(query)
    const roster = await this.readAuthorizedLearners(query)
    const classLearners = roster.learners.filter(learner => learner.assignments.some(
      assignment => assignment.classRef === query.classRef,
    ))
    if (classLearners.length === 0) {
      throw new LearningCoreError('forbidden', 'Teacher worklist is not authorized for this class')
    }
    const classNames = new Set<string>()
    for (const learner of classLearners) {
      if (
        !isCanonicalNumericLearningRef(learner.learnerRef, 'student')
        || !learner.displayName.trim()
      ) {
        throw new LearningCoreError('dependency_unavailable', 'Teacher worklist roster is inconsistent')
      }
      const assignment = learner.assignments.find(item => item.classRef === query.classRef)
      if (!assignment || !assignment.className.trim()) {
        throw new LearningCoreError('dependency_unavailable', 'Teacher worklist roster is inconsistent')
      }
      classNames.add(assignment.className.trim())
    }
    if (classNames.size !== 1) {
      throw new LearningCoreError('dependency_unavailable', 'Teacher worklist class is inconsistent')
    }
    try {
      const learners = await Promise.all(classLearners.map(async learner => {
        const [snapshot, latestVersion] = await Promise.all([
          this.insights.snapshot({ learnerRef: learner.learnerRef }),
          this.freshness.latestVersion(learner.learnerRef),
        ])
        return this.toTeacherWorklistLearner(learner, snapshot, latestVersion)
      }))
      return {
        view: 'teacher_worklist',
        scope: 'instructor_summary',
        classRef: query.classRef,
        className: [...classNames][0],
        accessAuditRef: roster.auditRef,
        learners: learners.sort((left, right) => (
          this.worklistPriority(left.attention) - this.worklistPriority(right.attention)
          || left.displayName.localeCompare(right.displayName, 'zh-Hans-CN')
          || left.learnerRef.localeCompare(right.learnerRef)
        )),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError(
        'dependency_unavailable',
        'Teacher worklist projection is unavailable',
      )
    }
  }

  private async readTeacherClassCourseProgress(
    query: TeacherClassCourseProgressProjectionQuery,
  ): Promise<TeacherClassCourseProgressProjection> {
    this.assertValidTeacherClassCourseProgressQuery(query)
    let authorized
    try {
      authorized = await this.access.listAuthorizedClasses({
        actor: query.actor,
        capability: 'teacher_class_context.read',
        context: query.context,
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '班级课程进度授权暂时不可用')
    }
    const classes = authorized.classes.filter(item => item.classRef === query.classRef)
    if (classes.length === 0) throw new LearningCoreError('forbidden', '教师未获授权读取该班级课程进度')
    if (classes.length !== 1 || !this.nonBlank(classes[0].displayName) || !this.nonBlank(authorized.auditRef)) {
      throw new LearningCoreError('invalid_state', '班级课程进度授权结果无效')
    }
    try {
      const snapshot = await this.requireTeacherClassCourseProgress().read({ classRef: query.classRef })
      const courses = snapshot.courses.map(course => this.safeTeacherClassCourseProgress(course))
      if (new Set(courses.map(course => course.courseRef)).size !== courses.length) {
        throw new TeacherClassCourseProgressInvalidStateError('duplicate_course')
      }
      if (courses.some(course => course.learnerCount !== classes[0].learnerCount)) {
        throw new TeacherClassCourseProgressInvalidStateError('roster_count_mismatch')
      }
      return {
        view: 'teacher_class_course_progress',
        scope: 'instructor_summary',
        classRef: query.classRef,
        className: classes[0].displayName.trim(),
        accessAuditRef: authorized.auditRef,
        courses,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof TeacherClassCourseProgressInvalidStateError) {
        throw new LearningCoreError('invalid_state', '班级课程进度数据无效')
      }
      throw new LearningCoreError('dependency_unavailable', '班级课程进度暂时不可用')
    }
  }

  private async readTeacherPreparationWorkspace(
    query: TeacherPreparationWorkspaceProjectionQuery,
  ): Promise<TeacherPreparationWorkspaceProjection> {
    this.assertValidTeacherPreparationWorkspaceQuery(query)
    const authorized = await this.authorizedTeacherClass(query)
    try {
      const snapshot = await this.requireTeacherClassCourseProgress().read({ classRef: query.classRef, includePreparation: true })
      const courses = snapshot.courses.map(course => {
        const safe = this.safeTeacherClassCourseProgress(course)
        if (!course.lessons) throw new TeacherClassCourseProgressInvalidStateError('missing_workspace_lessons')
        const lessons = course.lessons.map(lesson => this.safeTeacherPreparationLesson(lesson, safe.learnerCount))
        if (new Set(lessons.map(lesson => lesson.lessonRef)).size !== lessons.length || lessons.length !== safe.totalLessons || lessons.reduce((sum, lesson) => sum + lesson.completedLessonSlots, 0) !== safe.completedLessonSlots) {
          throw new TeacherClassCourseProgressInvalidStateError('invalid_workspace_aggregate')
        }
        return { ...safe, lessons }
      })
      if (new Set(courses.map(course => course.courseRef)).size !== courses.length || courses.some(course => course.learnerCount !== authorized.learnerCount)) {
        throw new TeacherClassCourseProgressInvalidStateError('invalid_workspace_roster')
      }
      return { view: 'teacher_preparation_workspace', scope: 'instructor_summary', classRef: query.classRef, className: authorized.className, accessAuditRef: authorized.auditRef, courses }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof TeacherClassCourseProgressInvalidStateError) throw new LearningCoreError('invalid_state', '备课工作区数据无效')
      throw new LearningCoreError('dependency_unavailable', '备课工作区暂时不可用')
    }
  }

  private async readTeacherClassTeachingReviewLatest(
    query: TeacherClassTeachingReviewLatestProjectionQuery,
  ): Promise<TeacherClassTeachingReviewLatestProjection> {
    this.assertValidTeacherClassTeachingReviewQuery(query)
    const authorized = await this.authorizedTeacherClassTeachingReview(query)
    try {
      const review = await this.requireClassTeachingReviews().latest({ actor: query.actor, classRef: query.classRef, context: query.context })
      return { view: query.view, scope: 'instructor_summary', classRef: query.classRef, accessAuditRef: authorized.auditRef, review }
    } catch (error) { this.throwClassTeachingReviewReadError(error) }
  }

  private async readTeacherClassTeachingReviewHistory(
    query: TeacherClassTeachingReviewHistoryProjectionQuery,
  ): Promise<TeacherClassTeachingReviewHistoryProjection> {
    this.assertValidTeacherClassTeachingReviewQuery(query)
    const authorized = await this.authorizedTeacherClassTeachingReview(query)
    try {
      const reviews = await this.requireClassTeachingReviews().history({ actor: query.actor, classRef: query.classRef, context: query.context })
      return { view: query.view, scope: 'instructor_summary', classRef: query.classRef, accessAuditRef: authorized.auditRef, reviews }
    } catch (error) { this.throwClassTeachingReviewReadError(error) }
  }

  private async readTeacherClassTeachingReviewDetail(
    query: TeacherClassTeachingReviewDetailProjectionQuery,
  ): Promise<TeacherClassTeachingReviewDetailProjection> {
    this.assertValidTeacherClassTeachingReviewQuery(query)
    if (!this.isClassTeachingReviewRef(query.reviewRef)) throw new LearningCoreError('invalid_command', '班级教学复盘标识无效')
    const authorized = await this.authorizedTeacherClassTeachingReview(query)
    try {
      const review = await this.requireClassTeachingReviews().readReview({ actor: query.actor, classRef: query.classRef, reviewRef: query.reviewRef, context: query.context })
      return { view: query.view, scope: 'instructor_summary', classRef: query.classRef, accessAuditRef: authorized.auditRef, review }
    } catch (error) { this.throwClassTeachingReviewReadError(error) }
  }

  private async readTeacherClassTeachingReviewRevisions(
    query: TeacherClassTeachingReviewRevisionsProjectionQuery,
  ): Promise<TeacherClassTeachingReviewRevisionsProjection> {
    this.assertValidTeacherClassTeachingReviewQuery(query)
    if (!this.isClassTeachingReviewRef(query.reviewRef)) throw new LearningCoreError('invalid_command', '班级教学复盘标识无效')
    const authorized = await this.authorizedTeacherClassTeachingReview(query)
    try {
      const reviews = await this.requireClassTeachingReviews().readRevisions({ actor: query.actor, classRef: query.classRef, reviewRef: query.reviewRef, context: query.context })
      return { view: query.view, scope: 'instructor_summary', classRef: query.classRef, accessAuditRef: authorized.auditRef, reviews }
    } catch (error) { this.throwClassTeachingReviewReadError(error) }
  }

  private async readTeacherClassTeachingReviewJob(
    query: TeacherClassTeachingReviewJobProjectionQuery,
  ): Promise<TeacherClassTeachingReviewJobProjection> {
    this.assertValidTeacherClassTeachingReviewJobQuery(query)
    const authorized = await this.authorizedTeacherClassTeachingReviewJob(query)
    try {
      const job = await this.requireClassTeachingReviews().readJob({ actor: query.actor, jobRef: query.jobRef, context: query.context })
      return { view: query.view, scope: 'instructor_summary', accessAuditRef: authorized.auditRef, job }
    } catch (error) { this.throwClassTeachingReviewReadError(error) }
  }

  private async readTeacherPaperBatchResult(
    query: TeacherPaperBatchResultProjectionQuery,
  ): Promise<TeacherPaperBatchResultProjection> {
    this.assertValidTeacherPaperBatchResultQuery(query)
    try {
      const result = await this.requireTeacherPaperBatchResults().read({
        actor: query.actor,
        batchRef: query.batchRef,
        context: query.context,
      })
      return this.safeTeacherPaperBatchResult(result)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师试卷批次结果暂时不可用')
    }
  }

  private async authorizedTeacherClass(query: TeacherPreparationWorkspaceProjectionQuery & { actor: { actorId: string; role: 'teacher' } }): Promise<{ className: string; learnerCount: number; auditRef: string }> {
    let authorized
    try {
      authorized = await this.access.listAuthorizedClasses({ actor: query.actor, capability: 'teacher_class_context.read', context: query.context })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '备课工作区授权暂时不可用')
    }
    const classes = authorized.classes.filter(item => item.classRef === query.classRef)
    if (classes.length === 0) throw new LearningCoreError('forbidden', '教师未获授权读取该班级备课工作区')
    if (classes.length !== 1 || !this.nonBlank(classes[0].displayName) || !Number.isSafeInteger(classes[0].learnerCount) || classes[0].learnerCount < 0 || !this.nonBlank(authorized.auditRef)) throw new LearningCoreError('invalid_state', '备课工作区授权结果无效')
    return { className: classes[0].displayName.trim(), learnerCount: classes[0].learnerCount, auditRef: authorized.auditRef }
  }

  private async readAuthorizedLearners(query: TeacherWorklistProjectionQuery) {
    try {
      const roster = await this.access.listAuthorizedLearners({
        actor: query.actor,
        capability: 'learner_insight.read',
        context: query.context,
      })
      if (!roster.auditRef.trim()) {
        throw new LearningCoreError('dependency_unavailable', 'Teacher worklist authorization is inconsistent')
      }
      return roster
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError(
        'dependency_unavailable',
        'Teacher worklist authorization is unavailable',
      )
    }
  }

  private async authorize(query: IndividualProjectionQuery | LearnerDashboardProjectionQuery | LearnerStudyAnalysisProjectionQuery | LearnerPracticeProjectionQuery | LearnerSyncPracticeProjectionQuery | LearnerActivityTimelineProjectionQuery | LearnerActivityCalendarProjectionQuery | LearnerActivityDetailProjectionQuery | GuardianLearningOverviewProjectionQuery) {
    try {
      return await this.access.authorize({
        actor: query.actor,
        capability: query.view === 'learner_activity_timeline' || query.view === 'learner_activity_calendar' || query.view === 'learner_activity_detail'
          ? 'learner_activity.read'
          : 'learner_insight.read',
        learnerRef: query.learnerRef,
        context: query.context,
      })
    } catch {
      throw new LearningCoreError(
        'dependency_unavailable',
        'Learner insight authorization is unavailable',
      )
    }
  }

  private assertValidQuery(query: IndividualProjectionQuery): void {
    if (
      query.view !== 'learner_insight'
      || !isCanonicalNumericLearningRef(query.actor.actorId, query.actor.role)
      || !isCanonicalNumericLearningRef(query.learnerRef, 'student')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningCoreError('invalid_command', 'Learning projection query is invalid')
    }
  }

  private assertValidDashboardQuery(query: LearnerDashboardProjectionQuery): void {
    if (
      query.view !== 'learner_dashboard'
      || query.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')
      || query.actor.actorId !== query.learnerRef
      || !isCanonicalNumericLearningRef(query.learnerRef, 'student')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningCoreError('invalid_command', '学生学习看板查询无效')
    }
  }

  private assertValidStudyAnalysisQuery(query: LearnerStudyAnalysisProjectionQuery): void {
    if (
      query.view !== 'learner_study_analysis'
      || query.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')
      || query.actor.actorId !== query.learnerRef
      || !isCanonicalNumericLearningRef(query.learnerRef, 'student')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningCoreError('invalid_command', '学生学习分析查询无效')
    }
  }

  private assertValidPracticeQuery(query: LearnerPracticeProjectionQuery): void {
    if (
      query.view !== 'learner_practice' || !['smart', 'special'].includes(query.kind)
      || query.actor.role !== 'student' || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')
      || query.actor.actorId !== query.learnerRef || !isCanonicalNumericLearningRef(query.learnerRef, 'student')
      || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) throw new LearningCoreError('invalid_command', '学生练习查询无效')
  }

  private assertValidSyncPracticeQuery(query: LearnerSyncPracticeProjectionQuery): void {
    if (
      query.view !== 'learner_sync_practice'
      || query.actor.role !== 'student' || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')
      || query.actor.actorId !== query.learnerRef || !isCanonicalNumericLearningRef(query.learnerRef, 'student')
      || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) throw new LearningCoreError('invalid_command', '学生同步练习查询无效')
  }

  private assertValidActivityTimelineQuery(query: LearnerActivityTimelineProjectionQuery): void {
    const limit = query.limit ?? 20
    if (query.view !== 'learner_activity_timeline' || query.actor.role !== 'student' || query.actor.actorId !== query.learnerRef) {
      throw new LearningCoreError('forbidden', '学习足迹仅限学生本人读取')
    }
    if (!isCanonicalNumericLearningRef(query.actor.actorId, 'student') || !isCanonicalNumericLearningRef(query.learnerRef, 'student') || !['all', 'practice'].includes(query.filter) || !Number.isSafeInteger(limit) || limit < 1 || limit > 20 || (query.from !== undefined && !this.isCanonicalUtcInstant(query.from)) || (query.until !== undefined && !this.isCanonicalUtcInstant(query.until)) || (query.from !== undefined && query.until !== undefined && query.from >= query.until) || (query.cursor !== undefined && !/^learning-activity:[0-9a-f-]{36}$/i.test(query.cursor)) || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)) throw new LearningCoreError('invalid_command', '学生学习足迹查询无效')
  }

  private assertValidActivityCalendarQuery(query: LearnerActivityCalendarProjectionQuery): void {
    if (query.view !== 'learner_activity_calendar' || query.actor.role !== 'student' || query.actor.actorId !== query.learnerRef) throw new LearningCoreError('forbidden', '学习足迹仅限学生本人读取')
    if (!isCanonicalNumericLearningRef(query.actor.actorId, 'student') || !isCanonicalNumericLearningRef(query.learnerRef, 'student') || !/^\d{4}-(0[1-9]|1[0-2])$/.test(query.month) || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)) throw new LearningCoreError('invalid_command', '学生学习日历查询无效')
  }

  private assertValidActivityDetailQuery(query: LearnerActivityDetailProjectionQuery): void {
    if (query.view !== 'learner_activity_detail' || query.actor.role !== 'student' || query.actor.actorId !== query.learnerRef) throw new LearningCoreError('forbidden', '学习足迹仅限学生本人读取')
    if (!isCanonicalNumericLearningRef(query.actor.actorId, 'student') || !isCanonicalNumericLearningRef(query.learnerRef, 'student') || typeof query.activityRef !== 'string' || query.activityRef.length < 30 || query.activityRef.length > 2048 || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)) throw new LearningCoreError('invalid_command', '学生学习足迹详情查询无效')
  }

  private assertValidGuardianOverviewQuery(query: GuardianLearningOverviewProjectionQuery): void {
    if (
      query.view !== 'guardian_learning_overview'
      || query.actor.role !== 'parent'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'parent')
      || !isCanonicalNumericLearningRef(query.learnerRef, 'student')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningCoreError('invalid_command', '家长学习概览查询无效')
    }
  }

  private assertValidGuardianWrongQuestionSummaryQuery(query: GuardianWrongQuestionSummaryProjectionQuery): void {
    if (
      query.view !== 'guardian_wrong_question_summary' || query.actor.role !== 'parent'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'parent')
      || !isCanonicalNumericLearningRef(query.learnerRef, 'student')
      || !query.context.requestId.trim() || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) throw new LearningCoreError('invalid_command', '家长错题概览查询无效')
  }

  private assertValidTeacherWorklistQuery(query: TeacherWorklistProjectionQuery): void {
    if (
      query.actor.role !== 'teacher'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'teacher')
      || !isCanonicalNumericLearningRef(query.classRef, 'class')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningCoreError('invalid_command', 'Teacher worklist projection query is invalid')
    }
  }

  private assertValidTeacherClassCourseProgressQuery(
    query: TeacherClassCourseProgressProjectionQuery,
  ): asserts query is TeacherClassCourseProgressProjectionQuery & { actor: { actorId: string; role: 'teacher' } } {
    if (
      query.view !== 'teacher_class_course_progress'
      || query.actor.role !== 'teacher'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'teacher')
      || !isCanonicalNumericLearningRef(query.classRef, 'class')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) throw new LearningCoreError('invalid_command', '班级课程进度查询无效')
  }

  private assertValidTeacherPreparationWorkspaceQuery(query: TeacherPreparationWorkspaceProjectionQuery): asserts query is TeacherPreparationWorkspaceProjectionQuery & { actor: { actorId: string; role: 'teacher' } } {
    if (query.view !== 'teacher_preparation_workspace' || query.actor.role !== 'teacher' || !isCanonicalNumericLearningRef(query.actor.actorId, 'teacher') || !isCanonicalNumericLearningRef(query.classRef, 'class') || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)) throw new LearningCoreError('invalid_command', '备课工作区查询无效')
  }

  private assertValidTeacherClassTeachingReviewQuery(query: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: import('../../access/public/v1').LearningAccessContext }): void {
    if (query.actor.role !== 'teacher' || !isCanonicalNumericLearningRef(query.actor.actorId, 'teacher') || !isCanonicalNumericLearningRef(query.classRef, 'class') || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)) throw new LearningCoreError('invalid_command', '班级教学复盘查询无效')
  }

  private assertValidTeacherClassTeachingReviewJobQuery(query: TeacherClassTeachingReviewJobProjectionQuery): asserts query is TeacherClassTeachingReviewJobProjectionQuery & { actor: { actorId: string; role: 'teacher' } } {
    if (query.actor.role !== 'teacher' || !isCanonicalNumericLearningRef(query.actor.actorId, 'teacher') || !/^class-teaching-review-job:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(query.jobRef) || !query.context.requestId.trim() || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)) throw new LearningCoreError('invalid_command', '班级教学复盘任务查询无效')
  }

  private assertValidTeacherPaperBatchResultQuery(query: TeacherPaperBatchResultProjectionQuery): void {
    if (query.view !== 'teacher_paper_batch_result' || query.actor.role !== 'teacher'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'teacher')
      || !/^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(query.batchRef)
      || !query.context.requestId.trim() || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)) {
      throw new LearningCoreError('invalid_command', '教师试卷批次结果查询无效')
    }
  }

  private safeTeacherPaperBatchResult(value: unknown): TeacherPaperBatchResultProjection {
    const result = value as {
      batchRef?: unknown
      stateVersion?: unknown
      aggregate?: {
        fixedItemCount?: unknown
        buckets?: Record<string, unknown>
      }
    }
    const buckets = result.aggregate?.buckets
    const names = ['finalized', 'unconfirmed', 'unavailable', 'failed', 'abandoned', 'expired', 'access_revoked'] as const
    if (!/^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(result.batchRef))
      || !Number.isSafeInteger(result.stateVersion) || (result.stateVersion as number) < 1
      || !Number.isSafeInteger(result.aggregate?.fixedItemCount) || (result.aggregate?.fixedItemCount as number) < 2 || (result.aggregate?.fixedItemCount as number) > 60
      || !buckets || Array.isArray(buckets) || Object.keys(buckets).length !== names.length || names.some(name => !Number.isSafeInteger(buckets[name]) || (buckets[name] as number) < 0)
      || names.reduce((total, name) => total + (buckets?.[name] as number), 0) !== result.aggregate?.fixedItemCount) {
      throw new LearningCoreError('dependency_unavailable', '教师试卷批次结果数据无效')
    }
    const fixedItemCount = result.aggregate!.fixedItemCount as number
    const safeBuckets = buckets as Record<string, number>
    return {
      view: 'teacher_paper_batch_result',
      batchRef: result.batchRef as string,
      stateVersion: result.stateVersion as number,
      fixedItemCount,
      availability: {
        finalizedItemCount: safeBuckets.finalized,
        unconfirmedItemCount: safeBuckets.unconfirmed,
        unavailableItemCount: safeBuckets.unavailable,
        failedItemCount: safeBuckets.failed,
        abandonedItemCount: safeBuckets.abandoned,
        expiredItemCount: safeBuckets.expired,
        redactedItemCount: safeBuckets.access_revoked,
      },
    }
  }

  private async authorizedTeacherClassTeachingReview(query: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: import('../../access/public/v1').LearningAccessContext }): Promise<{ auditRef: string }> {
    let authorized
    try {
      authorized = await this.access.listAuthorizedClasses({ actor: query.actor, capability: 'teacher_class_context.read', context: query.context })
    } catch (error) { this.throwClassTeachingReviewReadError(error) }
    const classes = authorized.classes.filter(item => item.classRef === query.classRef)
    if (classes.length === 0) throw this.hiddenClassTeachingReview()
    if (classes.length !== 1 || !this.nonBlank(authorized.auditRef)) throw new LearningCoreError('invalid_state', '班级教学复盘授权结果无效')
    return { auditRef: authorized.auditRef }
  }

  private async authorizedTeacherClassTeachingReviewJob(query: TeacherClassTeachingReviewJobProjectionQuery): Promise<{ auditRef: string }> {
    let authorized
    try {
      authorized = await this.access.listAuthorizedClasses({ actor: query.actor, capability: 'teacher_class_context.read', context: query.context })
    } catch (error) { this.throwClassTeachingReviewReadError(error) }
    if (!authorized.classes.length) throw this.hiddenClassTeachingReview()
    if (!this.nonBlank(authorized.auditRef)) throw new LearningCoreError('invalid_state', '班级教学复盘授权结果无效')
    return { auditRef: authorized.auditRef }
  }

  private requireClassTeachingReviews(): ClassTeachingReviewApi {
    if (!this.classTeachingReviews) throw new LearningCoreError('dependency_unavailable', '班级教学复盘模块暂时不可用')
    return this.classTeachingReviews
  }

  private requireTeacherPaperBatchResults(): Pick<PaperAssessmentBatchResultReader, 'read'> {
    if (!this.teacherPaperBatchResults) throw new LearningCoreError('dependency_unavailable', '教师试卷批次结果模块暂时不可用')
    return this.teacherPaperBatchResults
  }

  private isClassTeachingReviewRef(value: string): boolean {
    return /^class-teaching-review:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  }

  private throwClassTeachingReviewReadError(error: unknown): never {
    const code = (error as { code?: unknown })?.code
    if (code === 'forbidden' || code === 'access_revoked' || code === 'authorization_revoked' || code === 'not_found') throw this.hiddenClassTeachingReview()
    throw error
  }

  private hiddenClassTeachingReview(): LearningCoreError {
    return new LearningCoreError('not_found', '班级教学复盘不存在')
  }

  private assertValidDecision(
    query: IndividualProjectionQuery | LearnerDashboardProjectionQuery | LearnerStudyAnalysisProjectionQuery | LearnerPracticeProjectionQuery | LearnerSyncPracticeProjectionQuery | LearnerActivityTimelineProjectionQuery | LearnerActivityCalendarProjectionQuery | LearnerActivityDetailProjectionQuery | GuardianLearningOverviewProjectionQuery,
    decision: AuthorizationDecision,
  ): void {
    const unsupportedSubjectOnlyProjection = decision.decision === 'allow'
      && decision.projectionScope === 'instructor_summary'
      && !decision.teachingScope.assignments.some(
        assignment => assignment.coverage === 'class_summary',
      )
    if (
      decision.capability !== (query.view === 'learner_activity_timeline' || query.view === 'learner_activity_calendar' || query.view === 'learner_activity_detail'
        ? 'learner_activity.read'
        : 'learner_insight.read')
      || decision.learnerRef !== query.learnerRef
      || !decision.auditRef.trim()
      || unsupportedSubjectOnlyProjection
    ) {
      throw new LearningCoreError(
        'dependency_unavailable',
        'Learner insight authorization result is inconsistent',
      )
    }
  }

  private assertValidSources(
    learnerRef: string,
    snapshot: LearnerInsightSnapshot,
    latestVersion: number,
  ): void {
    if (
      snapshot.learnerRef !== learnerRef
      || !Number.isInteger(snapshot.sourceVersion)
      || snapshot.sourceVersion < 0
      || !Number.isInteger(latestVersion)
      || latestVersion < snapshot.sourceVersion
    ) {
      throw new LearningCoreError(
        'dependency_unavailable',
        'Learner insight projection source is inconsistent',
      )
    }
  }

  private requireGuardianOverview(): GuardianLearningOverviewSource {
    if (!this.guardianOverview) {
      throw new LearningCoreError('dependency_unavailable', '家长学习概览模块暂时不可用')
    }
    return this.guardianOverview
  }

  private requireGuardianWrongQuestionSummary(): GuardianWrongQuestionSummarySource {
    if (!this.guardianWrongQuestionSummary) throw new LearningCoreError('dependency_unavailable', '家长错题概览模块暂时不可用')
    return this.guardianWrongQuestionSummary
  }

  private readGuardianWrongQuestionSummaryOutput(value: unknown): { freshness: 'unavailable'; subjects: [] } | {
    child: { displayName: string }; generatedAt: string; freshness: 'current'; subjects: Array<{ subject: string; totalWrong: number; pendingCorrection: number; corrected: number; unclassifiedWrong: number; updatedAt: string; knowledgePoints: Array<{ name: string; totalWrong: number; pendingCorrection: number; corrected: number; updatedAt: string }> }>
  } {
    if (this.isExactRecord(value, ['freshness', 'subjects']) && value.freshness === 'unavailable' && Array.isArray(value.subjects) && value.subjects.length === 0) return { freshness: 'unavailable', subjects: [] }
    if (!this.isExactRecord(value, ['child', 'generatedAt', 'freshness', 'subjects']) || value.freshness !== 'current' || !this.isExactRecord(value.child, ['displayName']) || !this.nonBlank(value.child.displayName) || !this.isCanonicalUtcInstant(value.generatedAt as string) || !Array.isArray(value.subjects)) throw new Error('invalid summary')
    const generatedAt = value.generatedAt as string
    const displayName = value.child.displayName as string
    const subjects = value.subjects.map(subject => {
      if (!this.isExactRecord(subject, ['subject', 'totalWrong', 'pendingCorrection', 'corrected', 'unclassifiedWrong', 'updatedAt', 'knowledgePoints']) || !this.nonBlank(subject.subject) || !this.count(subject.totalWrong) || !this.count(subject.pendingCorrection) || !this.count(subject.corrected) || !this.count(subject.unclassifiedWrong) || subject.totalWrong !== subject.pendingCorrection + subject.corrected || subject.unclassifiedWrong > subject.totalWrong || !this.isCanonicalUtcInstant(subject.updatedAt as string) || !Array.isArray(subject.knowledgePoints)) throw new Error('invalid subject')
      const knowledgePoints = subject.knowledgePoints.map(point => { if (!this.isExactRecord(point, ['name', 'totalWrong', 'pendingCorrection', 'corrected', 'updatedAt']) || !this.nonBlank(point.name) || !this.count(point.totalWrong) || !this.count(point.pendingCorrection) || !this.count(point.corrected) || point.totalWrong !== point.pendingCorrection + point.corrected || !this.isCanonicalUtcInstant(point.updatedAt as string)) throw new Error('invalid point'); return { name: point.name.trim(), totalWrong: point.totalWrong, pendingCorrection: point.pendingCorrection, corrected: point.corrected, updatedAt: point.updatedAt as string } })
      return { subject: subject.subject.trim(), totalWrong: subject.totalWrong, pendingCorrection: subject.pendingCorrection, corrected: subject.corrected, unclassifiedWrong: subject.unclassifiedWrong, updatedAt: subject.updatedAt as string, knowledgePoints }
    })
    return { child: { displayName: displayName.trim() }, generatedAt, freshness: 'current', subjects }
  }

  private isExactRecord(value: unknown, keys: string[]): value is Record<string, unknown> { return typeof value === 'object' && value !== null && Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key)) }
  private nonBlank(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }
  private count(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }

  private requireLearnerDashboard(): LearnerDashboardSource {
    if (!this.learnerDashboard) {
      throw new LearningCoreError('dependency_unavailable', '学生学习看板模块暂时不可用')
    }
    return this.learnerDashboard
  }

  private requireLearnerStudyAnalysis(): LearnerStudyAnalysisSource {
    if (!this.learnerStudyAnalysis) {
      throw new LearningCoreError('dependency_unavailable', '学生学习分析模块暂时不可用')
    }
    return this.learnerStudyAnalysis
  }

  private requireLearnerPractice(): LearnerPracticeSource {
    if (!this.learnerPractice) throw new LearningCoreError('dependency_unavailable', '学生练习模块暂时不可用')
    return this.learnerPractice
  }

  private requireLearnerSyncPractice(): LearnerSyncPracticeSource {
    if (!this.learnerSyncPractice) throw new LearningCoreError('dependency_unavailable', '学生同步练习模块暂时不可用')
    return this.learnerSyncPractice
  }

  private requireLearnerActivity(): LearnerActivityTimelineSource {
    if (!this.learnerActivity) throw new LearningCoreError('dependency_unavailable', '学生学习足迹模块暂时不可用')
    return this.learnerActivity
  }

  private requireTeacherClassCourseProgress(): TeacherClassCourseProgressSource {
    if (!this.teacherClassCourseProgress) {
      throw new LearningCoreError('dependency_unavailable', '班级课程进度模块暂时不可用')
    }
    return this.teacherClassCourseProgress
  }

  private safeTeacherClassCourseProgress(course: {
    courseRef: string
    courseTitle: string
    learnerCount: number
    totalLessons: number
    totalLessonSlots: number
    completedLessonSlots: number
    completionRate: number
  }) {
    const values = [
      course.learnerCount,
      course.totalLessons,
      course.totalLessonSlots,
      course.completedLessonSlots,
      course.completionRate,
    ]
    if (
      !isCanonicalNumericLearningRef(course.courseRef, 'course')
      || !this.nonBlank(course.courseTitle)
      || !values.every(value => Number.isSafeInteger(value) && value >= 0)
      || course.totalLessonSlots !== course.learnerCount * course.totalLessons
      || course.completedLessonSlots > course.totalLessonSlots
      || course.completionRate !== (course.totalLessonSlots === 0
        ? 0
        : Math.round(course.completedLessonSlots / course.totalLessonSlots * 100))
    ) throw new TeacherClassCourseProgressInvalidStateError('invalid_course_aggregate')
    return {
      courseRef: course.courseRef,
      courseTitle: course.courseTitle.trim(),
      learnerCount: course.learnerCount,
      totalLessons: course.totalLessons,
      totalLessonSlots: course.totalLessonSlots,
      completedLessonSlots: course.completedLessonSlots,
      completionRate: course.completionRate,
    }
  }

  private safeTeacherPreparationLesson(lesson: {
    lessonRef: string
    lessonTitle: string
    totalLessonSlots: number
    completedLessonSlots: number
    completionRate: number
    availableQuestionCount: number
  }, learnerCount: number) {
    if (!isCanonicalNumericLearningRef(lesson.lessonRef, 'lesson') || !this.nonBlank(lesson.lessonTitle) || ![lesson.totalLessonSlots, lesson.completedLessonSlots, lesson.completionRate, lesson.availableQuestionCount].every(value => Number.isSafeInteger(value) && value >= 0) || lesson.totalLessonSlots !== learnerCount || lesson.completedLessonSlots > lesson.totalLessonSlots || lesson.completionRate !== (lesson.totalLessonSlots === 0 ? 0 : Math.round(lesson.completedLessonSlots / lesson.totalLessonSlots * 100))) throw new TeacherClassCourseProgressInvalidStateError('invalid_workspace_lesson')
    return { lessonRef: lesson.lessonRef, lessonTitle: lesson.lessonTitle.trim(), totalLessonSlots: lesson.totalLessonSlots, completedLessonSlots: lesson.completedLessonSlots, completionRate: lesson.completionRate, availableQuestionCount: lesson.availableQuestionCount }
  }

  private toTeacherWorklistLearner(
    learner: { learnerRef: string; displayName: string },
    snapshot: LearnerInsightSnapshot,
    latestVersion: number,
  ): TeacherWorklistLearnerProjection {
    this.assertValidSources(learner.learnerRef, snapshot, latestVersion)
    if (
      (snapshot.status !== 'insufficient_data' && snapshot.status !== 'observed')
      || (snapshot.asOf !== undefined && !this.isCanonicalUtcInstant(snapshot.asOf))
    ) {
      throw new LearningCoreError('dependency_unavailable', 'Teacher worklist insight is inconsistent')
    }
    const stages = {
      needsReinforcement: 0,
      awaitingTeachback: 0,
      initialMastery: 0,
      stableMastery: 0,
    }
    for (const point of snapshot.knowledgePoints) {
      if (!isCanonicalNumericLearningRef(point.knowledgePointRef, 'knowledge-point')) {
        throw new LearningCoreError('dependency_unavailable', 'Teacher worklist insight is inconsistent')
      }
      if (point.stage === 'needs_reinforcement') stages.needsReinforcement += 1
      else if (point.stage === 'awaiting_teachback') stages.awaitingTeachback += 1
      else if (point.stage === 'initial_mastery') stages.initialMastery += 1
      else if (point.stage === 'stable_mastery') stages.stableMastery += 1
      else if (point.stage !== 'insufficient_data') {
        throw new LearningCoreError('dependency_unavailable', 'Teacher worklist insight is inconsistent')
      }
    }
    const attention = stages.needsReinforcement > 0
      ? 'needs_reinforcement' as const
      : stages.awaitingTeachback > 0
        ? 'awaiting_teachback' as const
        : snapshot.status === 'insufficient_data'
          ? 'insufficient_data' as const
          : 'none' as const
    return {
      learnerRef: learner.learnerRef,
      displayName: learner.displayName.trim(),
      attention,
      freshness: snapshot.sourceVersion === latestVersion ? 'current' : 'updating',
      asOf: snapshot.asOf ?? null,
      stages,
    }
  }

  private worklistPriority(attention: TeacherWorklistLearnerProjection['attention']): number {
    return ['needs_reinforcement', 'awaiting_teachback', 'insufficient_data', 'none']
      .indexOf(attention)
  }

  private isCanonicalUtcInstant(value: string): boolean {
    const timestamp = Date.parse(value)
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
  }
}

import {
  TeacherTaskScopeResolutionService,
  type TeacherTaskLegacyContent,
  type TeacherTaskScopeBinding,
  type TeacherTaskScopeResolutionRecord,
  type TeacherTaskScopeResolutionStore,
  type TeacherTaskVersionedContent,
} from '../implementation/teacher-task-scope-resolution'

export class InMemoryTeacherTaskScopeResolver extends TeacherTaskScopeResolutionService {
  constructor(
    input: { bindings?: TeacherTaskScopeBinding[]; versionedContent?: TeacherTaskVersionedContent[]; legacyContent?: TeacherTaskLegacyContent[] } = {},
    now?: () => Date,
  ) {
    const records = new Map<string, TeacherTaskScopeResolutionRecord>()
    const byRef = new Map<string, TeacherTaskScopeResolutionRecord>()
    const store: TeacherTaskScopeResolutionStore = {
      findByIdempotencyKey: async key => records.get(key),
      findByResolutionRef: async ref => byRef.get(ref),
      save: async record => { records.set(record.idempotencyKey, record); byRef.set(record.resolutionRef, record) },
      resolveVersionedContent: async selection => input.versionedContent?.find(item => item.documentVersionRef === selection.documentVersionRef
        && (selection.outlineVersionRef === undefined || item.outlineVersionRef === selection.outlineVersionRef)
        && (selection.sectionVersionRef === undefined || item.sectionVersionRef === selection.sectionVersionRef)),
      resolveLegacyContent: async selection => input.legacyContent?.find(item => item.documentRef === selection.documentRef
        && (selection.outlineRef === undefined || item.outlineRef === selection.outlineRef)
        && (selection.sectionRef === undefined || item.sectionRef === selection.sectionRef)),
      findBinding: async ref => input.bindings?.find(item => item.bindingRef === ref),
    }
    super(store, now)
  }
}

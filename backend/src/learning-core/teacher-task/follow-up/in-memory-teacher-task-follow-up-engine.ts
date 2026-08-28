import { TeacherTaskFollowUpEngine, type TeacherTaskFollowUpItem, type TeacherTaskFollowUpStore } from './teacher-task-follow-up-engine'

export class InMemoryTeacherTaskFollowUpEngine extends TeacherTaskFollowUpEngine {
  constructor(_now: () => Date = () => new Date()) {
    const items = new Map<string, TeacherTaskFollowUpItem>(); let sequence = 0
    const key = (targetRef: string, knowledgePointRef: string) => `${targetRef}|${knowledgePointRef}`
    const store: TeacherTaskFollowUpStore = {
      get: (targetRef, knowledgePointRef) => items.get(key(targetRef, knowledgePointRef)),
      put: item => items.set(key(item.targetRef, item.knowledgePointRef), item),
      list: targetRef => [...items.values()].filter(item => item.targetRef === targetRef),
      nextRef: kind => `${kind === 'cycle' ? 'teacher-task-follow-up-cycle' : 'teacher-task-attempt'}:${++sequence}`,
    }
    super(store)
  }
}

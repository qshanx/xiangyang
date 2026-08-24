export const CONTENT_ACCESS = Symbol('CONTENT_ACCESS')

export type ContentAccessRequest = {
  actorRef: string
  action: 'content.read'
  targetRef: string
}

export interface ContentAccess {
  canAccess(request: ContentAccessRequest): Promise<boolean>
}

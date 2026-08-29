import { Controller, Get, Inject, Param, Query, Req } from '@nestjs/common'
import { PARENT_NOTIFICATION_FEED, type ParentNotificationFeed } from '../learning-core/public/v1'
import { ParentNotificationFeedQueryDto } from './dto/parent-notification-feed.dto'

@Controller('parent/children')
export class ParentNotificationFeedController {
  constructor(@Inject(PARENT_NOTIFICATION_FEED) private readonly feed: ParentNotificationFeed) {}
  @Get(':childId/notifications')
  list(@Param('childId') childId: number, @Query() query: ParentNotificationFeedQueryDto, @Req() req: any) {
    const user = req.user
    return this.feed.list({ actor: { actorId: `parent:${user.id}`, role: 'parent' }, learnerRef: `student:${childId}`, ...(query.cursor ? { cursor: query.cursor } : {}), context: { requestId: req.headers['x-request-id'] || `parent-notifications:${Date.now()}`, correlationId: req.headers['x-correlation-id'] || `parent-notifications:${Date.now()}`, occurredAt: new Date().toISOString() } })
  }
}

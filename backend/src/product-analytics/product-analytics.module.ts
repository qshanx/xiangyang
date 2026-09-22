import { Body, Controller, Get, Header, Module, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common'
import { ProductAnalyticsService } from './product-analytics.service'

@Controller('product-analytics')
class ProductAnalyticsController {
  constructor(private readonly analytics: ProductAnalyticsService) {}
  @Post('events')
  @Header('Cache-Control', 'private, no-store')
  record(@Req() req: any, @Body() body: unknown) { return this.analytics.captureEvent(req.user, body) }
  @Get('users')
  @Header('Cache-Control', 'private, no-store')
  users(@Req() req: any, @Query('search') search?: string, @Query('page') page?: string) { return this.analytics.findLearners(req.user, { search, page }) }
  @Get('users/:id')
  @Header('Cache-Control', 'private, no-store')
  detail(@Req() req: any, @Param('id', ParseIntPipe) id: number, @Query('startDate') startDate?: string, @Query('endDate') endDate?: string, @Query('page') page?: string) {
    return this.analytics.readLearner(req.user, { learnerId: id, startDate, endDate, page })
  }
  @Get('dashboard')
  @Header('Cache-Control', 'private, no-store')
  dashboard(@Req() req: any, @Query('days') days?: string, @Query('startDate') startDate?: string, @Query('endDate') endDate?: string) {
    return this.analytics.readDashboard(req.user, { days, startDate, endDate })
  }
}

@Module({ controllers: [ProductAnalyticsController], providers: [ProductAnalyticsService], exports: [ProductAnalyticsService] })
export class ProductAnalyticsModule {}

import { Controller, Get, Post, Put, Delete, Param, Body, ParseIntPipe, Req, Query } from '@nestjs/common'
import { TextbooksService } from './textbooks.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreateTextbookDto, UpdateTextbookDto } from './dto/create-textbook.dto'

@Controller('textbooks')
export class TextbooksController {
  constructor(private readonly service: TextbooksService) {}

  @Get() @Permission('textbook:view')
  findAll(@Query('page') page?: number, @Query('pageSize') pageSize?: number, @Query('keyword') keyword?: string, @Query('status') status?: string) {
    return this.service.findAll({ page: Number(page) || 1, pageSize: Number(pageSize) || 20, keyword, status })
  }

  @Get(':id') @Permission('textbook:view')
  findOne(@Param('id', ParseIntPipe) id: number) { return this.service.findOne(id) }

  @Post() @Permission('textbook:create')
  create(@Body() dto: CreateTextbookDto, @Req() req: any) {
    return this.service.create(dto, req.user.id, req.ip || '127.0.0.1')
  }

  @Put(':id') @Permission('textbook:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateTextbookDto, @Req() req: any) {
    return this.service.update(id, dto, req.user.id, req.ip || '127.0.0.1')
  }

  @Delete(':id') @Permission('textbook:delete')
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.remove(id, req.user.id, req.ip || '127.0.0.1')
  }
}

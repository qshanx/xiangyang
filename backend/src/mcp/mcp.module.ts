import { Module } from '@nestjs/common'
import { McpBusinessDataService } from './mcp-business-data.service'

@Module({ providers: [McpBusinessDataService], exports: [McpBusinessDataService] })
export class McpModule {}

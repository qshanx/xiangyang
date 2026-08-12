/**
 * AdapterRegistryModule
 *
 * @Global() 模块，使 AdapterRegistry 在整个应用中可注入
 */
import { Global, Module } from '@nestjs/common'
import { AdapterRegistry } from './adapter-registry'

@Global()
@Module({
  providers: [AdapterRegistry],
  exports: [AdapterRegistry],
})
export class AdapterRegistryModule {}

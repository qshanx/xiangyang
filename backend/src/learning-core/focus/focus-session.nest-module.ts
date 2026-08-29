import { Module } from '@nestjs/common'
import { INTERVENTION } from '../public/tokens'
import type { Intervention } from '../public/v1/intervention.interface'
import { InterventionNestModule } from '../intervention/intervention.nest-module'
import { InMemoryDeviceFocusPort } from './adapters/in-memory/in-memory-device-focus-port'
import { FocusSessionHandler } from './implementation/focus-session-handler'
import { LEARNING_FOCUS } from './public/tokens'

@Module({
  imports: [InterventionNestModule],
  providers: [{
    provide: LEARNING_FOCUS,
    useFactory: (intervention: Intervention) => new FocusSessionHandler(intervention, new InMemoryDeviceFocusPort()),
    inject: [INTERVENTION],
  }],
  exports: [LEARNING_FOCUS],
})
export class FocusSessionNestModule {}

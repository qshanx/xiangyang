import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common'
import { AsyncLocalStorage } from 'node:async_hooks'
import { Observable } from 'rxjs'
import { latencyTrace } from '../wrong-question-latency'

const timing = new AsyncLocalStorage<{ traceId: string; started: number; phases: Record<string, number>; businessOutcome?: string }>()
/** Request-local diagnostics only. No image, body, identity or database write. */
export async function timePhotoPhase<T>(name: string, work: () => Promise<T>): Promise<T> {
  const context = timing.getStore()
  if (!context) return work()
  const started = performance.now()
  try { return await work() }
  finally { context.phases[name] = (context.phases[name] || 0) + Math.round(performance.now() - started) }
}

export function markPhotoReceived() {
  const context = timing.getStore()
  if (context) context.phases.multipart_receive = Math.round(performance.now() - context.started)
}
export function photoTimingMilestone(name: string) {
  const context = timing.getStore()
  if (context && context.phases[name] === undefined) context.phases[name] = Math.round(performance.now() - context.started)
}
export function photoTimingOutcome(outcome: 'ready' | 'failed' | 'uncertain' | 'cancelled' | 'running' | 'unknown') {
  const context = timing.getStore()
  if (context) context.businessOutcome = outcome
}

@Injectable()
export class PhotoTimingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('PhotoTiming')
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest(), res = context.switchToHttp().getResponse()
    const traceId = req.headers['x-photo-trace']
    if (!latencyTrace(traceId)) return next.handle()
    return new Observable(subscriber => {
      const started = performance.now(), observation: NonNullable<ReturnType<typeof timing.getStore>> = { traceId, started, phases: {} }
      let finished = false
      const finish = (outcome: string) => {
        if (finished) return
        finished = true
        const elapsedMs = Math.round(performance.now() - started)
        // Header/log failures must not change the business response.
        try {
          if (!res.headersSent) {
            res.setHeader('X-Photo-Trace', traceId)
            res.setHeader('Server-Timing', Object.entries({ server: elapsedMs, ...observation.phases }).map(([name, value]) => `${name};dur=${value}`).join(', '))
          }
          this.logger.log(JSON.stringify({ event: 'photo_timing', traceId, operation: context.getHandler().name, outcome, businessOutcome: observation.businessOutcome, elapsedMs, phases: observation.phases }))
        } catch { /* Diagnostics are best effort. */ }
      }
      const subscription = timing.run(observation, () => next.handle().subscribe({
        next: value => { finish('success'); subscriber.next(value) },
        error: error => { finish('failed'); subscriber.error(error) },
        complete: () => { finish('success'); subscriber.complete() },
      }))
      return () => { finish('cancelled'); subscription.unsubscribe() }
    })
  }
}

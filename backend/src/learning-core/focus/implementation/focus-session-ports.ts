export type ManagedDeviceLockRequest = {
  deviceRef: string
  learnerRef: string
  focusSessionRef: string
  expiresAt: string
}

export type DeviceFocusLease = {
  leaseRef: string
  expiresAt: string
}

export interface DeviceFocusPort {
  /** A managed-device lock is always a TTL lease, never an unbounded process lock. */
  lock(request: ManagedDeviceLockRequest): Promise<DeviceFocusLease | null>
  unlock(request: Pick<ManagedDeviceLockRequest, 'deviceRef'> & { leaseRef: string }): Promise<void>
}

export interface FocusTimeoutScheduler {
  schedule(expiresAt: string, callback: () => Promise<void>): () => void
}

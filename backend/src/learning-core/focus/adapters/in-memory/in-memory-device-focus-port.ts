import type { DeviceFocusLease, DeviceFocusPort, ManagedDeviceLockRequest } from '../../implementation/focus-session-ports'

type ManagedDevice = {
  learnerRef: string
  focusControlAllowed: boolean
  lease: { leaseRef: string; focusSessionRef: string; expiresAt: string; timer: NodeJS.Timeout | null } | null
}

const maxTimerDelayMs = 2_147_483_647

/** Local-demo adapter. Production MDM integration stays behind DeviceFocusPort. */
export class InMemoryDeviceFocusPort implements DeviceFocusPort {
  private readonly devices = new Map<string, ManagedDevice>()
  private nextLeaseId = 1
  private failUnlockOnce = false

  register(deviceRef: string, learnerRef: string, focusControlAllowed: boolean): void {
    this.devices.set(deviceRef, { learnerRef, focusControlAllowed, lease: null })
  }

  async lock(request: ManagedDeviceLockRequest): Promise<DeviceFocusLease | null> {
    const device = this.devices.get(request.deviceRef)
    if (!device || !device.focusControlAllowed || device.learnerRef !== request.learnerRef) return null
    this.releaseExpired(device)
    if (device.lease && device.lease.focusSessionRef !== request.focusSessionRef) return null
    if (device.lease) return { leaseRef: device.lease.leaseRef, expiresAt: device.lease.expiresAt }
    const leaseRef = `device-focus-lease:${this.nextLeaseId++}`
    device.lease = { leaseRef, focusSessionRef: request.focusSessionRef, expiresAt: request.expiresAt, timer: null }
    this.scheduleExpiry(device, leaseRef)
    return { leaseRef, expiresAt: request.expiresAt }
  }

  async unlock(request: Pick<ManagedDeviceLockRequest, 'deviceRef'> & { leaseRef: string }): Promise<void> {
    if (this.failUnlockOnce) {
      this.failUnlockOnce = false
      throw new Error('in-memory device unlock failed once')
    }
    const device = this.devices.get(request.deviceRef)
    if (device?.lease?.leaseRef === request.leaseRef) {
      if (device.lease.timer) clearTimeout(device.lease.timer)
      device.lease = null
    }
  }

  failNextUnlock(): void {
    this.failUnlockOnce = true
  }

  isLocked(deviceRef: string): boolean {
    const device = this.devices.get(deviceRef)
    if (!device) return false
    this.releaseExpired(device)
    return device.lease != null
  }

  private releaseExpired(device: ManagedDevice): void {
    if (device.lease && Date.parse(device.lease.expiresAt) <= Date.now()) {
      if (device.lease.timer) clearTimeout(device.lease.timer)
      device.lease = null
    }
  }

  private scheduleExpiry(device: ManagedDevice, leaseRef: string): void {
    const lease = device.lease
    if (!lease || lease.leaseRef !== leaseRef) return
    const delay = Date.parse(lease.expiresAt) - Date.now()
    if (delay <= 0) {
      device.lease = null
      return
    }
    lease.timer = setTimeout(() => this.scheduleExpiry(device, leaseRef), Math.min(delay, maxTimerDelayMs))
    lease.timer.unref()
  }
}

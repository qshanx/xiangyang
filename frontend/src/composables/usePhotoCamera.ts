import { onMounted, onUnmounted, ref } from 'vue'

export type CameraState = 'idle' | 'requesting' | 'ready' | 'denied' | 'unavailable'
export function stopStream(stream: MediaStream | null) { stream?.getTracks().forEach(track => track.stop()) }

export function usePhotoCamera() {
  const video = ref<HTMLVideoElement | null>(null)
  const state = ref<CameraState>('idle')
  const torchAvailable = ref(false), torchOn = ref(false)
  let stream: MediaStream | null = null
  let generation = 0
  let disposed = false

  function close() {
    generation++
    stopStream(stream)
    stream = null
    if (video.value) video.value.srcObject = null
    torchAvailable.value = false
    torchOn.value = false
    state.value = 'idle'
  }

  async function open() {
    close()
    const run = ++generation
    if (!navigator.mediaDevices?.getUserMedia) { state.value = 'unavailable'; return }
    state.value = 'requesting'
    try {
      const acquired = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      if (disposed || run !== generation) { stopStream(acquired); return }
      stream = acquired
      const track = acquired.getVideoTracks()[0] as MediaStreamTrack & { getCapabilities?: () => { torch?: boolean } }
      try { torchAvailable.value = !!(track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined)?.torch }
      catch { torchAvailable.value = false }
      if (video.value) {
        video.value.srcObject = acquired
        await video.value.play()
        if (disposed || run !== generation) { stopStream(acquired); return }
      }
      state.value = 'ready'
    } catch (error) {
      if (disposed || run !== generation) return
      state.value = (error as { name?: string }).name === 'NotAllowedError' ? 'denied' : 'unavailable'
      closeStreamOnly()
    }
  }

  function closeStreamOnly() { stopStream(stream); stream = null; if (video.value) video.value.srcObject = null }

  async function toggleTorch() {
    const track = stream?.getVideoTracks()[0] as (MediaStreamTrack & { applyConstraints: (constraints: MediaTrackConstraints & { advanced: Array<{ torch: boolean }> }) => Promise<void> }) | undefined
    if (!track || !torchAvailable.value) return
    const next = !torchOn.value
    try { await track.applyConstraints({ advanced: [{ torch: next }] }); torchOn.value = next }
    catch { torchAvailable.value = false; torchOn.value = false }
  }

  async function capture(): Promise<File | null> {
    const source = video.value
    if (state.value !== 'ready' || !source?.videoWidth || !source.videoHeight) return null
    const run = generation
    const canvas = document.createElement('canvas')
    canvas.width = source.videoWidth; canvas.height = source.videoHeight
    canvas.getContext('2d')?.drawImage(source, 0, 0)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .9))
    return blob && !disposed && run === generation ? new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' }) : null
  }

  onMounted(() => { disposed = false; window.addEventListener('pagehide', close); void open() })
  onUnmounted(() => { disposed = true; window.removeEventListener('pagehide', close); close() })
  return { video, state, torchAvailable, torchOn, open, close, capture, toggleTorch }
}

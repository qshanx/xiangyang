import { testCenterPreviewEnabled, previewRequest } from '@/modules/test-center-preview'
import request from './request'
import type { AxiosRequestConfig } from 'axios'
/** The shared request client returns the application's {code,data} envelope. */
const unwrap = (response: any) => response.data
export default {
  get: (url: string, config?: AxiosRequestConfig): Promise<any> => testCenterPreviewEnabled ? previewRequest('GET', url) : request.get(url, config).then(unwrap),
  post: (url: string, body?: unknown, config?: AxiosRequestConfig): Promise<any> => testCenterPreviewEnabled ? previewRequest('POST', url, body) : request.post(url, body, config).then(unwrap),
  patch: (url: string, body?: unknown, config?: AxiosRequestConfig): Promise<any> => testCenterPreviewEnabled ? previewRequest('PATCH', url, body) : request.patch(url, body, config).then(unwrap),
}

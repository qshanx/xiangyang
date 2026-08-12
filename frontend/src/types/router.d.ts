import 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    /** 页面标题 */
    title?: string
    /** 是否公开页面（无需登录） */
    isPublic?: boolean
    /** 布局标识 */
    layout?: string
    /** 允许访问的角色 */
    roles?: string[]
    /** 页面过渡动画 */
    transition?: string
    /** 是否需要缓存 */
    keepAlive?: boolean
  }
}

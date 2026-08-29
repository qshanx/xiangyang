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
    /** 教师端的明确工作区；访问控制始终以服务端确认的 activeRole 为准。 */
    workspace?: 'teaching' | 'management'
    /** 页面过渡动画 */
    transition?: string
    /** 是否需要缓存 */
    keepAlive?: boolean
  }
}

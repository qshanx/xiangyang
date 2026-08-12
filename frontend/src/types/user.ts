/** 用户角色 */
export type UserRole = 'student' | 'parent' | 'teacher' | 'admin'

/** 用户基本信息 */
export interface UserInfo {
  id: number
  username: string
  name: string
  phone: string
  avatar?: string
  role: UserRole
  status: number
  created_at: string
}

/** 登录参数 */
export interface LoginParams {
  account: string
  password: string
  role: UserRole
  remember?: boolean
}

/** 登录响应 */
export interface LoginResult {
  token: string
  user: UserInfo
}

/** 注册参数（通用） */
export interface RegisterParams {
  phone: string
  code: string
  password: string
  password_confirm: string
  name: string
  role: UserRole
  // 学生
  grade_id?: number
  // 家长
  parent_type?: 'father' | 'mother' | 'other'
  child_name?: string
  child_grade_id?: number
  bind_later?: boolean
  // 教师
  subject_id?: number
  grade_ids?: number[]
  school?: string
  experience?: string
  agreement: boolean
}

/** 年级 */
export interface Grade {
  id: number
  name: string
  code: string
  sort_order: number
}

/** 学科 */
export interface Subject {
  id: number
  name: string
  code: string
  icon?: string
}

/** API 统一响应 */
export interface ApiResponse<T = any> {
  code: number
  message: string
  data: T
}

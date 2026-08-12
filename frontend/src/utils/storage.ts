export const TOKEN_KEY = 'xy-token'
export const ROLE_KEY = 'xy-role'
export const REMEMBER_KEY = 'xy-remember'

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ''
}

export function setToken(token: string, remember: boolean): void {
  if (remember) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    sessionStorage.setItem(TOKEN_KEY, token)
  }
}

export function removeToken(): void {
  localStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(TOKEN_KEY)
}

export function getStorage(key: string): string | null {
  return localStorage.getItem(key) || sessionStorage.getItem(key)
}

export function setStorage(key: string, value: string, remember = false): void {
  if (remember) {
    localStorage.setItem(key, value)
  } else {
    sessionStorage.setItem(key, value)
  }
}

export function removeStorage(key: string): void {
  localStorage.removeItem(key)
  sessionStorage.removeItem(key)
}

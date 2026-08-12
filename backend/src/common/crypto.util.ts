import * as crypto from 'crypto'

const ALGORITHM = 'aes-256-gcm'

let KEY: Buffer
function getEncryptionKey(): Buffer {
  if (KEY) return KEY
  const envKey = process.env.ENCRYPTION_KEY
  if (!envKey || envKey.length < 10) {
    throw new Error('ENCRYPTION_KEY 环境变量未设置，请在 .env 文件中配置，至少32字符')
  }
  KEY = crypto.scryptSync(envKey, 'salt', 32)
  return KEY
}

const IV_LENGTH = 16

export function encrypt(text: string): string {
  const key = getEncryptionKey()
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  let encrypted = cipher.update(text, 'utf8', 'hex')
  encrypted += cipher.final('hex')
  const tag = cipher.getAuthTag().toString('hex')
  return iv.toString('hex') + ':' + tag + ':' + encrypted
}

export function decrypt(encryptedText: string): string {
  try {
    const key = getEncryptionKey()
    const parts = encryptedText.split(':')
    if (parts.length !== 3) return ''
    const iv = Buffer.from(parts[0], 'hex')
    const tag = Buffer.from(parts[1], 'hex')
    const encrypted = parts[2]
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
    decipher.setAuthTag(tag)
    let decrypted = decipher.update(encrypted, 'hex', 'utf8')
    decrypted += decipher.final('utf8')
    return decrypted
  } catch {
    return ''
  }
}

export function maskApiKey(key: string): string {
  if (!key || key === 'placeholder-do-not-use-in-production') return ''
  if (key.length > 10) {
    return key.slice(0, 5) + '****' + key.slice(-4)
  }
  return '****'
}

/**
 * 服务端密钥加解密工具：使用 AES-256-GCM 加密存储用户自备的模型 API Key（BYOK）。
 * 密钥派生自环境变量 BETTER_AUTH_SECRET，密文格式为 `iv.tag.ciphertext`（base64url）。
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'

function secretKey() {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) throw new Error('BETTER_AUTH_SECRET is not set')
  // 使用固定盐值派生 32 字节对称密钥，确保跨请求可解密
  return scryptSync(secret, 'smart-resume-model-config', 32)
}

export function encryptSecret(plain: string) {
  // GCM 模式推荐 12 字节随机 IV，保证相同明文每次加密结果不同
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', secretKey(), iv)
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`
}

export function decryptSecret(payload: string) {
  const [iv, tag, encrypted] = payload.split('.')
  if (!iv || !tag || !encrypted) throw new Error('密钥数据损坏')
  const decipher = createDecipheriv('aes-256-gcm', secretKey(), Buffer.from(iv, 'base64url'))
  decipher.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, 'base64url')),
    decipher.final(),
  ]).toString('utf8')
}

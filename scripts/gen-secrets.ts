import { generateKeyPairSync } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// 密钥目录不入库、不进构建产物：dev 直接读 resource/secrets/，prod 由部署时挂载到运行目录的 secrets/
const PUBLIC_KEY_FILE = 'resource/secrets/auth-rsa-public.pem'
const PRIVATE_KEY_FILE = 'resource/secrets/auth-rsa-private.pem'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const publicKeyPath = resolve(rootDir, PUBLIC_KEY_FILE)
const privateKeyPath = resolve(rootDir, PRIVATE_KEY_FILE)

/**
 * 生成登录密码加密用的 RSA 密钥对。
 *
 * 已存在的文件不会被覆盖，重新生成需先手动删除；私钥文件不可提交到仓库。
 */
async function run() {
  await mkdir(dirname(privateKeyPath), { recursive: true })

  if (existsSync(publicKeyPath) || existsSync(privateKeyPath)) {
    console.log('RSA 密钥文件已存在，未覆盖：')
    console.log(`  ${PUBLIC_KEY_FILE}`)
    console.log(`  ${PRIVATE_KEY_FILE}`)
  }
  else {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    })

    await writeFile(publicKeyPath, publicKey, { encoding: 'utf8', mode: 0o644 })
    await writeFile(privateKeyPath, privateKey, { encoding: 'utf8', mode: 0o600 })

    console.log('登录 RSA 密钥对已写入：')
    console.log(`  ${PUBLIC_KEY_FILE}`)
    console.log(`  ${PRIVATE_KEY_FILE}`)
  }

  console.log('dev 直接读取 resource/secrets/；prod 需把该目录挂载到运行目录的 secrets/')
  console.log('resource/secrets/ 下的文件包含私钥，请勿提交到仓库')
  console.log('如需重新生成，请先手动删除对应文件')
}
run()

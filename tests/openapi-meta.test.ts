import { describe, expect, it } from 'vitest'
import { openAPIMeta, resolveOpenAPIName } from '~server/lib/openapi'

const PREFIX = 'file:///project/server/routes/api/'

describe('resolveOpenAPIName', () => {
  it('按目录生成 tag、按文件名生成 action', () => {
    expect(resolveOpenAPIName(`${PREFIX}system/dict/data/export.post.ts`))
      .toEqual({ tag: 'SystemDictData', action: 'export' })
  })

  it('kebab 片段转驼峰', () => {
    expect(resolveOpenAPIName(`${PREFIX}current-user/update-password.post.ts`))
      .toEqual({ tag: 'CurrentUser', action: 'updatePassword' })
  })

  it('嵌套分组拼接为同一 tag', () => {
    expect(resolveOpenAPIName(`${PREFIX}system/role/menu/assign.post.ts`))
      .toEqual({ tag: 'SystemRoleMenu', action: 'assign' })
  })

  it('动态目录不参与 tag', () => {
    expect(resolveOpenAPIName(`${PREFIX}storage/chunks/[uploadId]/complete.post.ts`))
      .toEqual({ tag: 'StorageChunks', action: 'complete' })
  })

  it('动态文件名取参数名作为 action', () => {
    expect(resolveOpenAPIName(`${PREFIX}storage/chunks/[uploadId].delete.ts`))
      .toEqual({ tag: 'StorageChunks', action: 'uploadId' })
  })

  it('支持 URL 对象', () => {
    expect(resolveOpenAPIName(new URL(`${PREFIX}auth/login.post.ts`)))
      .toEqual({ tag: 'Auth', action: 'login' })
  })

  it('非路由文件回落到 Api 分组', () => {
    expect(resolveOpenAPIName('file:///tmp/unknown.get.ts'))
      .toEqual({ tag: 'Api', action: 'unknown' })
  })
})

describe('openAPIMeta', () => {
  it('由文件路径生成 operationId 与 tags，并保留其余字段', () => {
    expect(openAPIMeta(`${PREFIX}system/dict/data/findPage.post.ts`, {
      summary: '分页查询字典数据',
    })).toEqual({
      operationId: 'SystemDictData_findPage',
      tags: ['SystemDictData'],
      summary: '分页查询字典数据',
    })
  })

  it('未传其余字段时只含 operationId 与 tags', () => {
    expect(openAPIMeta(`${PREFIX}auth/logout.post.ts`)).toEqual({
      operationId: 'Auth_logout',
      tags: ['Auth'],
    })
  })
})

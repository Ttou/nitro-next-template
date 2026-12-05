import type { Database } from '~server/container/infra/db'
import type { RequestContext } from '~server/container/modules/auth/request-context'
import type { ImportSystemConfigSerDto } from '~server/container/modules/excel/definitions/config.excel'
import type { ImportSystemDeptSerDto } from '~server/container/modules/excel/definitions/dept.excel'
import type { ImportSystemDictDataSerDto } from '~server/container/modules/excel/definitions/dict-data.excel'
import type { ImportSystemDictTypeSerDto } from '~server/container/modules/excel/definitions/dict-type.excel'
import type { ImportSystemPostSerDto } from '~server/container/modules/excel/definitions/post.excel'
import type { ImportSystemRoleSerDto } from '~server/container/modules/excel/definitions/role.excel'
import type { ImportSystemUserSerDto } from '~server/container/modules/excel/definitions/user.excel'
import type { ImportTaskModule } from '~server/container/modules/import/import-task'
import type { CacheService } from '~server/container/modules/system/cache'
import type { SysConfigService } from '~server/container/modules/system/sys-config'
import type { ImportFailureRow } from '~shared/utils'
import { and, eq } from 'drizzle-orm'
import { relUserDept, relUserPost, relUserRole, sysConfig, sysDept, sysDictData, sysDictType, sysPost, sysRole, sysUser } from '~db/schema'
import { systemDictCacheKey } from '~server/constants/enums'
import { Component } from '~server/container/component'
import { getUniqueConstraintMessage } from '~server/lib/database-error'
import { bcryptCrypto } from '~server/lib/hash'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel, generateId } from '~shared/utils'

export interface ImportChunkResult {
  success: number
  fail: number
  /** 失败行信息，row 为该批内的行号 */
  items: ImportFailureRow[]
}

/** 单行写入失败原因：优先取唯一键冲突文案 */
function failureMessage(error: unknown) {
  return getUniqueConstraintMessage(error) ?? (error instanceof Error
    ? error.message
    : '写入失败')
}

/** 逗号分隔的标识列表，兼容中文逗号 */
function splitKeys(value?: string) {
  return (value ?? '')
    .split(/[,，]/)
    .map(item => item.trim())
    .filter(Boolean)
}

/** 按模块分发到对应业务导入实现，各实现自行处理行级失败 */
/** 批量导入：按模块分发到对应导入实现 */
export class ImporterService extends Component<{
  db: Database
  requestContext: RequestContext
  cache: CacheService
  sysConfig: SysConfigService
}> {
  static override readonly key = 'importer'
  static override readonly order = 380

  async runChunk(module: ImportTaskModule, rows: Record<string, unknown>[]): Promise<ImportChunkResult> {
    switch (module) {
      case 'config':
        return await this.importConfig(rows as ImportSystemConfigSerDto[])
      case 'dept':
        return await this.importDept(rows as ImportSystemDeptSerDto[])
      case 'dict-type':
        return await this.importDictType(rows as ImportSystemDictTypeSerDto[])
      case 'dict-data':
        return await this.importDictData(rows as ImportSystemDictDataSerDto[])
      case 'post':
        return await this.importPost(rows as ImportSystemPostSerDto[])
      case 'role':
        return await this.importRole(rows as ImportSystemRoleSerDto[])
      case 'user':
        return await this.importUser(rows as ImportSystemUserSerDto[])
      default:
        throw new Error(`不支持的导入模块：${module}`)
    }
  }

  /** 逐行导入系统配置，configKey 冲突的行跳过 */
  async importConfig(data: ImportSystemConfigSerDto[]): Promise<ImportChunkResult> {
    let fail = 0
    const items: ImportFailureRow[] = []
    const createBy = this.deps.requestContext.requireCurrentUser().userName

    for (const [index, item] of data.entries()) {
      const [oldRecord] = await this.deps.db.client.select({ id: sysConfig.id }).from(sysConfig).where(eq(sysConfig.configKey, item.configKey)).limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '参数标识已存在', item))
        fail++
        continue
      }

      try {
      // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.deps.db.client.transaction(async (tx) => {
          await tx
            .insert(sysConfig)
            .values({
              configName: item.configName,
              configKey: item.configKey,
              configValue: item.configValue,
              isBuiltin: YesOrNoEnum.NO,
              isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
              remark: item.remark,
              createBy,
            })
        })
      }
      catch (error) {
        items.push(createImportFailure(index, failureMessage(error), item))
        fail++
      }
    }

    return { success: data.length - fail, fail, items }
  }

  /** 逐行导入部门，支持同一文件内以 parentKey 引用前序行作为上级 */
  async importDept(data: ImportSystemDeptSerDto[]): Promise<ImportChunkResult> {
    let fail = 0
    const items: ImportFailureRow[] = []
    const createBy = this.deps.requestContext.requireCurrentUser().userName
    // 连同软删除记录一起比对，与 create 的唯一性校验保持一致
    const allDepts = await this.deps.db.client.select({ id: sysDept.id, deptKey: sysDept.deptKey, isDelete: sysDept.isDelete }).from(sysDept)
    const deptMap = new Map(allDepts.map(item => [
      item.deptKey,
      { id: item.id, isDelete: item.isDelete },
    ]))

    for (const [index, item] of data.entries()) {
      if (deptMap.has(item.deptKey)) {
        items.push(createImportFailure(index, '部门标识已存在', item))
        fail++
        continue
      }

      const parentKey = item.parentKey?.trim()
      const parent = parentKey
        ? deptMap.get(parentKey)
        : undefined

      if (parentKey && !parent) {
        items.push(createImportFailure(index, '上级部门不存在', item))
        fail++
        continue
      }

      if (parent?.isDelete === YesOrNoEnum.YES) {
        items.push(createImportFailure(index, '上级部门已删除', item))
        fail++
        continue
      }

      const id = generateId()

      try {
        await this.deps.db.client.transaction(async (tx) => {
          await tx
            .insert(sysDept)
            .values({
              id,
              deptKey: item.deptKey,
              deptName: item.deptName,
              parentId: parent?.id ?? null,
              isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
              remark: item.remark,
              createBy,
            })
        })
        // 主键在插入前生成，写入映射后同文件内后续行才能引用该部门作为上级
        deptMap.set(item.deptKey, { id, isDelete: YesOrNoEnum.NO })
      }
      catch (error) {
        items.push(createImportFailure(index, failureMessage(error), item))
        fail++
      }
    }

    return { success: data.length - fail, fail, items }
  }

  /** 逐行导入字典类型，dictType 冲突的行跳过 */
  async importDictType(data: ImportSystemDictTypeSerDto[]): Promise<ImportChunkResult> {
    let fail = 0
    const items: ImportFailureRow[] = []
    const createBy = this.deps.requestContext.requireCurrentUser().userName

    for (const [index, item] of data.entries()) {
      const [oldRecord] = await this.deps.db.client.select({ id: sysDictType.id }).from(sysDictType).where(eq(sysDictType.dictType, item.dictType)).limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '字典类型已存在', item))
        fail++
        continue
      }

      try {
        await this.deps.db.client.transaction(async (tx) => {
          await tx
            .insert(sysDictType)
            .values({
              dictName: item.dictName,
              dictType: item.dictType,
              isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
              remark: item.remark,
              createBy,
            })
        })
      }
      catch (error) {
        items.push(createImportFailure(index, failureMessage(error), item))
        fail++
      }
    }

    return { success: data.length - fail, fail, items }
  }

  /** 逐行导入字典数据，(dictType, dictValue) 冲突的行跳过；结束后失效相关字典缓存 */
  async importDictData(data: ImportSystemDictDataSerDto[]): Promise<ImportChunkResult> {
    let fail = 0
    const items: ImportFailureRow[] = []
    const dictTypes = new Set<string>()
    const createBy = this.deps.requestContext.requireCurrentUser().userName

    for (const [index, item] of data.entries()) {
      const [oldRecord] = await this.deps.db.client.select({ id: sysDictData.id }).from(sysDictData).where(and(
        eq(sysDictData.dictType, item.dictType),
        eq(sysDictData.dictValue, item.dictValue),
      )).limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '字典类型与字典值已存在', item))
        fail++
        continue
      }

      try {
        await this.deps.db.client.transaction(async (tx) => {
          await tx
            .insert(sysDictData)
            .values({
              dictLabel: item.dictLabel,
              dictValue: item.dictValue,
              dictType: item.dictType,
              isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
              remark: item.remark,
              createBy,
            })
        })
        dictTypes.add(item.dictType)
      }
      catch (error) {
        items.push(createImportFailure(index, failureMessage(error), item))
        fail++
      }
    }

    await this.deps.cache.delete([...dictTypes].map(systemDictCacheKey))

    return { success: data.length - fail, fail, items }
  }

  /** 逐行导入岗位，postKey 冲突的行跳过 */
  async importPost(data: ImportSystemPostSerDto[]): Promise<ImportChunkResult> {
    let fail = 0
    const items: ImportFailureRow[] = []
    const createBy = this.deps.requestContext.requireCurrentUser().userName

    for (const [index, item] of data.entries()) {
      const [oldRecord] = await this.deps.db.client.select({ id: sysPost.id }).from(sysPost).where(eq(sysPost.postKey, item.postKey)).limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '岗位标识已存在', item))
        fail++
        continue
      }

      try {
        await this.deps.db.client.transaction(async (tx) => {
          await tx
            .insert(sysPost)
            .values({
              postKey: item.postKey,
              postName: item.postName,
              isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
              remark: item.remark,
              createBy,
            })
        })
      }
      catch (error) {
        items.push(createImportFailure(index, failureMessage(error), item))
        fail++
      }
    }

    return { success: data.length - fail, fail, items }
  }

  /** 逐行导入角色，roleKey 冲突的行跳过；导入数据不含部门，新建角色默认无数据范围部门 */
  async importRole(data: ImportSystemRoleSerDto[]): Promise<ImportChunkResult> {
    let fail = 0
    const items: ImportFailureRow[] = []
    const createBy = this.deps.requestContext.requireCurrentUser().userName

    for (const [index, item] of data.entries()) {
      const [oldRecord] = await this.deps.db.client.select({ id: sysRole.id }).from(sysRole).where(eq(sysRole.roleKey, item.roleKey)).limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '角色标识已存在', item))
        fail++
        continue
      }

      try {
        await this.deps.db.client.transaction(async (tx) => {
          await tx
            .insert(sysRole)
            .values({
              roleKey: item.roleKey,
              roleName: item.roleName,
              dataScope: enumValueByLabel(DataScopeEnum, item.dataScope) ?? DataScopeEnum.ALL,
              isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
              remark: item.remark,
              createBy,
            })
        })
      }
      catch (error) {
        items.push(createImportFailure(index, failureMessage(error), item))
        fail++
      }
    }

    return { success: data.length - fail, fail, items }
  }

  /**
   * 逐行导入用户：账号冲突或关联的角色/部门/岗位标识不存在时跳过该行；
   * 统一使用系统初始密码，性别按字典标签反查字典值
   */
  async importUser(data: ImportSystemUserSerDto[]): Promise<ImportChunkResult> {
    let fail = 0
    const items: ImportFailureRow[] = []
    const initPassword = await this.deps.sysConfig.getValue('sys.user.initPassword')

    if (initPassword === undefined) {
      throw new Error('缺少系统初始密码配置：sys.user.initPassword')
    }

    const password = await bcryptCrypto(initPassword)
    const [roles, depts, posts] = await Promise.all([
      this.deps.db.client.select().from(sysRole).where(eq(sysRole.isDelete, YesOrNoEnum.NO)),
      this.deps.db.client.select().from(sysDept).where(eq(sysDept.isDelete, YesOrNoEnum.NO)),
      this.deps.db.client.select().from(sysPost).where(eq(sysPost.isDelete, YesOrNoEnum.NO)),
    ])
    const roleMap = new Map(roles.map(item => [item.roleKey, item]))
    const deptMap = new Map(depts.map(item => [item.deptKey, item]))
    const postMap = new Map(posts.map(item => [item.postKey, item]))
    const createBy = this.deps.requestContext.requireCurrentUser().userName

    for (const [index, item] of data.entries()) {
      const [oldRecord] = await this.deps.db.client.select({ id: sysUser.id }).from(sysUser).where(eq(sysUser.userName, item.userName)).limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '账号已存在', item))
        fail++
        continue
      }

      const roleKeys = splitKeys(item.roleKeys)
      const deptKeys = splitKeys(item.deptKeys)
      const postKeys = splitKeys(item.postKeys)
      const missing = [
        ...roleKeys.filter(key => !roleMap.has(key)),
        ...deptKeys.filter(key => !deptMap.has(key)),
        ...postKeys.filter(key => !postMap.has(key)),
      ]

      if (missing.length > 0) {
        items.push(createImportFailure(index, `关联的角色/部门/岗位不存在：${missing.join('、')}`, item))
        fail++
        continue
      }

      const [sexDict] = await this.deps.db.client.select({ dictValue: sysDictData.dictValue }).from(sysDictData).where(and(
        eq(sysDictData.dictType, 'sys.user.sex'),
        eq(sysDictData.dictLabel, item.sex),
        eq(sysDictData.isDelete, YesOrNoEnum.NO),
      )).limit(1)

      const id = generateId()

      try {
        await this.deps.db.client.transaction(async (tx) => {
          await tx
            .insert(sysUser)
            .values({
              id,
              userName: item.userName,
              nickName: item.nickName,
              phone: item.phone,
              email: item.email,
              sex: sexDict?.dictValue,
              remark: item.remark,
              password,
              passwordUpdatedAt: new Date(),
              isDelete: YesOrNoEnum.NO,
              isAvailable: YesOrNoEnum.YES,
              createBy,
            })

          if (roleKeys.length > 0) {
            await tx
              .insert(relUserRole)
              .values(roleKeys.map(key => ({ userId: id, roleId: roleMap.get(key)!.id })))
          }

          if (deptKeys.length > 0) {
            await tx
              .insert(relUserDept)
              .values(deptKeys.map(key => ({ userId: id, deptId: deptMap.get(key)!.id })))
          }

          if (postKeys.length > 0) {
            await tx
              .insert(relUserPost)
              .values(postKeys.map(key => ({ userId: id, postId: postMap.get(key)!.id })))
          }
        })
      }
      catch (error) {
        items.push(createImportFailure(index, failureMessage(error), item))
        fail++
      }
    }

    return { success: data.length - fail, fail, items }
  }
}

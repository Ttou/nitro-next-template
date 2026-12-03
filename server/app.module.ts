import { MySqlDriver } from '@mikro-orm/mysql'
import { MikroOrmModule } from '@mikro-orm/nestjs'
import { getRedisConnectionToken, RedisModule } from '@nestjs-modules/ioredis'
import { BadRequestException, Module, StandardSchemaValidationPipe } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core'
import { StorageModule } from '@nestjs/storage'
import { ThrottlerModule } from '@nestjs/throttler'
import { XltTokenModule } from '@xlt-token/nestjs'
import { ClsModule } from 'nestjs-cls'
import { LoggerModule } from 'nestjs-pino'
import { AlovaModule } from '~nestjs-modules/alova'
import { CacheModule } from '~nestjs-modules/cache'
import { CaptchaModule } from '~nestjs-modules/captcha'
import { ExcelModule } from '~nestjs-modules/excel'
import { HashModule } from '~nestjs-modules/hash'
import { ApisModule } from './apis'
import {
  AlovaModuleOptions,
  CacheModuleOptions,
  CaptchaModuleOptions,
  clsModuleAsyncOptions,
  configuration,
  ExcelModuleOptions,
  HashModuleOptions,
  loggerModuleAsyncOptions,
  MikroOrmModuleOptions,
  RedisModuleOptions,
  StorageModuleOptions,
  throttlerModuleAsyncOptions,
  xltTokenModuleAsyncOptions,
} from './configs'
import { DefaultFilter } from './filters'
import { AppThrottlerGuard, PasswordExpiredGuard, XltTokenGuard } from './guards'
import { OperLogInterceptor } from './interceptors'
import {
  AppMailModule,
  ContextModule,
  ImportTaskStoreModule,
  PasswordModule,
  QueuesModule,
  RemoteModule,
} from './modules'
import { HttpTelemetryInterceptor } from './telemetry/http-telemetry.interceptor'

/**
 * 应用根模块：装配配置、日志、Redis、ORM、存储等基础设施，
 * 并以全局提供者形式注册鉴权/限流守卫、校验管道、操作日志拦截器与统一异常过滤器。
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      skipProcessEnv: true,
      load: [configuration],
    }),
    ClsModule.forRootAsync(clsModuleAsyncOptions),
    LoggerModule.forRootAsync(loggerModuleAsyncOptions),
    RedisModule.forRootAsync({
      useClass: RedisModuleOptions,
      inject: [ConfigService],
    }),
    ThrottlerModule.forRootAsync(throttlerModuleAsyncOptions),
    AlovaModule.registerAsync({
      isGlobal: true,
      useClass: AlovaModuleOptions,
      inject: [ConfigService],
    }),
    MikroOrmModule.forRootAsync({
      driver: MySqlDriver,
      useClass: MikroOrmModuleOptions,
      inject: [ConfigService],
    }),
    StorageModule.forRootAsync({
      isGlobal: true,
      useClass: StorageModuleOptions,
      inject: [ConfigService],
    }),
    XltTokenModule.forRootAsync(xltTokenModuleAsyncOptions),
    CacheModule.registerAsync({
      isGlobal: true,
      redisToken: getRedisConnectionToken(),
      useClass: CacheModuleOptions,
      inject: [ConfigService],
    }),
    CaptchaModule.registerAsync({
      isGlobal: true,
      redisToken: getRedisConnectionToken(),
      useClass: CaptchaModuleOptions,
      inject: [ConfigService],
    }),
    ExcelModule.registerAsync({
      isGlobal: true,
      useClass: ExcelModuleOptions,
      inject: [ConfigService],
    }),
    HashModule.registerAsync({
      isGlobal: true,
      useClass: HashModuleOptions,
      inject: [ConfigService],
    }),
    AppMailModule,
    PasswordModule,
    ImportTaskStoreModule,
    QueuesModule,
    RemoteModule,
    ContextModule,
    ApisModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: XltTokenGuard,
    },
    {
      // 密码过期后只放行改密、身份与登出相关接口
      provide: APP_GUARD,
      useClass: PasswordExpiredGuard,
    },
    {
      // 登录后按用户 ID、未登录按 IP 限流；需排在鉴权之后才能拿到当前用户
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
    {
      provide: APP_PIPE,
      // 只校验带 `schema` 选项的参数，其余参数原样透传
      useFactory: () => new StandardSchemaValidationPipe({
        exceptionFactory: issues => new BadRequestException(issues[0]?.message),
      }),
    },
    {
      provide: APP_INTERCEPTOR,
      // 最外层拦截器：建立请求 span 并记录 RED 指标
      useClass: HttpTelemetryInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      // 仅对标注了 @OperLog 的接口记录操作日志
      useClass: OperLogInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: DefaultFilter,
    },
  ],
})
export class AppModule {}

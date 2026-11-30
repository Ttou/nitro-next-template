import { Module } from '@nestjs/common'
import { RouterModule } from '@nestjs/core'
import { AuthModule } from './auth'
import { CaptchaModule } from './captcha'
import { CurrentUserModule } from './current-user'
import { DashboardModule } from './dashboard'
import { HealthModule } from './health'
import { MonitorCacheModule, MonitorLoginLogModule, MonitorOnlineModule, MonitorOperLogModule, MonitorServerModule } from './monitor'
import { StorageModule } from './storage'
import {
  SystemConfigModule,
  SystemDeptModule,
  SystemDictDataModule,
  SystemDictTypeModule,
  SystemMailModule,
  SystemMenuModule,
  SystemNoticeModule,
  SystemPostAuthModule,
  SystemPostModule,
  SystemRoleAuthModule,
  SystemRoleMenuModule,
  SystemRoleModule,
  SystemUserModule,
} from './system'

@Module({
  imports: [
    AuthModule,
    CaptchaModule,
    CurrentUserModule,
    DashboardModule,
    HealthModule,
    MonitorCacheModule,
    MonitorOnlineModule,
    MonitorLoginLogModule,
    MonitorOperLogModule,
    MonitorServerModule,
    StorageModule,
    SystemConfigModule,
    SystemDeptModule,
    SystemDictTypeModule,
    SystemDictDataModule,
    SystemMailModule,
    SystemMenuModule,
    SystemNoticeModule,
    SystemPostModule,
    SystemPostAuthModule,
    SystemRoleModule,
    SystemRoleAuthModule,
    SystemRoleMenuModule,
    SystemUserModule,
    RouterModule.register([
      {
        path: 'api',
        children: [
          {
            path: 'auth',
            module: AuthModule,
          },
          {
            path: 'captcha',
            module: CaptchaModule,
          },
          {
            path: 'current-user',
            module: CurrentUserModule,
          },
          {
            path: 'dashboard',
            module: DashboardModule,
          },
          {
            path: 'monitor',
            children: [
              {
                path: 'online',
                module: MonitorOnlineModule,
              },
              {
                path: 'login-log',
                module: MonitorLoginLogModule,
              },
              {
                path: 'oper-log',
                module: MonitorOperLogModule,
              },
              {
                path: 'cache',
                module: MonitorCacheModule,
              },
              {
                path: 'server',
                module: MonitorServerModule,
              },
            ],
          },
          {
            path: 'storage',
            module: StorageModule,
          },
          {
            path: 'system',
            children: [
              {
                path: 'config',
                module: SystemConfigModule,
              },
              {
                path: 'dept',
                module: SystemDeptModule,
              },
              {
                path: 'dict',
                children: [
                  {
                    path: 'type',
                    module: SystemDictTypeModule,
                  },
                  {
                    path: 'data',
                    module: SystemDictDataModule,
                  },
                ],
              },
              {
                path: 'mail',
                module: SystemMailModule,
              },
              {
                path: 'menu',
                module: SystemMenuModule,
              },
              {
                path: 'notice',
                module: SystemNoticeModule,
              },
              {
                path: 'post',
                module: SystemPostModule,
                children: [
                  {
                    path: 'auth',
                    module: SystemPostAuthModule,
                  },
                ],
              },
              {
                path: 'role',
                module: SystemRoleModule,
                children: [
                  {
                    path: 'auth',
                    module: SystemRoleAuthModule,
                  },
                  {
                    path: 'menu',
                    module: SystemRoleMenuModule,
                  },
                ],
              },
              {
                path: 'user',
                module: SystemUserModule,
              },
            ],
          },
        ],
      },
      {
        path: 'health',
        module: HealthModule,
      },
    ]),
  ],
})
export class ApisModule {}

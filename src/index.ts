import { Context, Schema } from 'koishi'

export const name = 'callme-qq'

export const inject = ['database']

export interface Config {
  debugRawPayload: boolean
}

export const Config: Schema<Config> = Schema.object({
  debugRawPayload: Schema.boolean().default(false).description('【调试用】是否在控制台打印所有收到消息的底层原始数据报文 (_data)'),
})

export function apply(ctx: Context, config: Config) {
  const logger = ctx.logger('callme-qq')

  if (config.debugRawPayload) {
    ctx.on('message', (session) => {
      logger.info('收到原始消息对象的数据包 _data:', (session.event as any)._data)
    })
  }

  // 前置中间件：从 _data 提取群名片同步到数据库，并兜底 observeUser 确保 session.username 可用
  ctx.middleware(async (session, next) => {
    if (session.platform !== 'qq') return next()

    const rawData = (session.event as any)._data
    const username = rawData?.d?.author?.username

    // 无论是否拿到 _data 中的名字，都先从数据库读取当前昵称，确保 session.username 有值
    const user = await session.observeUser(['name'])

    // 如果 _data 中有名字，且与数据库中的不一致，则更新
    if (username && user.name !== username) {
      user.name = username
      logger.info(`同步用户群名片: ${session.userId} -> ${username}`)
    }

    return next()
  }, true) // prepend，确保在所有其他中间件之前执行
}

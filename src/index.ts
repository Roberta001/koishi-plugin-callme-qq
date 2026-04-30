import { Context, Schema } from 'koishi'

export const name = 'callme-qq'

export const inject = ['database']

export interface Config {
  commandName: string
}

export const Config: Schema<Config> = Schema.object({
  commandName: Schema.string().default('callme').description('用来设置昵称的指令名称，如果不使用内置指令可留空'),
})

export function apply(ctx: Context, config: Config) {
  // 注入 name 字段以便在使用指令时自动读取并保存
  ctx.on('before-attach-user', (_, fields) => {
    fields.add('name')
  })

  // 提供设置昵称的指令
  if (config.commandName) {
    ctx.command(`${config.commandName} <name:text>`, '设置自己的称呼')
      .example(`${config.commandName} 天才黑桃`)
      .alias('我叫')
      .userFields(['id', 'name'])
      .action(async ({ session }, name) => {
        if (!name) return '你要叫什么呢？请输入你的专属称呼哦~'
        session.user.name = name
        await session.user.$update()
        return `好耶，以后就叫你 ${name} 啦！`
      })
  }

  // 拦截未设置昵称的用户
  ctx.before('command/execute', async ({ session, command }) => {
    // 不拦截设置昵称指令本身及 help 指令
    if (command.name === config.commandName || command.name === 'help') return

    if (session.platform === 'qq') {
      const user = session.user as any
      // 已经有昵称或无用户数据则放行
      if (!user || user.name) return

      // 拦截并发送 markdown
      const text = '第一次认识，先告诉我你的专属称呼吧~'
      const markdownContent = `我们好像还没见过面呢～\r\r**第一次认识，先告诉我你的专属称呼吧~**\r\r点击下方按钮设置，或者输入 \`/我叫 你的称呼\``
      
      const buttons = [
        {
          id: '1',
          render_data: { label: '设置称呼', visited_label: '设置称呼', style: 1 },
          action: { type: 2, permission: { type: 2 }, data: `/我叫 `, reply: false, enter: false }
        }
      ]

      session['seq'] = session['seq'] || 0
      const payload: any = {
        msg_type: 2 as const,
        msg_id: session.messageId,
        msg_seq: ++session['seq'],
        content: text,
        markdown: { content: markdownContent },
        keyboard: { content: { rows: [ { buttons } ] } }
      }

      try {
        if (session.isDirect) {
          // @ts-ignore
          await session.qq?.sendPrivateMessage(session.channelId, payload)
        } else {
          // @ts-ignore
          await session.qq?.sendMessage(session.channelId, payload)
        }
      } catch (e: any) {
        ctx.logger('callme-qq').warn('Failed to send QQ Markdown interact buttons:', e.response?.data || e.message || e)
        // 降级文本发送
        await session.send(`${text} 请输入 /我叫 你的称呼`)
      }

      return '' // 返回非空字符串，阻止其他指令和中间件继续执行
    }
  })
}

import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import process from 'node:process'
import { setTimeout as sleep } from 'node:timers/promises'

/** 启动可整体回收的子进程，避免 Chrome 或本地桩留下孤儿进程。 */
export function spawnManaged(command, args, options = {}) {
  return spawn(command, args, {
    ...options,
    detached: process.platform !== 'win32',
  })
}

/** 获取一个当前可用的本地端口，避免上次中断留下的固定端口影响验收。 */
export async function getFreePort() {
  const server = createServer()
  server.unref()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  await new Promise(resolve => server.close(resolve))
  return port
}

/** 结束子进程及其子树，并等待端口释放。 */
export async function stopManaged(child) {
  if (!child?.pid)
    return

  const pid = child.pid
  const waitExit = async (timeout) => {
    if (child.exitCode !== null)
      return
    await Promise.race([once(child, 'exit'), sleep(timeout)])
  }

  try {
    if (process.platform === 'win32')
      spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' })
    else
      process.kill(-pid, 'SIGTERM')
  }
  catch {
    try {
      child.kill('SIGTERM')
    }
    catch {
      // 进程已经退出
    }
  }

  await waitExit(2000)
  if (child.exitCode !== null)
    return

  try {
    if (process.platform === 'win32')
      spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' })
    else
      process.kill(-pid, 'SIGKILL')
  }
  catch {
    try {
      child.kill('SIGKILL')
    }
    catch {
      // 进程已经退出
    }
  }
  await waitExit(1000)
}

/** 按唯一命令行片段清理被子进程重新托管的程序。仅用于临时验收进程。 */
export async function stopMatchingProcesses(pattern) {
  if (process.platform === 'win32')
    return

  for (const signal of ['-TERM', '-KILL']) {
    const killer = spawn('pkill', [signal, '-f', pattern], { stdio: 'ignore' })
    await once(killer, 'exit').catch(() => {})
    if (signal === '-TERM')
      await sleep(250)
  }
}

import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
export default async function launch() {
  const child = spawn(process.execPath, ['--import', 'tsx', 'apps/worker/server.ts', '--production'], {
    env: { ...process.env, PORT: '5198', MAPNOW_HOME: '.mapnow/browser-' + process.pid },
    stdio: 'inherit',
    windowsHide: true,
  })
  for (let i = 0; i < 240; i++) {
    if (child.exitCode !== null) throw Error('Isolated browser server failed')
    try {
      const res = await fetch('http://127.0.0.1:5198/api/projects')
      if (res.ok)
        return () => {
          child.kill()
        }
    } catch {}
    await delay(500)
  }
  child.kill()
  throw Error('Isolated server timed out')
}

// How every check starts its browser: installed Chrome, or the one named in CHROME, with a real graphics card and sound allowed
import { mkdirSync } from 'node:fs'

const LINUX = ['--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface']

mkdirSync(new URL('./shots', import.meta.url), { recursive: true })

export const BROWSER = {
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  args: ['--headless=new', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...(process.platform === 'linux' ? LINUX : [])],
}

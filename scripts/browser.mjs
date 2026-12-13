import { resolve } from 'node:path'
if (existsSync('.tools/playwright-browsers'))
  process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('.tools/playwright-browsers')

import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
export const launch = () =>
  chromium.launch({
    headless: process.env.ARENA_HEADED !== '1',
    ...(existsSync('/Applications/Google Chrome.app') ? { channel: 'chrome' } : {}),
  })

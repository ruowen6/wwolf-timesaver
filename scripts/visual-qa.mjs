import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const baseURL = process.env.VISUAL_QA_URL ?? 'http://127.0.0.1:4173'
const outputDir = resolve('artifacts/visual-qa')
const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const mode = process.argv[2] ?? 'all'

await mkdir(outputDir, { recursive: true })

const browser = await chromium.launch({ executablePath: chromePath, headless: true })
const report = []
let screenshots = 0

const assertViewport = async (page, name) => {
  const metrics = await page.evaluate(() => {
    const interactive = [...document.querySelectorAll('button, a, input, [role="radio"]')]
      .filter((element) => {
        const style = window.getComputedStyle(element)
        return style.display !== 'none' && style.visibility !== 'hidden'
      })
      .map((element) => {
        const box = element.getBoundingClientRect()
        return {
          label: element.getAttribute('aria-label') ?? element.textContent?.trim(),
          width: box.width,
          height: box.height,
        }
      })
      .filter((item) => item.width > 0 && item.height > 0)
    return {
      width: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      shortTargets: interactive.filter((item) => item.width < 44 || item.height < 44),
    }
  })
  if (metrics.scrollWidth > metrics.width)
    throw new Error(`${name}: horizontal overflow ${metrics.scrollWidth} > ${metrics.width}`)
  report.push({ name, ...metrics, shortTargets: metrics.shortTargets.slice(0, 5) })
}

const shot = async (page, name) => {
  await page.waitForTimeout(400)
  await assertViewport(page, name)
  await page.screenshot({ path: resolve(outputDir, `${name}.png`), animations: 'disabled' })
  screenshots += 1
  console.log(`captured ${name}`)
}

const startSetup = async (page) => {
  await page.goto(baseURL)
  await page.getByTestId('create-game').click()
  await page.getByRole('heading', { name: '先把今晚的板子配好' }).waitFor()
}

const confirmSetupDialog = async (page) => {
  await page.getByRole('dialog').getByRole('button', { name: '进入第一夜' }).click()
  await page.waitForTimeout(500)
  await page.getByRole('heading', { name: '天黑请闭眼' }).waitFor()
}

const enterGame = async (page) => {
  await page.getByTestId('confirm-setup').click()
  await confirmSetupDialog(page)
}

const selectSeats = async (page, seats) => {
  for (const seat of seats) await page.locator(`[data-seat="${seat}"]`).click()
}

const registerCurrentRole = async (page, seats) => {
  await selectSeats(page, seats)
  await page.getByTestId('continue-game').click()
}

if (mode !== 'mobile') {
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  await desktop.goto(baseURL)
  await desktop.getByRole('heading', { name: '夜灯', exact: true }).waitFor()
  await shot(desktop, 'desktop-1280-home')
  await desktop.getByTestId('create-game').click()
  await desktop.getByRole('heading', { name: '先把今晚的板子配好' }).waitFor()
  await shot(desktop, 'desktop-1280-setup')
  await desktop.close()

  const tablet = await browser.newPage({ viewport: { width: 768, height: 1024 } })
  await startSetup(tablet)
  await enterGame(tablet)
  await tablet.getByTestId('continue-game').click()
  await selectSeats(tablet, [1, 2, 3])
  await shot(tablet, 'tablet-768-identity-grid')
  await tablet.close()

  const mobile390 = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  await startSetup(mobile390)
  await mobile390.getByTestId('confirm-setup').click()
  await shot(mobile390, 'mobile-390-confirm-dialog-reduced-motion')
  await confirmSetupDialog(mobile390)
  await mobile390.getByTestId('continue-game').click()
  await registerCurrentRole(mobile390, [1, 2, 3])
  await selectSeats(mobile390, [7])
  await mobile390.getByTestId('continue-game').click()
  await registerCurrentRole(mobile390, [4])
  await selectSeats(mobile390, [2])
  await mobile390.getByTestId('continue-game').click()
  await shot(mobile390, 'mobile-390-identity-mask')
  await mobile390.getByRole('button', { name: '查看查验结果' }).click()
  await shot(mobile390, 'mobile-390-identity-revealed')
  await mobile390.close()
}

if (mode !== 'overview') {
  const mobile375 = await browser.newPage({ viewport: { width: 375, height: 812 } })
  await startSetup(mobile375)
  await mobile375.locator('[data-player-count="15"]').click()
  await shot(mobile375, 'mobile-375-setup-player-count')
  await mobile375.locator('[data-role-card="wolf"]').scrollIntoViewIfNeeded()
  await shot(mobile375, 'mobile-375-setup-role-library')
  await mobile375.locator('.rules-section').scrollIntoViewIfNeeded()
  await shot(mobile375, 'mobile-375-setup-role-rules')
  await enterGame(mobile375)
  await mobile375.getByTestId('continue-game').click()
  await registerCurrentRole(mobile375, [1, 2, 3])
  await mobile375.locator('[data-seat="7"]').click()
  await shot(mobile375, 'mobile-375-night-seat-selection')
  await mobile375.getByTestId('continue-game').click()
  await registerCurrentRole(mobile375, [4])
  await mobile375.locator('[data-seat="2"]').click()
  await mobile375.getByTestId('continue-game').click()
  await mobile375.getByRole('button', { name: '查看查验结果' }).click()
  await shot(mobile375, 'mobile-375-seer-reveal')
  await mobile375.getByTestId('continue-game').click()
  await registerCurrentRole(mobile375, [5])
  await mobile375.getByRole('button', { name: '查看狼刀目标' }).click()
  await mobile375.getByTestId('continue-game').click()
  await mobile375
    .getByRole('button', { name: /不使用/ })
    .first()
    .click()
  await mobile375.getByTestId('continue-game').click()
  await mobile375.getByRole('button', { name: /不使用/ }).click()
  await mobile375.getByTestId('continue-game').click()
  await registerCurrentRole(mobile375, [6])
  await mobile375.getByTestId('continue-game').click()
  await mobile375.getByTestId('continue-game').click()
  await shot(mobile375, 'mobile-375-dawn')
  await mobile375.getByTestId('continue-game').click()
  await mobile375.locator('[data-seat="2"]').click()
  await shot(mobile375, 'mobile-375-day-exile')
  await mobile375.getByTestId('continue-game').click()
  await mobile375.getByTestId('continue-game').click()
  await mobile375.getByRole('heading', { name: '完整主持路径，顺利走通' }).waitFor()
  await shot(mobile375, 'mobile-375-summary')
  await mobile375.close()
}

await browser.close()
console.log(JSON.stringify({ baseURL, screenshots, report }, null, 2))

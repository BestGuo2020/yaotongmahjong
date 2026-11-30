import { test, expect } from '@playwright/test'
import { TABLE_ACTION_CUE_DURATION_MS } from '../../src/game/core/presentation/tableActionCue'
import { TABLE_THEME_NAMES } from '../../src/theme/themeIdentity'

test('用户提供的暗杠音效可加载并在浏览器解码', async ({ page }) => {
  await page.goto('/tests/e2e/fixtures/yaotong-kong.html')
  const decoded = await page.evaluate(async () => {
    const response = await fetch('/audio/sounds/angang.ogg')
    if (!response.ok) throw new Error(`暗杠音效加载失败：${response.status}`)
    const context = new AudioContext()
    try {
      const buffer = await context.decodeAudioData(await response.arrayBuffer())
      return { duration: buffer.duration, channels: buffer.numberOfChannels }
    } finally { await context.close() }
  })
  expect(decoded.channels).toBe(1)
  expect(decoded.duration).toBeGreaterThan(1)
  expect(decoded.duration).toBeLessThan(1.2)
})

for (const theme of TABLE_THEME_NAMES) {
  test(`${theme}：吃、碰、杠的动作字各播放一次`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto(`/tests/e2e/fixtures/yaotong-kong.html?theme=${theme}`)
    await expect(page.locator('.game-table-hud')).toBeVisible()

    for (const type of ['chi', 'peng', 'discard-gang'] as const) {
      const animations = await page.evaluate(async ({ type, duration }) => {
        const { __setTableActionCueLab: setCue } = window as Window & {
          __setTableActionCueLab: (action: typeof type | null, seat?: number) => void
        }
        const names: string[] = []
        function record(event: AnimationEvent) {
          if (event.target instanceof HTMLElement && event.target.dataset.actionType === type && !event.pseudoElement) {
            names.push(event.animationName)
          }
        }

        document.addEventListener('animationstart', record)
        try {
          setCue(type, 1)
          await new Promise<void>(resolve => window.setTimeout(resolve, duration))
          return names
        } finally {
          setCue(null)
          document.removeEventListener('animationstart', record)
        }
      }, { type, duration: TABLE_ACTION_CUE_DURATION_MS })

      expect(animations, type).toHaveLength(1)
      await expect(page.locator(`[data-action-type="${type}"]`)).toHaveCount(0)
    }
  })
}

for (const theme of ['happyMahjong', 'llmAnime']) {
  for (const mobile of [false, true]) {
    test(`${theme} ${mobile ? '手机横屏' : '桌面'}：分别显示杠、暗杠和补杠，存杠显示暗杠`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize(mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 })
      await page.goto(`/tests/e2e/fixtures/yaotong-kong.html?theme=${theme}&q=2`)
      await expect(page.getByRole('button', { name: '暗杠', exact: true })).toBeEnabled({ timeout: 30000 })
      for (const [name, type, seat] of [['暗杠', 'concealed-gang', 0], ['明杠', 'discard-gang', 1],
        ['补杠', 'added-gang', 2], ['存杠', 'concealed-gang', 3]] as const) {
        await page.getByRole('combobox', { name: '开杠玩家' }).selectOption(String(seat))
        await page.getByRole('button', { name, exact: true }).click()
        const cue = page.locator(`.action-gang[data-action-type="${type}"][data-action-seat="${seat}"]`)
        const copy = cue.locator(theme === 'llmAnime' ? '.anime-action-copy strong' : 'span')
        const label = name === '补杠' ? '补杠' : name === '明杠' ? '杠' : '暗杠'
        await expect.poll(() => copy.evaluateAll(nodes => nodes.map(node => {
          const { width, height } = node.getBoundingClientRect()
          return { text: node.textContent?.trim(), visible: width > 0 && height > 0, whiteSpace: getComputedStyle(node).whiteSpace }
        }))).toEqual([expect.objectContaining({ text: label, visible: true, ...(name === '明杠' ? {} : { whiteSpace: 'nowrap' }) })])
        await expect(cue).toHaveCount(0)
        await page.getByRole('button', { name: '清除', exact: true }).click()
      }
    })
  }
}

test('成功开杠才出现对应天气，切换玩家与清除正确', async ({ page }) => {
  test.setTimeout(120_000)
  await page.clock.install()
  await page.goto('/tests/e2e/fixtures/yaotong-kong.html?q=2')
  const canvas = page.locator('canvas.mahjong-scene')
  await expect(page.getByRole('button', { name: '明杠', exact: true })).toBeEnabled({ timeout: 30000 })
  // 保留画面时测试只推进检查所需的帧，避免软件渲染持续占用输入线程。
  await page.clock.pauseAt(new Date(Date.now() + 1_000))
  await page.getByLabel('保留验收画面').check()
  for (const [name, kind, seat] of [['明杠', 'tornado', 0], ['补杠', 'tornado', 1], ['暗杠', 'rain', 2], ['存杠', 'rain', 3]] as const) {
    await page.getByRole('combobox', { name: '开杠玩家' }).selectOption(String(seat))
    await page.getByRole('button', { name, exact: true }).click()
    if (name === '明杠') await page.clock.fastForward(1_000)
    if (name === '补杠') await page.clock.fastForward(2_000)
    await page.clock.runFor(48)
    await expect(canvas).toHaveAttribute('data-kong-weather', JSON.stringify([{ seat, kind }]))
    await page.getByRole('button', { name: '清除', exact: true }).click()
    await page.clock.runFor(48)
    await expect(canvas).toHaveAttribute('data-kong-weather', '[]')
  }
  await page.getByRole('combobox', { name: '开杠玩家' }).selectOption('0')
  await page.getByRole('button', { name: '明杠', exact: true }).click()
  await page.clock.fastForward(1_000)
  await page.clock.runFor(48)
  const progress = page.getByRole('slider', { name: '动画进度' })
  await progress.press('Home')
  await page.clock.runFor(48)
  await expect.poll(async () => JSON.parse(await canvas.getAttribute('data-kong-weather-layout') ?? '[]')[0]?.x).toBeGreaterThan(0)
  await progress.press('End')
  await page.clock.runFor(48)
  await expect.poll(async () => JSON.parse(await canvas.getAttribute('data-kong-weather-layout') ?? '[]')[0]?.x).toBeLessThan(0)
  await page.getByRole('button', { name: '暗杠', exact: true }).click()
  await page.clock.runFor(48)
  await expect(canvas).toHaveAttribute('data-kong-weather-layout', /"layer":"screen"/)
  await page.getByRole('button', { name: '清除', exact: true }).click()
  await page.clock.resume()
  await page.getByRole('button', { name: '抢杠', exact: true }).click()
  await expect(page.locator('.game-table-hud')).toHaveAttribute('data-reveal-hands', '1', { timeout: 15000 })
  await expect(canvas).toHaveAttribute('data-kong-weather', '[]')
})

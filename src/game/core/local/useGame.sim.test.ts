import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TileType } from '../contracts/types'
import { createWall } from '../rules/tiles'
import { wallBreakIndexForDealer } from '../rules/wallLayout'
import { useGame } from './useGame'

// 整局模拟：用假定时器驱动完整对局（3 个 AI 玩家自动行动、0 号人类座位
// 由倒计时自动出牌/自动过牌），验证游戏闭环能稳定打完，不卡死、不抛错。

function stubWindow() {
  vi.useFakeTimers()
  vi.stubGlobal('window', {
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
  })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/**
 * 打满一整场「东风场」。
 * 注意：若 AI 回合内的异步动作（如 playAITurn 内部）抛出未捕获异常，
 * vitest 默认会把 unhandledRejection 判为测试失败，无需额外检测。
 */
async function playOneMatch(maxSteps = 8000) {
  const game = useGame({ playSound: () => {}, playSoundAndWait: async () => {} })
  const startPromise = game.startGame('east')
  const settledRounds: string[] = []
  let steps = 0
  while (steps < maxSteps) {
    steps += 1
    if (game.matchFinished.value || game.phase.value === 'finished') break
    if (game.phase.value === 'settled') {
      settledRounds.push(String(game.round.value))
      checkTileCountInvariant(game)
      game.nextRound()
      continue
    }
    if (game.phase.value === 'lobby') break
    await vi.advanceTimersByTimeAsync(1000)
  }
  await startPromise
  return {
    finished: game.matchFinished.value || game.phase.value === 'finished',
    steps,
    phase: game.phase.value,
    round: game.round.value,
    settledRounds,
    scores: game.players.map((player) => ({ name: player.name, score: player.score })),
  }
}

/**
 * 手牌数守恒（结算稳定态）：hand.length + 副露张数 === 13 + 杠数 + 花数 + 额外一张。
 * 额外一张通常由摸牌标记表示；开局四红中在首回合前结算时，庄家仍保留发牌时跳出的第 14 张。
 * 回归守卫：点杠若连摸两张，杠后手牌多一张，四副露时不是单骑（此断言会失败）。
 */
function checkTileCountInvariant(game: ReturnType<typeof useGame>) {
  const endedDuringDeal = game.result.value?.fourRed && game.players.every(player =>
    player.discards.length === 0 && player.melds.every(meld => meld.type === 'flower'))
  game.players.forEach((player, seat) => {
    if (player.redCount >= 4) return   // 四红中：末张红中直接胡牌，无补摸，drawnTileIndex 残留
    const meldTiles = player.melds.reduce((sum, meld) => sum + (meld.tiles?.length ?? 0), 0)
    const kongs = player.melds.filter((meld) => meld.type === 'gang' || meld.type === 'angang').length
    const flowers = player.melds.filter((meld) => meld.type === 'flower').length
    const drawn = player.drawnTileIndex >= 0 || (endedDuringDeal && seat === game.dealer.value) ? 1 : 0
    const actual = player.hand.length + meldTiles
    const expected = 13 + kongs + flowers + drawn
    expect(
      actual,
      `牌数不守恒: ${player.name} hand=${player.hand.length} melds=${meldTiles} kongs=${kongs} flowers=${flowers} drawn=${drawn}`,
    ).toBe(expected)
  })
}

describe('整局模拟：东风场自动打完', () => {
  it('闲家开局四红中直接结算时，庄家保留起手的第 14 张牌', async () => {
    stubWindow()
    const dealtWall: TileType[] = createWall().filter(tile => tile !== 'red')
    dealtWall.splice(4, 0, 'red', 'red', 'red', 'red')
    const openingDice: [number, number] = [1, 1]
    const breakIndex = wallBreakIndexForDealer(openingDice, 0)
    const initialWall = [...dealtWall.slice(-breakIndex), ...dealtWall.slice(0, -breakIndex)]
    const game = useGame({ playSound: () => {}, playSoundAndWait: async () => {} })
    const started = game.startGame('east', { initialWall, openingDice })
    await vi.advanceTimersByTimeAsync(20_000)
    await started
    expect(game.phase.value).toBe('settled')
    expect(game.result.value).toMatchObject({ fourRed: true, winnerIndex: 1 })
    checkTileCountInvariant(game)
  })

  it('连续 3 场对局都能打完且无异常', async () => {
    stubWindow()
    for (let match = 1; match <= 3; match += 1) {
      const result = await playOneMatch()
      // 每场必须完整打到「finished」，证明 AI 闭环不会卡死
      expect(result.finished).toBe(true)
      // 每场至少完成一局才证明闭环在运转
      expect(result.settledRounds.length).toBeGreaterThan(0)
      // 分数守恒：4 名玩家起始各 1000，任意时刻总和应为 4000
      expect(result.scores.reduce((sum, player) => sum + player.score, 0)).toBe(4000)
    }
  }, 120_000)

  it('单人场在固定步数内能到达结算或打完，不出死循环', async () => {
    stubWindow()
    const result = await playOneMatch()
    expect(result.steps).toBeLessThan(8000)
    expect(result.phase === 'finished' || result.phase === 'settled').toBe(true)
  }, 120_000)
})

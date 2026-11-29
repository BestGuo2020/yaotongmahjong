<script setup lang="ts">
import { computed, ref } from 'vue'
import MahjongTile from '../MahjongTile.vue'
import YaotongPaymentMap from './YaotongPaymentMap.vue'
import type { GamePlayer } from '../../game/core/contracts/types'
import { useEffectPlayer } from '../../game/core/presentation/useAudio'
import type { Account, GameState, Transfer } from '../../game/variants/yaotong/types'
import { toSharedTile } from '../../game/variants/yaotong/useYaotongPort'
import { formatYaotongPatternLabel } from '../../game/variants/yaotong/presentation'
import type { TableThemeName } from '../table/three/tableTheme'
import type { BiliToySeatProfiles } from '../../platform/bilitoy'
import { handScoreFormula, yaoUsageText } from './huScoreBreakdown'
import { YAO } from '../../game/variants/yaotong/tiles'
const props = defineProps<{ state: GameState; players: GamePlayer[]; roomProfiles?: BiliToySeatProfiles; themeName?: TableThemeName }>()
const result = computed(() => props.state.result!)
const detailOpen = ref(false)
const selectedSeat = ref(0)
const selectedValue = computed(() => result.value.values[selectedSeat.value])
const pair = ref<{ from: number; to: number; account?: Account } | null>(null)
const entries = computed(() =>
  result.value.transfers.filter(
    (entry) =>
      (entry.from === selectedSeat.value || entry.to === selectedSeat.value) &&
      (!pair.value ||
        ((!pair.value.account || entry.account === pair.value.account) &&
          ((entry.from === pair.value.from && entry.to === pair.value.to) ||
            (entry.from === pair.value.to && entry.to === pair.value.from)))),
  ),
)
const playEffect = useEffectPlayer()
const transferSign = (entry: Transfer) => (entry.to === selectedSeat.value ? '+' : '−')
function selectPlayer(seat: number) {
  selectedSeat.value = seat
  pair.value = null
}
function inspect(value: { from: number; to: number; account?: Account }) {
  pair.value = value
  detailOpen.value = true
  if (entries.value.some((entry) => entry.account === '幺筒责任分')) playEffect?.('zerenji.wav', 0.35)
}
</script>
<template>
  <section class="yaotong-ledger">
    <p v-if="result.kind === 'penalty'">{{ players[result.offender!].name }} · {{ result.reason }}</p>
    <b v-if="state.dice[0] === state.dice[1]" class="settlement-double" title="全部适用分数已乘2">同点 ×2</b>
    <div v-if="result.indicator !== null" class="yaotong-flip">
      <span>指示牌</span
      ><MahjongTile :theme-name="themeName" :tile="toSharedTile(result.indicator)" small disabled /><span
        >→ 翻鸡</span
      ><MahjongTile :theme-name="themeName" :tile="toSharedTile(result.chicken!)" small disabled />
    </div>
    <p class="yaotong-hand-score">
      <b>{{ players[selectedSeat].name }}</b> ·
      <template v-if="selectedValue">
        单份胡分：<template v-if="selectedValue.patterns.length">{{ handScoreFormula(selectedValue) }} = {{ selectedValue.h }}分</template>
        <template v-else>{{ selectedValue.h }}分（仅基础分）</template>
        <span class="yaotong-yao-use">{{ yaoUsageText(selectedValue, state.players[selectedSeat].hand, result.tile === YAO) }}</span>
      </template>
      <template v-else>本局未胡牌</template>
    </p>
    <YaotongPaymentMap
      :transfers="result.transfers"
      :players="players"
      :room-profiles="roomProfiles"
      :theme-name="themeName"
      :hand-number="state.handNumber"
      :burned-seats="
        result.kind === 'win' ? state.players.flatMap((player, seat) => (player.burned ? [seat] : [])) : []
      "
      @inspect="inspect"
      @select="selectPlayer"
    />
    <details :open="detailOpen" @toggle="detailOpen = ($event.target as HTMLDetailsElement).open">
      <summary>分项账单 · {{ entries.length }} 笔</summary>
      <button v-if="pair" class="secondary" @click="pair = null">查看该玩家全部收付</button>
      <div class="yaotong-ledger-scroll">
        <table>
          <thead>
            <tr>
              <th>付款 → 收款</th>
              <th>分项 / 依据</th>
              <th :title="`正负号以${players[selectedSeat].name}的收付为准`">分数</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(entry, i) in entries" :key="i">
              <td>{{ players[entry.from].name }} → {{ players[entry.to].name }}</td>
              <td>
                {{ entry.account }}<small>{{ entry.account === '胡牌分' && result.values[entry.to] ? handScoreFormula(result.values[entry.to]!) : formatYaotongPatternLabel(entry.reason) }}</small>
                <small v-if="entry.account === '胡牌分' && result.values[entry.to]" class="yaotong-yao-use">{{ yaoUsageText(result.values[entry.to], state.players[entry.to].hand, result.tile === YAO) }}</small>
              </td>
              <td
                class="ledger-amount"
                :class="{ income: entry.to === selectedSeat, expense: entry.from === selectedSeat }"
                :title="`${players[selectedSeat].name}的${entry.to === selectedSeat ? '收入' : '支出'}`"
              >
                <template v-if="entry.multiplier === 2">{{ transferSign(entry) }}{{ entry.base }} × 2 = </template>{{ transferSign(entry) }}{{ entry.amount }}分
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  </section>
</template>
<style scoped>
.yaotong-yao-use { display: block; margin-top: 4px; color: var(--theme-text-muted); font-size: 11px; line-height: 1.5; }
.yaotong-ledger {
  color: var(--theme-text);
  text-align: center;
}
.yaotong-ledger h3 {
  margin: 8px 0;
  color: var(--theme-accent-text);
}
.yaotong-ledger p {
  font-size: 12px;
  line-height: 1.6;
  margin: 8px 0;
}
.yaotong-flip {
  display: flex;
  justify-content: center;
  gap: 15px;
  align-items: center;
  margin: 12px 0;
  font-size: 12px;
}
.yaotong-flip .mahjong-tile {
  --tile-width: 33px;
  top: 0;
  margin-bottom: 6px;
  transform: none;
  filter: none;
  background-origin: border-box;
  background-position: center;
}
@container game (max-height: 600px) {
  .yaotong-flip .mahjong-tile { --tile-width: 27px; }
}
.yaotong-ledger details {
  margin: 12px 0;
  border: 1px solid var(--theme-border);
  border-radius: 8px;
  padding: 10px;
  text-align: left;
}
.yaotong-ledger summary {
  font-size: 12px;
  cursor: pointer;
  color: var(--theme-accent-text);
}
.yaotong-ledger-scroll {
  max-height: 180px;
  overflow: auto;
}
.yaotong-ledger table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
}
.yaotong-ledger td,
.yaotong-ledger th {
  padding: 8px 6px;
  border-bottom: 1px solid var(--theme-border);
}
.yaotong-ledger th:last-child,
.yaotong-ledger td:last-child {
  white-space: nowrap;
  text-align: left;
}
.ledger-amount {
  font-variant-numeric: tabular-nums;
}
.ledger-amount.income {
  color: var(--theme-positive);
  font-weight: 700;
}
.ledger-amount.expense {
  color: var(--theme-negative);
  font-weight: 700;
}
.yaotong-ledger td small {
  display: block;
  opacity: 0.65;
  font-size: 9px;
  margin-top: 3px;
}
.yaotong-ledger button {
  font-size: 11px;
  margin-top: 10px;
  padding: 7px 12px;
}
</style>

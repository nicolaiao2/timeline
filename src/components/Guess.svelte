<script lang="ts">
  import { MAX_ANSWER } from '../../shared/questions';

  let { online, onlock }: { online: boolean; onlock: (guess: number) => void } = $props();

  const MIDDLE = MAX_ANSWER / 2;
  let value = $state<number | null | undefined>(null);
  const valid = $derived(typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_ANSWER);
  const step = (by: number) => (value = Math.min(MAX_ANSWER, Math.max(0, Math.round(value ?? MIDDLE) + by)));
</script>

<form novalidate onsubmit={(e) => { e.preventDefault(); if (valid && online) onlock(value!); }}>
  <div class="number">
    <button type="button" class="btn plain" aria-label="Én ned" onclick={() => step(-1)}>−</button>
    <input type="number" inputmode="numeric" min="0" max={MAX_ANSWER} step="1" placeholder="?" autocomplete="off" aria-label="Svaret ditt" bind:value />
    <button type="button" class="btn plain" aria-label="Én opp" onclick={() => step(1)}>+</button>
  </div>
  <div>
    <!-- Tapping the handle where it already stands gives no input event, but still means the middle. -->
    <input
      type="range" min="0" max={MAX_ANSWER} step="1" aria-label="Dra for å velge et tall" value={value ?? MIDDLE}
      oninput={(e) => (value = e.currentTarget.valueAsNumber)} onclick={() => (value ??= MIDDLE)}
    />
    <div class="scale" aria-hidden="true"><span>0</span><span>{MIDDLE}</span><span>{MAX_ANSWER}</span></div>
  </div>
  <button class="btn" disabled={!valid || !online}>{valid ? `Lås ${value}` : 'Velg et tall fra 0 til 1000'}</button>
</form>

<style>
  form { display: grid; gap: 1rem; width: 100%; max-width: 32rem; margin: 0 auto; }
  .number { display: grid; grid-template-columns: 4rem minmax(0, 1fr) 4rem; gap: .5rem; align-items: center; }
  .number .btn { min-height: 4rem; padding: 0; font-size: 2rem; }
  .number input { min-height: 5rem; font: 400 3rem/1 var(--hand); text-align: center; appearance: textfield; }
  .number input::-webkit-inner-spin-button { appearance: none; margin: 0; }
  input[type='range'] { appearance: none; display: block; width: 100%; height: 3.25rem; margin: 0; background: url(/pencil/axis.svg) 50% / auto 10px repeat-x; cursor: pointer; touch-action: pan-y; }
  input[type='range']::-webkit-slider-thumb { appearance: none; width: 2.75rem; height: 2.75rem; border: 2px solid var(--ink); border-radius: 52% 48% 45% 55% / 48% 55% 45% 52%; background: var(--sienna); }
  input[type='range']::-moz-range-thumb { box-sizing: border-box; width: 2.75rem; height: 2.75rem; border: 2px solid var(--ink); border-radius: 52% 48% 45% 55% / 48% 55% 45% 52%; background: var(--sienna); }
  .scale { display: grid; grid-template-columns: repeat(3, 1fr); color: var(--graphite); font: 400 1.125rem/1 var(--hand); }
  .scale :nth-child(2) { text-align: center; }
  .scale :last-child { text-align: right; }
</style>

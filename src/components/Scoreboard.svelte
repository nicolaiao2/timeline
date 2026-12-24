<script lang="ts">
  import { onMount } from 'svelte';
  import { flip } from 'svelte/animate';
  import { prefersReducedMotion, Tween } from 'svelte/motion';
  import type { PublicPlayer } from '../../shared/game';

  /** `lowest` puts the lowest score on top. */
  let { players, me, lowest = false }: { players: PublicPlayer[]; me: string; lowest?: boolean } = $props();

  const COUNT_AT = 700;
  const COUNT_MS = 900;
  const SWAP_AT = COUNT_AT + COUNT_MS + 200;
  const BAUBLES = ['#b03427', '#2f6b45', '#97660c', '#2f5590'];

  // First the standings before this round, then the points come in, then the rows change places.
  const calm = prefersReducedMotion.current;
  const counted = new Tween(calm ? 1 : 0, { duration: calm ? 0 : COUNT_MS });
  let swapped = $state(calm);
  onMount(() => {
    if (calm) return;
    const timers = [setTimeout(() => (counted.target = 1), COUNT_AT), setTimeout(() => (swapped = true), SWAP_AT)];
    return () => timers.forEach(clearTimeout);
  });

  const before = (p: PublicPlayer) => p.score - p.points;
  const ahead = (a: number, b: number) => (lowest ? a < b : a > b);
  const byScore = (a: number, b: number) => (lowest ? a - b : b - a);
  const passedBy = (p: PublicPlayer) => players.filter((o) => ahead(before(o), before(p)) && ahead(p.score, o.score));
  const climbed = (p: PublicPlayer) => swapped && passedBy(p).length > 0;
  // The old order also settles equal scores, so nobody moves without a reason.
  const old = $derived([...players].sort((a, b) => byScore(before(a), before(b))));
  const rows = $derived(swapped ? [...old].sort((a, b) => byScore(a.score, b.score)) : old);
  const rank = (p: PublicPlayer) => 1 + players.filter((o) => (swapped ? ahead(o.score, p.score) : ahead(before(o), before(p)))).length;
  const color = (p: PublicPlayer) => BAUBLES[players.indexOf(p) % BAUBLES.length];
  const news = $derived.by(() => {
    const [climber] = [...old].sort((a, b) => passedBy(b).length - passedBy(a).length);
    const passed = climber ? passedBy(climber) : [];
    if (!passed.length) return '';
    return `${climber.name} klatrer forbi ${passed.length > 2 ? `${passed.length} andre` : passed.map((p) => p.name).join(' og ')}!`;
  });
</script>

<div class="board">
  <p class="news" role="status">{swapped ? news : ''}</p>
  <ol>
    {#each rows as p (p.id)}
      <li animate:flip={{ duration: calm ? 0 : 1000 }} class={{ mine: p.id === me, climbed: climbed(p) }}>
        <svg viewBox="0 0 40 46" aria-hidden="true">
          <path class="hook" d="M20 7C16 1 25 0 20.500 5" />
          <path class="ball" style:fill={color(p)} d="M20 9C31 8.500 37.500 16 37 26.500 36.500 37 29.500 43.500 20 43.500 10 43.500 3 36.500 3 26.500 3 16 10 9 20 9Z" />
          <path class="shine" d="M9 22C10 17.500 12.500 15 16 13.500M8.500 27 9 28" />
          <path class="cap" d="M16 9.500C16 8 16.200 7 16.500 5.800 19 5.300 21.500 5.400 24 5.800 24 7 24.300 8.200 24 9.600Z" />
          <text x="20" y="33">{rank(p)}</text>
        </svg>
        <span class="sr">{rank(p)}. plass:</span>
        <span class="name">{p.name}{p.id === me ? ' (deg)' : ''}{#if climbed(p)}<b aria-hidden="true"> ▲</b>{/if}</span>
        {#if p.points || lowest}<span class="plus">+{p.points}</span>{/if}
        <span class="score">{Math.round(before(p) + p.points * counted.current)}</span>
      </li>
    {/each}
  </ol>
</div>

<style>
  .board { width: 100%; max-width: 36rem; margin: 0 auto; }
  .news { display: grid; place-items: center; min-height: 3.5rem; text-align: center; font: 400 1.25rem/1.4 var(--hand); color: var(--sage); overflow-wrap: anywhere; }
  ol { list-style: none; margin: .25rem 0 0; padding: 0; display: grid; gap: .375rem; }
  li {
    position: relative; display: flex; align-items: center; gap: .625rem; min-height: 3.5rem; padding: 0 .25rem;
    border: 8px solid transparent; border-image: url(/pencil/frame-a.svg) 12 fill / 10px stretch;
  }
  li:nth-child(even) { border-image-source: url(/pencil/frame-b.svg); }
  .mine .name { text-decoration: underline; text-decoration-color: var(--sienna); text-decoration-thickness: 2px; text-underline-offset: 4px; }
  /* A climber passes in front of the others. */
  .climbed { z-index: 1; }
  .climbed::before { content: ''; position: absolute; inset: 0; z-index: -1; background: #e0a526; opacity: .45; mask: url(/pencil/hatch.svg); }
  .climbed svg { animation: swing 1.1s var(--ease); transform-origin: 50% 0; }
  .climbed b { margin-left: .375rem; color: var(--sage); }
  svg { flex: none; width: 2.5rem; overflow: visible; stroke: var(--ink); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  .hook { fill: none; }
  .cap { fill: #e8b33a; }
  .shine { fill: none; stroke: #fff; stroke-width: 2; opacity: .7; }
  text { fill: #fff; stroke: none; font: 400 19px var(--hand); text-anchor: middle; }
  .name { flex: 1; min-width: 0; font: 400 1.25rem/1.2 var(--hand); overflow-wrap: anywhere; }
  .plus { color: var(--sage); font-weight: 700; }
  .score { min-width: 3.25rem; text-align: right; font: 400 1.375rem/1 var(--hand); font-variant-numeric: tabular-nums; }
  @keyframes swing { 25% { transform: rotate(16deg); } 50% { transform: rotate(-12deg); } 75% { transform: rotate(6deg); } }
</style>

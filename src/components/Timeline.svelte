<script lang="ts">
  import type { PublicCard } from '../../shared/game';

  interface Props {
    cards: PublicCard[];
    /** Set when the viewer may choose a place. */
    onpick?: (slot: number) => void;
    slot?: number | null;
    /** What to show in `slot`: a card waiting there, or one that turned out wrong. */
    held?: PublicCard | null;
    wrong?: boolean;
    /** Index of a card that was just placed correctly. */
    fresh?: number | null;
  }
  let { cards, onpick, slot = null, held = null, wrong = false, fresh = null }: Props = $props();

  const place = (i: number) =>
    i === 0 ? `før ${cards[0].year}` : i === cards.length ? `etter ${cards[i - 1].year}` : `mellom ${cards[i - 1].year} og ${cards[i].year}`;
</script>

{#snippet gap(i: number)}
  {#if held && slot === i}
    <li class={["held", { wrong }]}>
      <span class="year">{held.year ?? '?'}</span>
      <div class="card {held.category}">{held.title}</div>
    </li>
  {:else if onpick}
    <li class="gap">
      <span class="year"></span>
      <button onclick={() => onpick(i)}>Legg {place(i)}</button>
    </li>
  {/if}
{/snippet}

<ol>
  {#each cards as card, i}
    {@render gap(i)}
    <li class={{ fresh: fresh === i }}>
      <span class="year">{card.year}</span>
      <div class="card {card.category}">{card.title}</div>
    </li>
  {/each}
  {@render gap(cards.length)}
</ol>

<style>
  ol { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: 5rem minmax(0, 1fr); gap: .75rem; }
  .year {
    display: grid; align-items: center; padding-left: 1.125rem; color: var(--ink);
    font: 700 1.75rem/1 var(--display); font-variant-numeric: tabular-nums;
    background: repeating-linear-gradient(var(--ink) 0 2px, transparent 2px 12px) 0 0 / .625rem 100% no-repeat, var(--tape);
  }
  li:first-child .year { border-radius: 4px 4px 0 0; }
  li:last-child .year { border-radius: 0 0 4px 4px; }
  .card { margin: .3rem 0; padding: .7rem .875rem; min-height: 3.25rem; display: grid; align-items: center; border-radius: 6px; background: var(--paper); color: var(--ink); font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
  .hendelse { box-shadow: inset 6px 0 var(--hendelse); }
  .musikk { box-shadow: inset 6px 0 var(--musikk); }
  .annet { box-shadow: inset 6px 0 var(--annet); }
  button { margin: .3rem 0; min-height: 3rem; width: 100%; padding: .25rem .875rem; text-align: left; border: 2px dashed #9cc4b4; border-radius: 6px; background: var(--mat-dark); color: var(--soft); }
  .held .card { outline: 3px solid var(--tape); }
  .held.wrong .card { outline-color: #ff9d8c; text-decoration: line-through; }
  .fresh .card { outline: 3px solid #7be39d; animation: land .35s ease-out; }
  @keyframes land { from { transform: translateX(1.5rem); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .fresh .card { animation: none; } }
</style>

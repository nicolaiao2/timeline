<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import type { PublicCard } from '../../shared/game';
  import Icon from './Icon.svelte';

  interface Props {
    cards: PublicCard[];
    /** First and last year on the indicator. */
    from?: number;
    to?: number;
    /** Set when the viewer may choose a place. */
    onpick?: (slot: number) => void;
    slot?: number | null;
    /** The card waiting for a place or lying in `slot`. Its year is still hidden. */
    held?: PublicCard | null;
    /** Index of the card that was just revealed. */
    fresh?: number | null;
  }
  let {
    cards, from = cards[0]?.year ?? 0, to = cards.at(-1)?.year ?? from,
    onpick, slot = null, held = null, fresh = null,
  }: Props = $props();

  /** Room between two cards. Also the width of the buttons there. */
  const GAP = 30;
  const TAP = 6;
  const EDGE = 56;

  let scroller = $state<HTMLElement>();
  let heldCard = $state<HTMLElement>();
  let width = $state(0);
  let cardHeight = $state(0);

  // Every card sits in a cell. An open slot takes one cell and moves the later cards along.
  let drag = $state.raw<{ x: number; y: number; tilt: number } | null>(null);
  let hover = $state<number | null>(null);
  const cardWidth = $derived(width < 380 ? 104 : width < 600 ? 112 : 168);
  const step = $derived(cardWidth + GAP);
  const open = $derived(held ? hover ?? slot : null);
  const parked = $derived(!drag && open === null);
  const lane = $derived(held && onpick ? cardHeight + 16 : 0);
  const cells = $derived(cards.length + (open === null ? 0 : 1));
  const total = $derived(GAP + cells * step);
  const cell = (index: number, count = cells) => Math.max(0, (width - GAP - count * step) / 2) + GAP + index * step;
  const cardX = (i: number) => cell(open !== null && i >= open ? i + 1 : i);
  const gapX = (i: number) => (i === 0 ? cardX(0) - GAP : cardX(i - 1) + cardWidth);
  const at = $derived(drag ?? (open === null ? { x: 0, y: -lane } : { x: cell(open), y: 0 }));

  // Two cards may share both year and title.
  const keyed = $derived.by(() => {
    const seen: Record<string, number> = {};
    return cards.map((card) => {
      const name = `${card.year} ${card.title}`;
      seen[name] = (seen[name] ?? 0) + 1;
      return { card, key: `${name} ${seen[name]}` };
    });
  });

  const place = (i: number) =>
    !cards.length ? 'her' : i === 0 ? `før ${cards[0].year}` : i === cards.length ? `etter ${cards[i - 1].year}` : `mellom ${cards[i - 1].year} og ${cards[i].year}`;
  const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
  const percent = (year: number) => Math.min(100, Math.max(0, ((year - from) / (to - from || 1)) * 100));
  const range = $derived.by(() => {
    if (open === null || !held) return null;
    const left = percent(cards[open - 1]?.year ?? from);
    return { left, width: percent(cards[open]?.year ?? to) - left };
  });

  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
  /** Where the held card is now, measured from the start of the line. */
  const here = () => (slot === null ? { x: scroller!.scrollLeft + (width - cardWidth) / 2, y: -lane, tilt: 0 } : { x: cell(slot), y: 0, tilt: 0 });

  let frame = 0;
  let last = 0;
  let moved = false;
  let begin = { x: 0, y: 0, scroll: 0, pointerX: 0, pointerY: 0 };
  let pointer = { x: 0, y: 0 };

  function grab(e: PointerEvent) {
    if (!onpick || e.button !== 0 || drag) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointer = { x: e.clientX, y: e.clientY };
    drag = here();
    begin = { x: drag.x, y: drag.y, scroll: scroller!.scrollLeft, pointerX: e.clientX, pointerY: e.clientY };
    moved = false;
    last = performance.now();
    frame = requestAnimationFrame(follow);
  }

  function follow(now: number) {
    if (!drag || !scroller) return;
    if (!onpick) return release();
    const elapsed = Math.min(now - last, 50);
    last = now;
    frame = requestAnimationFrame(follow);
    if (!moved && Math.hypot(pointer.x - begin.pointerX, pointer.y - begin.pointerY) < TAP) return;
    moved = true;

    const box = scroller.getBoundingClientRect();
    const past = Math.min(0, pointer.x - box.left - EDGE) + Math.max(0, pointer.x - box.right + EDGE);
    if (past) scroller.scrollLeft += clamp(past / EDGE, -1, 1) * elapsed * 0.7;

    const x = clamp(begin.x + pointer.x - begin.pointerX + scroller.scrollLeft - begin.scroll, 0, Math.max(width, total) - cardWidth);
    const y = clamp(begin.y + pointer.y - begin.pointerY, -lane, 0);
    if (hover === null && slot === null) {
      // The line is still closed, so the first gap goes where the card points now.
      hover = clamp(Math.ceil((x - cell(0)) / step), 0, cards.length);
    } else {
      const position = (x - cell(0, cards.length + 1)) / step;
      // A little extra distance before switching keeps the gap from flickering between two places.
      if (hover === null || Math.abs(position - hover) > 0.58) hover = clamp(Math.round(position), 0, cards.length);
    }
    drag = { x, y, tilt: drag.tilt * 0.8 + clamp((x - drag.x) * 0.5, -5, 5) * 0.2 };
  }

  function release() {
    cancelAnimationFrame(frame);
    drag = null;
    hover = null;
  }

  function drop() {
    if (!drag) return;
    const target = moved ? hover : null;
    release();
    if (target !== null) onpick?.(target);
  }

  async function pick(i: number) {
    if (slot === null) {
      // Leaves the sticky lane at the same spot, so the card can glide from there.
      drag = here();
      await tick();
      heldCard?.getBoundingClientRect();
      drag = null;
    }
    onpick?.(i);
    heldCard?.focus({ preventScroll: true });
  }

  /** A tap on a card means the nearest side of it, so the player never has to aim for the plus. */
  function tapLine(e: MouseEvent & { currentTarget: HTMLElement }) {
    if (!onpick || (e.target as Element).closest('.held, .gap')) return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    void pick(cards.filter((_, i) => cardX(i) + cardWidth / 2 < x).length);
  }

  /** The ruler shows the whole period, so a tap there reaches places outside the screen. */
  function tapRuler(e: MouseEvent & { currentTarget: HTMLElement }) {
    if (!onpick) return;
    const box = e.currentTarget.getBoundingClientRect();
    const year = from + ((e.clientX - box.left) / box.width) * (to - from);
    void pick(cards.filter((c) => c.year! < year).length);
  }

  function key(e: KeyboardEvent) {
    const now = slot ?? Math.floor(cards.length / 2);
    const to = { ArrowLeft: slot === null ? now : now - 1, ArrowRight: now + 1, Home: 0, End: cards.length }[e.key];
    if (to === undefined || drag) return;
    e.preventDefault();
    void pick(clamp(to, 0, cards.length));
  }

  // A chosen place outside the visible part scrolls into view.
  $effect(() => {
    if (slot === null || !width || !scroller) return;
    const box = scroller;
    const x = untrack(() => cell(slot, cards.length + (held ? 1 : 0)));
    void tick().then(() => {
      if (x < box.scrollLeft + GAP || x + cardWidth > box.scrollLeft + width - GAP) {
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        box.scrollTo({ left: x - (width - cardWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
      }
    });
  });
  // The middle of the line is the shortest way to every place.
  let centred = false;
  $effect(() => {
    if (!width || centred) return;
    centred = true;
    if (slot === null) void tick().then(() => { if (scroller) scroller.scrollLeft = (scroller.scrollWidth - width) / 2; });
  });
  onDestroy(() => cancelAnimationFrame(frame));
</script>

{#snippet face(card: PublicCard)}
  <span class="mark"><Icon name={card.category} /></span>
  <span class="title">{card.title}</span>
{/snippet}

<div class="timeline">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="scroller" bind:this={scroller} bind:clientWidth={width} tabindex="0" role="region" aria-label="Kortene på tidslinjen">
    {#if width}
      <!-- The plus buttons and the arrow keys do the same without a pointer. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <ol onclick={tapLine} style:width="{Math.max(width, total)}px" style:padding-top="{lane}px" style:--w="{cardWidth}px" class={{ busy: hover !== null, open: onpick }}>
        {#if held}
          <li class={['held', { parked, dragging: drag }]} style:transform="translate({at.x}px, {at.y}px)" style:left={parked ? `${(width - cardWidth) / 2}px` : null}>
            {#if onpick}
              <button
                class={['card', held.category, { alt: held.title.length % 2 }]} bind:this={heldCard} bind:offsetHeight={cardHeight}
                style:transform={drag ? `rotate(${drag.tilt}deg) scale(1.04)` : null}
                aria-label="{held.title}. {slot === null ? 'Ikke plassert' : capital(place(slot))}. Flytt med piltastene."
                onpointerdown={grab} onpointermove={(e) => (pointer = { x: e.clientX, y: e.clientY })}
                onpointerup={drop} onpointercancel={release} onkeydown={key}
              >{@render face(held)}</button>
              {#if parked}<span class="hint left"><Icon name="venstre" /></span><span class="hint right"><Icon name="hoyre" /></span>{/if}
            {:else}
              <div class={['card', held.category, { alt: held.title.length % 2 }]}>
                {@render face(held)}
              </div>
            {/if}
            <span class="year">{parked || drag ? '' : '?'}</span>
          </li>
        {/if}
        {#if drag && open !== null}
          {#key open}<li class="ghost" style:transform="translateX({cell(open)}px)" aria-hidden="true"><div class="card"></div><span>?</span></li>{/key}
        {/if}
        {#each keyed as { card, key }, i (key)}
          {#if onpick && open !== i}{@render gap(i)}{/if}
          <li class={{ fresh: fresh === i }} style:transform="translateX({cardX(i)}px)">
            <div class={['card', card.category, { alt: card.title.length % 2 }]}>{@render face(card)}</div>
            <span class="year">{card.year}</span>
            {#if fresh === i}<svg class="ring" viewBox="0 0 100 44" aria-hidden="true"><path pathLength="1" d="M70 5C44 0 8 5 5 21c-2 16 34 20 57 17 22-3 35-11 32-21C91 6 62 3 38 6" /></svg>{/if}
          </li>
        {/each}
        {#if onpick && open !== cards.length}{@render gap(cards.length)}{/if}
      </ol>
    {/if}
  </div>

  {#if held}
    <p class="where" aria-live="polite">
      {#if open !== null}{capital(place(open))}{:else if onpick}Trykk der kortet hører hjemme{/if}
    </p>
  {/if}

  <div class="span" role="group" aria-label="Tidslinjen går fra {from} til {to}">
    <b>{from}</b>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class={['ruler', { open: onpick }]} onclick={tapRuler}>
      {#if range}<i class="range" style:left="{range.left}%" style:width="{range.width}%"></i>{/if}
      {#each keyed as { card, key } (key)}<i class="dot {card.category}" style:left="{percent(card.year!)}%"></i>{/each}
    </div>
    <b>{to}</b>
  </div>
</div>

{#snippet gap(i: number)}
  <li class="gap" style:transform="translateX({gapX(i)}px)">
    <button onclick={() => pick(i)} aria-label="Legg {place(i)}"><Icon name="pluss" /></button>
  </li>
{/snippet}

<style>
  /* The unseen background fetches the dashed frame before the first drag. */
  .timeline { background: url(/pencil/frame-dashed.svg) 0 0 / 0 0 no-repeat; display: grid; gap: .75rem; grid-template-columns: minmax(0, 1fr); }
  .scroller { overflow: auto hidden; margin: 0 -1.25rem; padding: .625rem 0 .5rem; scrollbar-width: thin; scrollbar-color: var(--lead) transparent; }
  .scroller:focus-visible { outline-offset: -3px; }
  ol {
    list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 100%;
    background: url(/pencil/axis.svg) 0 calc(100% - 2.375rem) repeat-x; transition: padding .35s var(--ease);
  }
  li {
    grid-area: 1 / 1; justify-self: start; position: relative; width: var(--w); display: flex; flex-direction: column;
    transition: transform .38s var(--snap); pointer-events: none;
  }
  li > * { pointer-events: auto; }
  /* The empty year of a loose card lies over the cards below it and must not take their taps. */
  li > .year { pointer-events: none; }
  .open { cursor: pointer; }

  .card {
    position: relative; flex: 1; width: 100%; min-height: 7rem; display: flex; flex-direction: column; gap: .375rem; padding: 0;
    border: 12px solid transparent; border-image: url(/pencil/frame-a.svg) 12 fill / 12px stretch;
    background: none; color: var(--ink); text-align: left; font: 400 .9375rem/1.25 var(--body);
  }
  .card.alt { border-image-source: url(/pencil/frame-b.svg); }
  .title { overflow-wrap: anywhere; hyphens: auto; hyphenate-limit-chars: 11 4 4; }
  li:not(.held) .title { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5; line-clamp: 5; overflow: hidden; }
  .hendelse { --tone: var(--sienna); }
  .musikk { --tone: var(--cobalt); }
  .annet { --tone: var(--sage); }
  .mark { position: relative; display: flex; align-items: center; height: 1.625rem; color: var(--tone); }
  .mark::after { content: ''; flex: 1; align-self: stretch; margin-left: .5rem; background: var(--tone); opacity: .8; mask: url(/pencil/hatch.svg); border-radius: 40% 8px 60% 10px / 8px 50% 10px 60%; }

  /* The stem ties the card to the line, with the year below. */
  .year, .ghost span { display: grid; place-items: end center; height: 3.75rem; font: 400 1.375rem/1.5 var(--hand); }
  .year::before {
    content: ''; position: absolute; left: 50%; bottom: 2rem; width: 2px; height: 1.625rem; background: var(--graphite);
    border-radius: 2px; transform: rotate(2deg);
  }

  .held { z-index: 3; }
  .held button { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; transition: transform .25s var(--snap); }
  /* A hatched pencil shadow shows which card is loose. */
  .held::before { content: ''; position: absolute; inset: 12px -4px calc(3.75rem - 4px) 12px; z-index: -1; background: var(--cobalt); opacity: .5; mask: url(/pencil/hatch.svg); transition: transform .25s var(--ease); }
  .dragging::before { transform: translate(6px, 8px); }
  .held:is(.parked, .dragging) .year::before { opacity: 0; }
  .parked { position: sticky; }
  .dragging { transition: none; z-index: 4; }
  .dragging button { cursor: grabbing; }
  .hint { position: absolute; top: calc((100% - 3.75rem) / 2 - .75rem); color: var(--graphite); font-size: 1.25rem; pointer-events: none; }
  .hint.left { right: calc(100% + .5rem); animation: nudge 1.4s var(--ease) 3 reverse; }
  .hint.right { left: calc(100% + .5rem); animation: nudge 1.4s var(--ease) 3; }

  .ghost { transition: none; z-index: 0; animation: appear .2s var(--ease); }
  .ghost .card { border-image-source: url(/pencil/frame-dashed.svg); }
  .ghost span { color: var(--cobalt); }

  .gap { width: 30px; z-index: 1; padding-bottom: 3.75rem; }
  .gap button { flex: 1; display: grid; place-items: center; padding: 0; border: 0; background: none; color: var(--cobalt); font-size: 1.125rem; transition: background-color .15s, opacity .15s; }
  .gap button:hover { background: color-mix(in srgb, var(--cobalt) 12%, transparent); border-radius: 40% 55% 45% 60% / 12px; }
  .busy .gap button { opacity: 0; }

  .ring { position: absolute; fill: none; stroke-linecap: round; overflow: visible; pointer-events: none; }
  .ring { left: 50%; bottom: -.25rem; width: 5.25rem; height: 2.375rem; margin-left: -2.625rem; stroke: var(--sage); stroke-width: 2.5; }
  .ring path { stroke-dasharray: 1; animation: draw .7s .1s var(--ease) backwards; }
  .fresh .year { color: var(--sage); }

  .where { min-height: 1.75rem; text-align: center; font: 400 1.125rem/1.5 var(--hand); color: var(--cobalt); }

  /* Always in view, also when the page is taller than the screen. */
  .span {
    position: sticky; bottom: var(--bar, auto); z-index: 5; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 1rem; align-items: center;
    padding: .375rem 0; background: var(--paper) url(/pencil/grain.svg);
  }
  .span b { font: 400 1.25rem/1.4 var(--hand); }
  .ruler { position: relative; height: 1.75rem; background: url(/pencil/rule.svg) 0 50% repeat-x; }
  .ruler.open { height: 2.75rem; }
  .ruler::before, .ruler::after { content: ''; position: absolute; top: 25%; height: 50%; width: 2px; background: var(--graphite); transform: rotate(3deg); }
  .ruler::after { right: 0; }
  .dot { position: absolute; z-index: 1; top: 50%; width: 11px; height: 11px; margin: -5.5px; background: var(--tone); border-radius: 52% 48% 45% 55% / 48% 55% 45% 52%; box-shadow: 0 0 0 2px var(--paper); transition: left .3s var(--ease); }
  .range { position: absolute; top: 12%; height: 76%; min-width: 6px; background: var(--cobalt); opacity: .7; mask: url(/pencil/hatch.svg); transition: left .3s var(--ease), width .3s var(--ease); }

  @media (max-height: 700px) {
    .card { min-height: 5.5rem; }
    .timeline { gap: .25rem; }
    .where { position: sticky; bottom: calc(var(--bar, 0rem) + 3.25rem); z-index: 5; background: var(--paper) url(/pencil/grain.svg); }
  }

  @keyframes nudge { 50% { transform: translateX(6px); } }
  @keyframes appear { from { opacity: 0; } }
  @keyframes draw { from { stroke-dashoffset: 1; } }
</style>

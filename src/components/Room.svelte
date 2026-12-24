<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Seat } from '../../shared/protocol';
  import { seat as savedSeat } from '../lib/api';
  import { keepAwake, RoomConnection } from '../lib/room.svelte';
  import Icon from './Icon.svelte';
  import Timeline from './Timeline.svelte';

  let { seat }: { seat: Seat } = $props();
  // svelte-ignore state_referenced_locally
  const room = new RoomConnection(seat);
  const sleep = keepAwake();
  onDestroy(() => { room.close(); sleep(); });

  const view = $derived(room.view);
  const isHost = $derived(view?.me === 'host');
  const myTurn = $derived(!!view && view.currentId === view.me);
  const nameOf = (id: string | null) => view?.players.find((p) => p.id === id)?.name ?? '';
  const names = (ids: string[]) => new Intl.ListFormat('nb').format(ids.map(nameOf));
  const CATEGORY = { hendelse: 'Hendelse', musikk: 'Musikk', annet: 'Annet' };

  // Choices belong to one turn, so a new turn starts clean.
  const turn = $derived(view?.turn);
  let picked = $state<{ turn: number; slot: number } | null>(null);
  let looking = $state<{ turn: number; id: string } | null>(null);
  const pickedSlot = $derived(picked?.turn === turn ? picked!.slot : null);
  const shownId = $derived(looking && looking.turn === turn && view?.players.some((p) => p.id === looking!.id) ? looking.id : view?.currentId);
  const shown = $derived(view?.players.find((p) => p.id === shownId));
  const onCurrent = $derived(shownId === view?.currentId);
  const slot = $derived(view?.step === 'placing' ? pickedSlot : view?.slot ?? null);

  $effect(() => {
    if (turn) scrollTo(0, 0);
  });

  // Neste takes the place of Avslør, so a double tap must not pass the answer by.
  const revealed = $derived(view?.step === 'revealed');
  let mayGoOn = $state(false);
  $effect(() => {
    mayGoOn = false;
    if (!revealed) return;
    const timer = setTimeout(() => (mayGoOn = true), 800);
    return () => clearTimeout(timer);
  });

  function leave() {
    if (view?.phase === 'finished' || room.gone || confirm('Forlate økten? Du kan ikke komme inn igjen på samme plass.')) {
      savedSeat.clear();
      location.hash = '#/';
    }
  }
  function removePlayer(id: string) {
    if (confirm(`Fjerne ${nameOf(id)} fra økten?`)) room.send({ type: 'remove', id });
  }
</script>

{#if room.gone}
  <div class="paper">
    <h2>Økten er ikke tilgjengelig</h2>
    <p>Den er avsluttet, eller du er fjernet fra den.</p>
    <button class="btn" onclick={leave}>Til forsiden</button>
  </div>
{:else if !view}
  <p role="status">Kobler til økten {seat.code} …</p>
{:else}
  <div class={['stack', { playing: view.phase === 'playing', wide: view.phase !== 'lobby' }]}>
    {#if !room.online}<p class="error" role="status">Mistet forbindelsen. Kobler til igjen …</p>{/if}
    {#if room.error}<p class="error" role="alert">{room.error}</p>{/if}

    {#if view.phase === 'lobby'}
      <section class="paper lobby">
        <p>Koden til økten</p>
        <p class="bigcode">{view.code}</p>
        <p class="muted">Førstemann til {view.goal} kort vinner.</p>
      </section>
      <section class="stack">
        <h2>{view.players.length ? `${view.players.length} har blitt med` : 'Venter på spillere'}</h2>
        <ul class="joined">
          {#each view.players as p (p.id)}
            <li>
              <span>{p.name}{p.id === view.me ? ' (deg)' : ''}{p.connected ? '' : ' – frakoblet'}</span>
              {#if isHost}<button class="link" onclick={() => removePlayer(p.id)}>Fjern<span class="sr"> {p.name}</span></button>{/if}
            </li>
          {/each}
        </ul>
      </section>
      {#if isHost}
        <button class="btn" disabled={!view.players.length || !room.online} onclick={() => room.send({ type: 'start' })}>Start spillet</button>
      {:else}
        <p>Spillederen starter når alle er klare.</p>
      {/if}
      <button class="link" onclick={leave}>Forlat økten</button>
    {:else if view.phase === 'playing' && view.card && shown}
      <section class={['now', { placing: myTurn && view.step === 'placing' }]}>
        <p class="muted">{myTurn ? 'Din tur' : `${nameOf(view.currentId)} har tur`} · {CATEGORY[view.card.category]} <Icon name={view.card.category} /></p>
        <h1>{view.card.title}</h1>
        <div role="status">
          {#if view.step === 'revealed'}
            <p class={['verdict', { right: view.correct }]}>{view.card.year} – {view.correct ? 'riktig!' : 'feil plass'}</p>
          {:else if view.step === 'locked'}
            <p>Svaret er låst. {isHost ? 'Avslør når dere er klare.' : 'Spillederen avslører snart.'}</p>
          {/if}
        </div>
        {#if view.card.link}<a class="btn plain" href={view.card.link} target="_blank" rel="noreferrer">Åpne lenken</a>{/if}
      </section>

      <div class="players" role="group" aria-label="Vis tidslinjen til">
        {#each view.players as p (p.id)}
          <button aria-pressed={p.id === shownId} onclick={() => (looking = { turn: view.turn, id: p.id })}>
            {p.id === view.me ? 'Deg' : p.name}{p.connected ? '' : ' (frakoblet)'} <b>{p.timeline.length}</b>
          </button>
        {/each}
      </div>
      <p class="caption">{shown.id === view.me ? 'Din tidslinje' : `Tidslinjen til ${shown.name}`}: {shown.timeline.length} av {view.goal} kort</p>

      {#key `${view.turn} ${shown.id}`}<Timeline
        cards={shown.timeline} from={view.from} to={view.to}
        onpick={myTurn && onCurrent && view.step === 'placing' ? (i) => (picked = { turn: view.turn, slot: i }) : undefined}
        slot={onCurrent ? slot : null}
        held={onCurrent && !(view.step === 'revealed' && view.correct) ? view.card : null}
        wrong={view.step === 'revealed'}
        fresh={onCurrent && view.step === 'revealed' && view.correct ? view.slot : null}
      />{/key}
      {#if isHost}<button class="link" onclick={() => removePlayer(shown.id)}>Fjern {shown.name} fra økten</button>{/if}

      {#if isHost}
        <div class="bar">
          {#if view.step === 'revealed'}
            <button class="btn" disabled={!room.online || !mayGoOn} onclick={() => room.send({ type: 'next', turn: view.turn })}>Neste</button>
          {:else}
            <button class="btn plain" disabled={!room.online} onclick={() => confirm('Hoppe over turen? Kortet går ut av spillet.') && room.send({ type: 'skip', turn: view.turn })}>Hopp over</button>
            <button class="btn" disabled={!room.online || view.step !== 'locked'} onclick={() => room.send({ type: 'reveal', turn: view.turn })}>
              {view.step === 'locked' ? 'Avslør' : 'Venter på svar'}
            </button>
          {/if}
        </div>
      {:else if myTurn && view.step === 'placing'}
        <div class="bar">
          <button class="btn" disabled={!room.online || pickedSlot === null || !onCurrent} onclick={() => pickedSlot !== null && room.send({ type: 'lock', turn: view.turn, slot: pickedSlot })}>
            {pickedSlot === null ? 'Velg en plass' : 'Lås svar'}
          </button>
        </div>
      {/if}
    {:else}
      <header class="paper narrow">
        <p class="muted">Spillet er slutt</p>
        <h1>{view.winners.length ? `${names(view.winners)} vant!` : 'Ingen vinner'}</h1>
      </header>
      {#each [...view.players].sort((a, b) => b.timeline.length - a.timeline.length) as p (p.id)}
        <section class="stack result">
          <h2>{p.name}: {p.timeline.length} kort</h2>
          <Timeline cards={p.timeline} from={view.from} to={view.to} />
        </section>
      {/each}
      {#if isHost}<a class="btn narrow" href="#/ny" onclick={savedSeat.clear}>Start en ny økt</a>{/if}
      <button class="link" onclick={leave}>Forlat økten</button>
    {/if}
  </div>
{/if}

<style>
  .playing { --bar: calc(5rem + env(safe-area-inset-bottom)); gap: .875rem; padding-bottom: 4rem; }
  .narrow { width: 100%; max-width: 32rem; margin: 0 auto; }
  .lobby { text-align: center; justify-items: center; gap: .5rem; padding-block: 1.25rem; }
  .bigcode { font: 400 clamp(4rem, 21vw, 5.5rem)/1.1 var(--hand); letter-spacing: .1em; margin-right: -.1em; }
  .joined { list-style: none; margin: 0; padding: 0; }
  .joined li { display: flex; justify-content: space-between; align-items: center; min-height: 3.5rem; background: url(/pencil/rule.svg) 0 100% repeat-x; font-size: 1.1875rem; overflow-wrap: anywhere; }
  .now { display: grid; gap: .375rem; justify-items: center; text-align: center; }
  .now .muted { display: flex; align-items: center; gap: .375rem; }
  .now h1 { font-size: clamp(1.625rem, 5.5vw, 2.5rem); max-width: 26ch; overflow-wrap: anywhere; }
  .verdict { font: 400 1.625rem/1.2 var(--hand); color: var(--sienna); }
  .verdict.right { color: var(--sage); }
  .players { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 1rem; }
  .players button { position: relative; min-height: 2.75rem; padding: .25rem .375rem; border: 0; background: none; color: var(--graphite); overflow-wrap: anywhere; }
  .players button::after { content: ''; position: absolute; inset: auto 0 .125rem; height: .5rem; background: var(--cobalt); mask: url(/pencil/underline.svg) 0 0 / 100% 100% no-repeat; clip-path: inset(0 100% 0 0); transition: clip-path .3s var(--ease); }
  .players button:hover { color: var(--ink); }
  .players button[aria-pressed='true'] { color: var(--ink); }
  .players button[aria-pressed='true']::after { clip-path: inset(0); }
  .caption { text-align: center; color: var(--graphite); font-size: 1rem; }
  /* On a short screen the card itself shows the title while it is being placed. */
  @media (max-height: 700px) {
    .playing { gap: .375rem; margin-top: -.75rem; }
    .placing h1, .caption { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
  .result { gap: .5rem; padding-top: 1.5rem; background: url(/pencil/rule.svg) repeat-x; }
  .bar { position: fixed; inset: auto 0 0; z-index: 6; display: flex; gap: .75rem; padding: .75rem max(1.25rem, calc(50vw - 15rem)) calc(.75rem + env(safe-area-inset-bottom)); background: url(/pencil/rule.svg) repeat-x, var(--paper) url(/pencil/grain.svg); }
  .bar .btn { flex: 1; }
  .bar .btn.plain { flex: 0 0 auto; }
</style>

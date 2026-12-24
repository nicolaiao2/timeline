<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Seat } from '../../shared/protocol';
  import { myDeck, seat as savedSeat } from '../lib/api';
  import { keepAwake, RoomConnection } from '../lib/room.svelte';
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
  const deckId = myDeck.get();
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
  <div class={['stack', { playing: view.phase === 'playing' }]}>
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
      <section class="paper now">
        <p class="muted">{myTurn ? 'Din tur' : `${nameOf(view.currentId)} har tur`} · {CATEGORY[view.card.category]}</p>
        <h1>{view.card.title}</h1>
        <div role="status">
          {#if view.step === 'revealed'}
            <p class={['verdict', { right: view.correct }]}>{view.card.year} – {view.correct ? 'riktig!' : 'feil plass'}</p>
          {:else if view.step === 'locked'}
            <p>Svaret er låst. {isHost ? 'Avslør når dere er klare.' : 'Spillederen avslører snart.'}</p>
          {/if}
        </div>
        {#if view.card.link}<a class="btn listen" href={view.card.link} target="_blank" rel="noreferrer">Åpne lenken</a>{/if}
      </section>

      <div class="players" role="group" aria-label="Vis tidslinjen til">
        {#each view.players as p (p.id)}
          <button aria-pressed={p.id === shownId} onclick={() => (looking = { turn: view.turn, id: p.id })}>
            {p.id === view.me ? 'Deg' : p.name}{p.connected ? '' : ' (frakoblet)'} <b>{p.timeline.length}</b>
          </button>
        {/each}
      </div>
      <p class="caption">{shown.id === view.me ? 'Din tidslinje' : `Tidslinjen til ${shown.name}`}: {shown.timeline.length} av {view.goal} kort</p>

      <Timeline
        cards={shown.timeline}
        onpick={myTurn && onCurrent && view.step === 'placing' ? (i) => (picked = { turn: view.turn, slot: i }) : undefined}
        slot={onCurrent ? slot : null}
        held={onCurrent && !(view.step === 'revealed' && view.correct) ? view.card : null}
        wrong={view.step === 'revealed'}
        fresh={onCurrent && view.step === 'revealed' && view.correct ? view.slot : null}
      />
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
      <header class="paper">
        <p class="muted">Spillet er slutt</p>
        <h1>{view.winners.length ? `${names(view.winners)} vant!` : 'Ingen vinner'}</h1>
      </header>
      {#each [...view.players].sort((a, b) => b.timeline.length - a.timeline.length) as p (p.id)}
        <section class="stack result">
          <h2>{p.name}: {p.timeline.length} kort</h2>
          <Timeline cards={p.timeline} />
        </section>
      {/each}
      {#if isHost && deckId}<a class="btn listen" href="#/kort/{deckId}" onclick={savedSeat.clear}>Start en ny økt</a>{/if}
      <button class="link" onclick={leave}>Forlat økten</button>
    {/if}
  </div>
{/if}

<style>
  .playing { padding-bottom: 5.5rem; }
  .lobby { text-align: center; justify-items: center; }
  .bigcode { font: 700 5.5rem/1 var(--display); letter-spacing: .12em; margin-right: -.12em; }
  .joined { list-style: none; margin: 0; padding: 0; }
  .joined li { display: flex; justify-content: space-between; align-items: center; min-height: 3.25rem; border-bottom: 1px solid #3a7663; font-weight: 600; font-size: 1.2rem; overflow-wrap: anywhere; }
  .now { position: sticky; top: max(.5rem, env(safe-area-inset-top)); z-index: 2; gap: .375rem; box-shadow: 0 0 0 .5rem var(--mat); }
  .now h1 { font-size: 1.875rem; overflow-wrap: anywhere; }
  .verdict { font: 700 1.625rem/1.1 var(--display); color: var(--wrong); }
  .verdict.right { color: var(--right); }
  .listen { display: grid; place-items: center; text-decoration: none; }
  .players { display: flex; flex-wrap: wrap; gap: .5rem; }
  .players button { min-height: 2.75rem; padding: .25rem .875rem; border: 2px solid #9cc4b4; border-radius: 6px; background: var(--mat-dark); color: var(--paper); overflow-wrap: anywhere; }
  .players button[aria-pressed='true'] { background: var(--soft); color: var(--ink); border-color: var(--soft); }
  .caption { color: var(--soft); }
  .result { margin-top: .75rem; gap: .5rem; }
  .bar { position: fixed; inset: auto 0 0; z-index: 3; display: flex; gap: .625rem; padding: .75rem max(1rem, calc(50vw - 16rem)) calc(.75rem + env(safe-area-inset-bottom)); background: var(--mat-dark); }
  .bar .btn { flex: 1; }
  .bar .btn.plain { flex: 0 0 auto; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>

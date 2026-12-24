<script lang="ts">
  import { onDestroy } from 'svelte';
  import { MAX_POINTS, pointsAfter, type PublicCard } from '../../shared/game';
  import type { Seat } from '../../shared/protocol';
  import { seat as savedSeat } from '../lib/api';
  import { keepAwake, RoomConnection } from '../lib/room.svelte';
  import Guess from './Guess.svelte';
  import Icon from './Icon.svelte';
  import Scoreboard from './Scoreboard.svelte';
  import Timeline from './Timeline.svelte';
  import Trees from './Trees.svelte';

  let { seat }: { seat: Seat } = $props();
  // svelte-ignore state_referenced_locally
  const room = new RoomConnection(seat);
  const sleep = keepAwake();
  onDestroy(() => { room.close(); sleep(); });

  const view = $derived(room.view);
  const tusen = $derived(view?.mode === 'tusen');
  const isHost = $derived(view?.me === 'host');
  const nameOf = (id: string | null) => view?.players.find((p) => p.id === id)?.name ?? '';
  const names = (ids: string[]) => new Intl.ListFormat('nb').format(ids.map(nameOf));
  const CATEGORY = { hendelse: 'Hendelse', musikk: 'Musikk', annet: 'Annet' };

  const ANSWER_MS = 6000;
  /** Long enough for the rows to change places before the host can move on. */
  const BOARD_MS = 3000;

  const round = $derived(view?.round);
  const placing = $derived(view?.step === 'placing');
  const revealed = $derived(view?.step === 'revealed');
  const me = $derived(view?.players.find((p) => p.id === view.me));
  const waitingFor = $derived(view?.players.filter((p) => !p.locked) ?? []);

  // A choice belongs to one round, so a new round starts clean.
  let picked = $state<{ round: number; slot: number } | null>(null);
  const pickedSlot = $derived(picked && picked.round === round ? picked.slot : null);
  const choosing = $derived(placing && !!me && !me.locked);

  $effect(() => {
    if (round) scrollTo(0, 0);
  });

  // After every round: first the answer, then the scoreboard, then the host may go on.
  let stage = $state<'answer' | 'board' | 'ready'>('answer');
  $effect(() => {
    stage = 'answer';
    if (!revealed || !round) return;
    const timers = [
      setTimeout(() => { stage = 'board'; scrollTo(0, 0); }, ANSWER_MS),
      setTimeout(() => (stage = 'ready'), ANSWER_MS + BOARD_MS),
    ];
    return () => timers.forEach(clearTimeout);
  });
  // The session can also end because everyone left, and then there is no answer to show.
  const board = $derived(view?.phase === 'finished' && !revealed ? true : revealed && stage !== 'answer');

  let now = $state(performance.now());
  const shownAt = $derived(view ? performance.now() - view.elapsed : 0);
  const worth = $derived(pointsAfter(now - shownAt));
  $effect(() => {
    if (!placing) return;
    const timer = setInterval(() => (now = performance.now()), 100);
    return () => clearInterval(timer);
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
        <p class="muted">{view.rounds} runder. {tusen ? 'Gjett et tall fra 0 til 1000. Avstanden til fasiten blir poengene dine, og lavest sum vinner.' : 'Raske og riktige svar gir flest poeng.'}</p>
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
      <Trees />
      <button class="link" onclick={leave}>Forlat økten</button>
    {:else if board}
      <header class="now">
        <p class="muted">{view.phase === 'finished' ? 'Spillet er slutt' : `Etter runde ${view.round} av ${view.rounds}`}</p>
        <h1>{view.phase !== 'finished' ? 'Poengtavlen' : view.winners.length ? `${names(view.winners)} vant!` : 'Ingen vinner'}</h1>
      </header>
      {#if tusen}<p class="centre muted">Lavest poengsum er best</p>{/if}
      <Scoreboard players={view.players} me={view.me} lowest={tusen} />
      {#if view.phase === 'finished'}
        <Trees />
        {#if !tusen}<Timeline cards={view.timeline} from={view.from} to={view.to} />{/if}
        {#if isHost}<a class="btn narrow" href={tusen ? '#/ny/tusen' : '#/ny'} onclick={savedSeat.clear}>Start en ny økt</a>{/if}
        <button class="link" onclick={leave}>Forlat økten</button>
      {:else if view.next}
        {@render upNext(view.next)}
      {:else}
        <p class="centre">Spillederen gjør klart neste {tusen ? 'spørsmål' : 'kort'}.</p>
      {/if}
    {:else}
      <section class={['now', { choosing: choosing && !tusen }]}>
        {#if view.card}
          <p class="muted">Runde {view.round} av {view.rounds}{#if !tusen}{' '}· {CATEGORY[view.card.category]} <Icon name={view.card.category} />{/if}</p>
          <h1>{view.card.title}</h1>
          {#if view.card.link}<a class="btn plain" href={view.card.link} target="_blank" rel="noreferrer">Åpne lenken</a>{/if}
        {:else}
          {#if !tusen}<p class="muted">Dette kortet ligger på tidslinjen fra start</p>{/if}
          <h1>{isHost ? `Klar for første ${tusen ? 'spørsmål' : 'kort'}?` : 'Gjør deg klar!'}</h1>
          {#if !isHost}<p>Spillederen viser snart det første {tusen ? 'spørsmålet' : 'kortet'}.</p>{/if}
        {/if}
        {#if placing && !me?.locked && !tusen}
          <div class="candle" aria-hidden="true">
            <div class="wax" style:width="{(worth / MAX_POINTS) * 100}%"><svg viewBox="0 0 20 30"><path class="flame" d="M10 1C15 9 18 13 17 19 16 26 4 26 3 19 2 13 8 9 10 1Z" /><path class="core" d="M10 13C13 17 13 22 10 23 7 22 7 17 10 13Z" /></svg></div>
            <span>{worth}</span>
          </div>
        {/if}
        <div role="status">
          {#if revealed && view.card && tusen}
            <p class="answer">{view.card.year}</p>
            {#if me}<p class={['verdict', { right: me.points === 0 }]}>{me.guess === null ? 'Du rakk ikke å svare. +1000' : me.points ? `Du bommet med ${me.points}` : 'Midt i blinken!'}</p>{/if}
          {:else if revealed && view.card}
            <p class={['verdict', { right: me?.points }]}>{view.card.year}{#if me}{' – '}{me.points ? `riktig! +${me.points}` : me.locked ? 'feil plass' : 'du rakk ikke å svare'}{/if}</p>
          {:else if me?.locked && placing}
            <p>Svaret er låst{tusen ? ` på ${view.slot}` : ''}. Venter på {waitingFor.length > 3 ? `${waitingFor.length} andre` : names(waitingFor.map((p) => p.id))}.</p>
          {/if}
        </div>
      </section>

      {#if tusen && choosing}
        {#key view.round}<Guess online={room.online} onlock={(slot) => room.send({ type: 'lock', round: view.round, slot })} />{/key}
      {/if}
      {#if !tusen}{#key view.round}<Timeline
        cards={view.timeline} from={view.from} to={view.to}
        onpick={choosing ? (i) => (picked = { round: view.round, slot: i }) : undefined}
        slot={revealed ? view.placed : placing ? view.slot ?? pickedSlot : null}
        held={placing && me ? view.card : null}
        fresh={revealed ? view.placed : null}
      />{/key}{/if}

      {#if tusen && revealed}
        <ol class="guesses narrow" aria-label="Svarene, nærmest først">
          {#each [...view.players].sort((a, b) => a.points - b.points) as p (p.id)}
            <li><span>{p.id === view.me ? 'Deg' : p.name}</span><b>{p.guess ?? 'ikke svart'}</b><em>+{p.points}</em></li>
          {/each}
        </ol>
      {:else if view.step !== 'waiting'}
        <ul class="players" aria-label={revealed ? 'Poeng i runden' : 'Hvem har låst'}>
          {#each view.players as p (p.id)}
            <li class={{ done: revealed ? p.points : p.locked }}>
              {p.id === view.me ? 'Deg' : p.name}{p.connected ? '' : ' (frakoblet)'}
              <b>{revealed ? `+${p.points}` : p.locked ? 'låst' : '…'}</b>
              {#if isHost && placing && !p.locked}<button class="link" onclick={() => removePlayer(p.id)}>Fjern<span class="sr"> {p.name}</span></button>{/if}
            </li>
          {/each}
        </ul>
      {/if}
      {#if view.step === 'waiting' && view.next}{@render upNext(view.next)}{/if}

      {#if isHost && placing}
        <div class="bar">
          <p>{view.players.length - waitingFor.length} av {view.players.length} har låst</p>
          <button class="btn plain" disabled={!room.online} onclick={() => confirm('Avslutte runden nå? De som ikke har låst, får ' + (tusen ? '1000 poeng.' : 'ingen poeng.')) && room.send({ type: 'reveal', round: view.round })}>Avslutt runden</button>
        </div>
      {:else if choosing && !tusen}
        <div class="bar">
          <button class="btn" disabled={!room.online || pickedSlot === null} onclick={() => pickedSlot !== null && room.send({ type: 'lock', round: view.round, slot: pickedSlot })}>
            {pickedSlot === null ? 'Velg en plass' : 'Lås svar'}
          </button>
        </div>
      {/if}
    {/if}
  </div>
{/if}

{#snippet upNext(card: PublicCard)}
  <section class="paper narrow next">
    <p class="muted">{#if tusen}Neste spørsmål{:else}Neste kort · {CATEGORY[card.category]} <Icon name={card.category} />{/if}</p>
    <h2>{card.title}</h2>
    <p>Bare du ser dette. {tusen ? 'Les det gjerne høyt når du viser det.' : 'Klokken starter når du viser kortet.'}</p>
    {#if card.link}<a class="btn plain" href={card.link} target="_blank" rel="noreferrer">Åpne lenken</a>{/if}
  </section>
  <div class="bar">
    <button class="btn" disabled={!room.online || (revealed && stage !== 'ready')} onclick={() => view && room.send({ type: 'show', round: view.round })}>{tusen ? 'Vis spørsmålet' : 'Vis kortet'}</button>
  </div>
{/snippet}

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
  .answer { font: 400 clamp(4rem, 21vw, 5.5rem)/1.1 var(--hand); }
  .guesses { list-style: none; padding: 0; }
  .guesses li { display: grid; grid-template-columns: minmax(0, 1fr) auto 4rem; gap: .75rem; align-items: center; min-height: 3rem; background: url(/pencil/rule.svg) 0 100% repeat-x; overflow-wrap: anywhere; }
  .guesses b { font: 400 1.375rem/1 var(--hand); }
  .guesses em { font-style: normal; text-align: right; color: var(--graphite); font-variant-numeric: tabular-nums; }
  .players { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: .125rem 1.25rem; color: var(--graphite); overflow-wrap: anywhere; }
  .players .done { color: var(--ink); }
  .players .done b { color: var(--sage); }
  .centre { text-align: center; }
  .next { gap: .5rem; overflow-wrap: anywhere; }
  .next .muted { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem; }
  /* The candle burns down as the answer loses value. */
  .candle { display: flex; align-items: center; gap: .75rem; width: min(100%, 24rem); height: 2rem; }
  .candle span { margin-left: auto; font: 400 1.375rem/1 var(--hand); color: var(--sienna); font-variant-numeric: tabular-nums; }
  .wax { position: relative; flex: 0 1 auto; max-width: calc(100% - 5rem); height: .875rem; border: 1.5px solid var(--ink); border-radius: 5px 3px 6px 4px / 4px 6px 3px 5px; background: repeating-linear-gradient(115deg, #c8392b 0 9px, #e9d9c4 9px 15px); }
  .wax svg { position: absolute; left: calc(100% - 2px); top: 50%; width: 1.125rem; margin-top: -.875rem; transform: rotate(90deg); overflow: visible; }
  .flame { fill: #eeb02f; stroke: var(--ink); stroke-width: 1.5; }
  .core { fill: #d9512c; }
  /* On a short screen the card itself shows the title while it is being placed. */
  @media (max-height: 700px) {
    .playing { gap: .375rem; }
    .choosing h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
  .bar { position: fixed; inset: auto 0 0; z-index: 6; display: flex; gap: .75rem; padding: .75rem max(1.25rem, calc(50vw - 15rem)) calc(.75rem + env(safe-area-inset-bottom)); background: url(/pencil/rule.svg) repeat-x, var(--paper) url(/pencil/grain.svg); }
  .bar p { flex: 1; align-self: center; font: 400 1.25rem/1.2 var(--hand); }
  .bar .btn { flex: 1; }
  .bar .btn.plain { flex: 0 0 auto; }
</style>

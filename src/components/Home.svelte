<script lang="ts">
  import { createDeck, joinRoom, message, myDeck, seat } from '../lib/api';

  let code = $state('');
  let name = $state('');
  let error = $state('');
  let busy = $state(false);
  const current = seat.get();
  const deckId = myDeck.get();

  async function run(work: () => Promise<void>) {
    error = '';
    busy = true;
    try { await work(); } catch (e) { error = message(e); }
    busy = false;
  }

  const join = () => run(async () => {
    const wanted = code.trim().toUpperCase();
    if (wanted !== seat.get()?.code) {
      if (!seat.mayReplace()) return;
      seat.set(await joinRoom(wanted, name));
    }
    location.hash = '#/spill';
  });

  const newDeck = () => run(async () => {
    if (deckId && !confirm('Lage en ny, tom kortstokk? Den gamle finnes bare via den hemmelige lenken, så ta vare på den først.')) return;
    const { id } = await createDeck();
    myDeck.set(id);
    location.hash = `#/kort/${id}`;
  });
</script>

<div class="stack">
  <header>
    <h1>Tidslinje</h1>
    <p>Hva kom først? Plasser kortet riktig, og bygg den lengste tidslinjen.</p>
  </header>

  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if current}<a class="btn resume" href="#/spill">Tilbake til økten {current.code}</a>{/if}

  <form class="paper" onsubmit={(e) => { e.preventDefault(); void join(); }}>
    <h2>Bli med i en økt</h2>
    <label>Kode
      <input class="code" bind:value={code} required minlength="4" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" />
    </label>
    <label>Navn på deg eller laget
      <input bind:value={name} required maxlength="24" autocomplete="off" />
    </label>
    <button class="btn" disabled={busy}>Bli med</button>
  </form>

  <section class="host">
    <h2>Er du spilleder?</h2>
    <p>Lag kortstokken og start økten herfra.</p>
    <div class="row">
      {#if deckId}<a class="btn plain" href="#/kort/{deckId}">Åpne kortstokken</a>{/if}
      <button class="btn plain" onclick={newDeck} disabled={busy}>Lag ny kortstokk</button>
    </div>
  </section>
</div>

<style>
  header { border-left: 1.5rem solid var(--tape); padding: .25rem 0 .25rem 1rem; }
  h1 { font-size: 3.5rem; }
  header p { max-width: 24rem; }
  .code { font: 700 2.25rem/1 var(--display); letter-spacing: .35em; text-transform: uppercase; }
  a.btn { display: grid; place-items: center; text-align: center; text-decoration: none; }
  .host { display: grid; gap: .625rem; padding: .5rem 0; }
</style>

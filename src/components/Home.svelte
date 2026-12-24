<script lang="ts">
  import { joinRoom, message, seat } from '../lib/api';
  import Trees from './Trees.svelte';

  let code = $state('');
  let name = $state('');
  let error = $state('');
  let busy = $state(false);
  const current = seat.get();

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
</script>

<div class="stack">
  <header>
    <h1>Tidslinje</h1>
    <p>Hva kom først? Plasser kortet riktig før de andre, og ta ledelsen.</p>
    <svg class="sketch" viewBox="0 0 360 118" aria-hidden="true">
      <path pathLength="1" d="M4 101c60-2 118 2 176 0s118-1 174-.5M345 94c4 2 7 4 10 6.500-3 2-6 4-9 7" />
      <path pathLength="1" d="M31 37c18-1 36 .5 55-.5M85 35c1 15-.5 30 .5 46M87 80c-19 1-37-.5-56 .5M32 82c-1-15 .5-31-.5-46M58 81c.500 8-.5 17 0 26" />
      <path pathLength="1" d="M119 38c18-1 36 .5 55-.5M173 36c1 15-.5 30 .5 46M175 81c-19 1-37-.5-56 .5M120 83c-1-15 .5-31-.5-46M146 82c.500 8-.5 17 0 25" />
      <path pathLength="1" d="M275 37c18-1 36 .5 55-.5M329 35c1 15-.5 30 .5 46M331 80c-19 1-37-.5-56 .5M276 82c-1-15 .5-31-.5-46M302 81c.500 8-.5 17 0 26" />
      <path pathLength="1" class="light" d="M39 50c12-1 24 .5 37-.5M39 59c9-1 17 .5 26-.5M127 51c12-1 24 .5 37-.5M127 60c7-1 14 .5 20-.5M283 50c12-1 24 .5 37-.5M283 59c9-1 21 .5 30-.5" />
      <path pathLength="1" class="held" d="M194 14c18-4 36-6 55-10M248 2c4 15 6 29 10 44M259 45c-19 4-36 6-55 10M205 57c-4-15-7-29-11-45M220 24c2-8 14-7 13 0-1 5-6 5-5 11M229 42l.3.6" />
      <path pathLength="1" class="light" d="M226 66c.500 8-.5 14 0 21M221 82c2 2 3 4 5 6.500 1-3 3-5 5-7" />
    </svg>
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
    <p>Velg et spill, start økten og del koden med de andre.</p>
    <a class="btn plain" href="#/ny">Start Tidslinje</a>
    <p class="muted">Plasser hendelser og musikk i riktig rekkefølge.</p>
    <a class="btn plain" href="#/ny/tusen">Start 0–1000</a>
    <p class="muted">Gjett tallet. Den som bommer minst, vinner.</p>
  </section>
  <Trees />
</div>

<style>
  header { display: grid; gap: .75rem; }
  h1 { font-size: clamp(3.25rem, 17vw, 4.25rem); line-height: 1; }
  h1::after { content: ''; display: block; width: 15rem; max-width: 80%; height: .875rem; background: var(--sienna); mask: url(/pencil/underline.svg) 0 0 / 100% 100% no-repeat; }
  header p { max-width: 24rem; font-size: 1.125rem; }
  .sketch { width: 100%; max-width: 24rem; margin-top: .5rem; fill: none; stroke: var(--ink); stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  .sketch path { stroke-dasharray: 1; animation: draw .9s var(--ease) backwards; }
  .sketch .held { stroke: var(--cobalt); animation-delay: .7s; }
  .sketch .light { stroke: var(--lead); stroke-width: 1.2; animation-delay: .4s; }
  .code { font: 400 2rem/1 var(--hand) !important; letter-spacing: .35em; text-transform: uppercase; }
  .host { display: grid; gap: .75rem; }
  @keyframes draw { from { stroke-dashoffset: 1; opacity: 0; } }
</style>

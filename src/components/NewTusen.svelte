<script lang="ts">
  import { createRoom, loadQuestionCount, message, seat } from '../lib/api';

  let count = $state<number | null>(null);
  let rounds = $state<number | null>(10);
  let error = $state('');
  let busy = $state(false);

  async function run(work: () => Promise<void>) {
    error = '';
    busy = true;
    try { await work(); } catch (e) { error = message(e); }
    busy = false;
  }
  const load = () => run(async () => { count = await loadQuestionCount(); });
  void load();

  const start = () => run(async () => {
    if (rounds === null || !seat.mayReplace()) return;
    seat.set(await createRoom({ mode: 'tusen', rounds }));
    location.hash = '#/spill';
  });
</script>

<div class="stack">
  <a href="#/">Til forsiden</a>
  <h1>Ny 0–1000</h1>
  <p>Alle svar er tall fra 0 til 1000. Bommer du med 30, får du 30 poeng. Lavest poengsum vinner.</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <form class="paper" onsubmit={(e) => { e.preventDefault(); void start(); }}>
    <label>Antall runder <input type="number" inputmode="numeric" min="1" max={count ?? 1} required bind:value={rounds} /></label>
    {#if count !== null}
      <p><b>{count} spørsmål</b> å trekke fra.</p>
      <button class="btn" disabled={busy}>Start økt</button>
    {:else if busy}
      <p role="status">Henter spørsmålene …</p>
    {:else}
      <button type="button" class="btn" onclick={load}>Prøv igjen</button>
    {/if}
  </form>
</div>

<script lang="ts">
  import { checkCard, FIRST_YEAR, MAX_EXTRA, type Card, type Category } from '../../shared/cards';
  import { createRoom, extraCards, loadYears, message, seat } from '../lib/api';

  const thisYear = new Date().getFullYear();
  let years = $state.raw<number[] | null>(null);
  let extra = $state.raw<Card[]>(extraCards.get());
  let from = $state<number | null>(FIRST_YEAR);
  let to = $state<number | null>(thisYear);
  let goal = $state<number | null>(10);
  let error = $state('');
  let cardError = $state('');
  let busy = $state(false);

  const inPeriod = (year: number) => from !== null && to !== null && year >= from && year <= to;
  const count = $derived([...(years ?? []), ...extra.map((c) => c.year)].filter(inPeriod).length);
  const sorted = $derived(extra.map((card, index) => ({ card, index })).sort((a, b) => a.card.year - b.card.year));

  const CATEGORIES: [Category, string][] = [['hendelse', 'Hendelse'], ['musikk', 'Musikk'], ['annet', 'Annet']];
  const blank = { index: -1, year: '', title: '', category: 'hendelse' as Category, link: '' };
  let form = $state({ ...blank });
  let yearInput = $state<HTMLInputElement>();

  async function run(work: () => Promise<void>) {
    error = '';
    busy = true;
    try { await work(); } catch (e) { error = message(e); }
    busy = false;
  }
  const load = () => run(async () => { years = await loadYears(); });
  void load();

  const start = () => run(async () => {
    if (from === null || to === null || goal === null || !seat.mayReplace()) return;
    seat.set(await createRoom({ from, to, goal, extra }));
    location.hash = '#/spill';
  });

  function store(cards: Card[]) {
    extra = cards;
    extraCards.set(cards);
  }

  function saveCard() {
    const card = checkCard(form);
    cardError = typeof card === 'string' ? card : form.index < 0 && extra.length >= MAX_EXTRA ? `Du kan legge til høyst ${MAX_EXTRA} kort.` : '';
    if (cardError || typeof card === 'string') return;
    store(form.index < 0 ? [...extra, card] : extra.map((c, i) => (i === form.index ? card : c)));
    form = { ...blank, category: card.category };
    yearInput?.focus();
  }

  function deleteCard() {
    if (!confirm(`Slette «${form.title}»?`)) return;
    store(extra.filter((_, i) => i !== form.index));
    form = { ...blank };
  }

  function edit(card: Card, index: number) {
    cardError = '';
    form = { index, year: String(card.year), title: card.title, category: card.category, link: card.link ?? '' };
    yearInput?.focus();
  }
</script>

<div class="stack">
  <a href="#/">Til forsiden</a>
  <h1>Ny økt</h1>
  {#if error}<p class="error" role="alert">{error}</p>{/if}

  <form class="paper" onsubmit={(e) => { e.preventDefault(); void start(); }}>
    <div class="row">
      <label>Fra år <input type="number" inputmode="numeric" min="1" max="9999" required bind:value={from} /></label>
      <label>Til år <input type="number" inputmode="numeric" min={from ?? 1} max="9999" required bind:value={to} /></label>
    </div>
    <label>Kort for å vinne <input type="number" inputmode="numeric" min="2" max="100" required bind:value={goal} /></label>
    {#if years}
      <p aria-live="polite"><b>{count} kort</b> i perioden. Hver spiller trenger minst to.</p>
      <button class="btn" disabled={busy || count < 2}>Start økt</button>
    {:else if busy}
      <p role="status">Henter kortene …</p>
    {:else}
      <button type="button" class="btn" onclick={load}>Prøv igjen</button>
    {/if}
  </form>

  <details open={extra.length > 0}>
    <summary>Legg til egne kort (valgfritt)</summary>
    <div class="stack">
      <p>Kortene lagres på denne enheten og blir med i øktene du starter herfra.</p>
      <form class="paper" onsubmit={(e) => { e.preventDefault(); saveCard(); }}>
        <h2>{form.index < 0 ? 'Nytt kort' : 'Endre kortet'}</h2>
        {#if cardError}<p class="error" role="alert">{cardError}</p>{/if}
        <div class="row">
          <label class="short">År <input bind:this={yearInput} bind:value={form.year} inputmode="numeric" maxlength="4" required autocomplete="off" /></label>
          <label class="long">Tittel <input bind:value={form.title} maxlength="200" required autocomplete="off" /></label>
        </div>
        <fieldset>
          <legend class="label">Kategori</legend>
          {#each CATEGORIES as [value, label]}
            <label class="choice"><input type="radio" name="category" {value} bind:group={form.category} /> {label}</label>
          {/each}
        </fieldset>
        <label>Lenke, bare synlig for deg (valgfri) <input type="url" bind:value={form.link} maxlength="500" placeholder="https://" autocomplete="off" /></label>
        <div class="row">
          <button class="btn">{form.index < 0 ? 'Legg til' : 'Lagre kortet'}</button>
          {#if form.index >= 0}
            <button type="button" class="btn plain" onclick={() => (form = { ...blank })}>Avbryt</button>
            <button type="button" class="btn plain" onclick={deleteCard}>Slett</button>
          {/if}
        </div>
      </form>
      <ul>
        {#each sorted as { card, index } (index)}
          <li>
            <button onclick={() => edit(card, index)} aria-label="Endre {card.title}, {card.year}">
              <b>{card.year}</b>
              <span>{card.title}{#if !inPeriod(card.year)}<small>Utenfor perioden, blir ikke med</small>{/if}</span>
              <small>{card.category}{card.link ? ', lenke' : ''}</small>
            </button>
          </li>
        {/each}
      </ul>
    </div>
  </details>
</div>

<style>
  summary { min-height: 3rem; display: list-item; align-content: center; font-weight: 600; cursor: pointer; }
  .short { flex: 0 0 5.5rem; }
  .long { flex: 1 1 11rem; }
  fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0 1.25rem; }
  .choice { display: flex; align-items: center; gap: .5rem; min-height: 2.75rem; font-weight: 400; }
  .choice input { width: 1.25rem; height: 1.25rem; accent-color: var(--musikk); }
  ul { list-style: none; margin: 0; padding: 0; }
  li + li { border-top: 1px solid #3a7663; }
  li button { width: 100%; min-height: 3.25rem; padding: .5rem 0; display: grid; grid-template-columns: 3.25rem minmax(0, 1fr) auto; gap: .625rem; align-items: center; text-align: left; border: 0; background: none; }
  li b { font: 700 1.5rem/1 var(--display); color: var(--tape); }
  li span { overflow-wrap: anywhere; }
  li small { color: var(--soft); }
  li span small { display: block; }
</style>

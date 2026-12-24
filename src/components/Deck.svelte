<script lang="ts">
  import { GROUPS, inPeriod, lastYear, parseDeck, toYaml, type Card, type Category, type Deck } from '../../shared/deck';
  import { createRoom, draftText, loadDeck, message, myDeck, saveDeck, seat } from '../lib/api';

  let { id }: { id: string } = $props();

  let saved = $state.raw<{ yaml: string; version: number } | null>(null);
  let text = $state('');
  let error = $state('');
  let notice = $state('');
  let busy = $state(false);
  let goal = $state(10);

  const deck = $derived(parseDeck(saved?.yaml ?? '').deck);
  const draft = $derived(parseDeck(text));
  const dirty = $derived(saved !== null && text !== saved.yaml);
  const sorted = $derived(deck.cards.map((card, index) => ({ card, index })).sort((a, b) => a.card.year - b.card.year));
  const playable = $derived(deck.cards.filter((c) => inPeriod(deck, c)).length);

  const CATEGORIES: [Category, string][] = [['hendelse', 'Hendelse'], ['musikk', 'Musikk'], ['annet', 'Annet']];
  const EXAMPLE = 'fra: 1950\n\nhendelser:\n  - 1969: Månelandingen\n\nmusikk:\n  - 1985: Take On Me – a-ha\n    lenke: https://…';
  const blank = { index: -1, year: '', title: '', category: 'hendelse' as Category, link: '' };
  let form = $state({ ...blank });
  let yearInput = $state<HTMLInputElement>();

  async function run(work: () => Promise<void>) {
    error = notice = '';
    busy = true;
    try { await work(); } catch (e) { error = message(e); }
    busy = false;
  }

  void run(async () => {
    // svelte-ignore state_referenced_locally
    saved = await loadDeck(id);
    // svelte-ignore state_referenced_locally
    text = draftText.get(id) ?? saved.yaml;
    // svelte-ignore state_referenced_locally
    myDeck.set(id);
  });

  $effect(() => {
    if (!saved) return;
    if (dirty) draftText.set(id, text);
    else draftText.clear(id);
  });

  async function store(yaml: string) {
    const { version } = await saveDeck(id, { yaml, version: saved!.version });
    saved = { yaml, version };
    text = yaml;
    // Saving can reorder the cards, so an open card no longer has a known position.
    form = { ...blank };
  }

  /** Checks a change made with the form by the same rules as a file. */
  async function change(next: Deck) {
    const yaml = toYaml(next);
    const { errors } = parseDeck(yaml);
    if (errors.length) throw new Error(errors[0].message);
    await store(yaml);
  }

  const saveText = () => run(async () => {
    const now = deck.cards.length;
    if (now && !confirm(`Erstatte kortstokken? Den har ${now} kort nå og får ${draft.deck.cards.length}.`)) return;
    await store(text);
    notice = 'Kortstokken er lagret.';
  });

  const saveCard = () => run(async () => {
    const year = Number(form.year);
    if (!/^\d{1,4}$/.test(form.year.trim()) || year < 1) throw new Error('Skriv et årstall, for eksempel 1969.');
    if (!form.title.trim()) throw new Error('Skriv en tittel.');
    const card: Card = { title: form.title.trim(), year, category: form.category };
    if (form.link.trim()) card.link = form.link.trim();
    const cards = [...deck.cards];
    if (form.index < 0) cards.push(card);
    else cards[form.index] = card;
    await change({ ...deck, cards });
    form = { ...blank, category: card.category };
    yearInput?.focus();
  });

  const deleteCard = () => run(async () => {
    if (!confirm(`Slette «${form.title}»?`)) return;
    await change({ ...deck, cards: deck.cards.filter((_, i) => i !== form.index) });
  });

  function edit(card: Card, index: number) {
    form = { index, year: String(card.year), title: card.title, category: card.category, link: card.link ?? '' };
    yearInput?.focus();
  }

  const savePeriod = (e: SubmitEvent) => run(async () => {
    const data = new FormData(e.target as HTMLFormElement);
    const to = String(data.get('to')).trim();
    await change({ ...deck, from: Number(data.get('from')), to: to ? Number(to) : null });
    notice = 'Perioden er lagret.';
  });

  async function openFile(e: Event & { currentTarget: HTMLInputElement }) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (file) text = await file.text();
    input.value = '';
  }

  function download() {
    const url = URL.createObjectURL(new Blob([saved!.yaml], { type: 'application/yaml' }));
    Object.assign(document.createElement('a'), { href: url, download: 'kortstokk.yaml' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const copyLink = () => run(async () => {
    try {
      await navigator.clipboard.writeText(location.href);
    } catch {
      throw new Error('Klarte ikke å kopiere. Kopier adressen fra adressefeltet.');
    }
    notice = 'Lenken er kopiert.';
  });

  const startRoom = () => run(async () => {
    if (!seat.mayReplace()) return;
    seat.set(await createRoom(id, goal));
    location.hash = '#/spill';
  });

  const count = (d: Deck) => Object.entries(GROUPS).map(([group, c]) => `${d.cards.filter((x) => x.category === c).length} ${group}`).join(', ');
</script>

<div class="stack">
  <a href="#/">Til forsiden</a>
  <h1>Kortstokk</h1>

  <div class="messages" aria-live="polite">
    {#if error}<p class="error">{error}</p>{/if}
    {#if notice}<p class="notice">{notice}</p>{/if}
  </div>

  {#if saved}
    <form class="paper" onsubmit={(e) => { e.preventDefault(); void startRoom(); }}>
      <h2>Start en økt</h2>
      <p>{playable} kort er med i perioden {deck.from}–{lastYear(deck)}. Hver spiller trenger minst to.</p>
      <div class="row">
        <label>Kort for å vinne <input type="number" inputmode="numeric" min="2" max="100" required bind:value={goal} /></label>
        <button class="btn" disabled={busy || dirty || playable < 2}>Start økt</button>
      </div>
    </form>

    <section class="paper">
      <h2>Legg inn med YAML</h2>
      <p class="muted">Skriv eller lim inn her, eller åpne en fil. Teksten erstatter hele kortstokken når du lagrer.</p>
      <label class="file">Åpne fil <input type="file" onchange={openFile} /></label>
      <label>Kortstokken som tekst
        <textarea bind:value={text} placeholder={EXAMPLE} spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
      </label>
      {#if dirty}<p class="muted">Teksten er ikke lagret i kortstokken ennå.</p>{/if}
      {#if draft.errors.length}
        <ul class="error">
          {#each draft.errors.slice(0, 8) as e}<li>Linje {e.line}: {e.message}</li>{/each}
          {#if draft.errors.length > 8}<li>Og {draft.errors.length - 8} feil til.</li>{/if}
        </ul>
      {:else}
        <p>{count(draft.deck)}</p>
      {/if}
      <div class="row">
        <button class="btn" onclick={saveText} disabled={busy || !dirty || draft.errors.length > 0}>Lagre teksten</button>
        {#if dirty}
          <button class="btn plain" onclick={() => (text = saved!.yaml)}>Forkast endringer</button>
        {:else}
          <button class="btn plain" onclick={download} disabled={!saved.yaml}>Last ned YAML</button>
        {/if}
      </div>
    </section>

    {#if dirty}
      <p>Lagre eller forkast teksten over før du endrer enkeltkort.</p>
    {:else}
      <form class="paper" onsubmit={(e) => { e.preventDefault(); void saveCard(); }}>
        <h2>{form.index < 0 ? 'Legg til ett kort' : 'Endre kortet'}</h2>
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
          <button class="btn" disabled={busy}>{form.index < 0 ? 'Legg til' : 'Lagre kortet'}</button>
          {#if form.index >= 0}
            <button type="button" class="btn plain" onclick={() => (form = { ...blank })}>Avbryt</button>
            <button type="button" class="btn plain" onclick={deleteCard} disabled={busy}>Slett</button>
          {/if}
        </div>
      </form>

      <section class="stack list">
        <h2>{deck.cards.length ? `${deck.cards.length} kort` : 'Ingen kort ennå'}</h2>
        <ul>
          {#each sorted as { card, index } (index)}
            <li>
              <button onclick={() => edit(card, index)} aria-label="Endre {card.title}, {card.year}">
                <b>{card.year}</b>
                <span>{card.title}{#if !inPeriod(deck, card)}<small>Utenfor perioden, blir ikke med</small>{/if}</span>
                <small>{card.category}{card.link ? ', lenke' : ''}</small>
              </button>
            </li>
          {/each}
        </ul>
      </section>

      {#key saved.version}
        <form class="paper" onsubmit={(e) => { e.preventDefault(); void savePeriod(e); }}>
          <h2>Periode</h2>
          <div class="row">
            <label>Fra år <input name="from" type="number" inputmode="numeric" min="1" max="9999" required value={deck.from} /></label>
            <label>Til år <input name="to" type="number" inputmode="numeric" min="1" max="9999" value={deck.to ?? ''} placeholder="I dag" /></label>
          </div>
          <button class="btn" disabled={busy}>Lagre perioden</button>
        </form>
      {/key}
    {/if}

    <section class="stack">
      <h2>Bruk kortstokken på en annen enhet</h2>
      <p>Åpne den hemmelige lenken der. Alle som har den, kan se og endre kortene, så ikke del den med spillerne.</p>
      <button class="btn plain" onclick={copyLink}>Kopier hemmelig lenke</button>
    </section>
  {:else if !error}
    <p role="status">Henter kortstokken …</p>
  {/if}
</div>

<style>
  .messages { position: sticky; top: .5rem; z-index: 2; }
  .messages:not(:has(p)) { margin-bottom: -1rem; }
  .notice { padding: .625rem .875rem; border-radius: 6px; background: #d9f5e2; color: #0d4a24; font-weight: 600; }
  ul.error { margin: 0; padding-left: 1.875rem; }
  .short { flex: 0 0 5.5rem; }
  .long { flex: 1 1 11rem; }
  fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0 1.25rem; }
  .choice { display: flex; align-items: center; gap: .5rem; min-height: 2.75rem; font-weight: 400; }
  .choice input { width: 1.25rem; height: 1.25rem; accent-color: var(--musikk); }
  .list ul { list-style: none; margin: 0; padding: 0; }
  .list li + li { border-top: 1px solid #3a7663; }
  .list button { width: 100%; min-height: 3.25rem; padding: .5rem 0; display: grid; grid-template-columns: 3.25rem minmax(0, 1fr) auto; gap: .625rem; align-items: center; text-align: left; border: 0; background: none; }
  .list b { font: 700 1.5rem/1 var(--display); color: var(--tape); }
  .list span { overflow-wrap: anywhere; }
  .list small { color: var(--soft); }
  .list span small { display: block; }
</style>

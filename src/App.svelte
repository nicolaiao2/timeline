<script lang="ts">
  import Deck from './components/Deck.svelte';
  import Home from './components/Home.svelte';
  import Room from './components/Room.svelte';
  import { seat } from './lib/api';

  let hash = $state(location.hash);
  const [page, id] = $derived(hash.replace(/^#\/?/, '').split('/'));
  const mySeat = $derived(page === 'spill' ? seat.get() : null);

  // Joining navigates to this address, which only works when the page is not already there.
  $effect(() => {
    if (page === 'spill' && !mySeat) {
      history.replaceState(null, '', '#/');
      hash = '#/';
    }
  });
</script>

<svelte:window onhashchange={() => { hash = location.hash; scrollTo(0, 0); }} />

<main>
  {#if page === 'kort' && id}
    {#key id}<Deck {id} />{/key}
  {:else if mySeat}
    {#key mySeat.key}<Room seat={mySeat} />{/key}
  {:else}
    <Home />
  {/if}
</main>

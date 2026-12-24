<script lang="ts">
  import Christmas from './components/Christmas.svelte';
  import NewRoom from './components/NewRoom.svelte';
  import Home from './components/Home.svelte';
  import NewTusen from './components/NewTusen.svelte';
  import Room from './components/Room.svelte';
  import { seat } from './lib/api';

  let hash = $state(location.hash);
  const page = $derived(hash.replace(/^#\/?/, ''));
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

<Christmas />
<main>
  {#if page === 'ny'}
    <NewRoom />
  {:else if page === 'ny/tusen'}
    <NewTusen />
  {:else if mySeat}
    {#key mySeat.key}<Room seat={mySeat} />{/key}
  {:else}
    <Home />
  {/if}
</main>

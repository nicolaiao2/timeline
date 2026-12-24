<script lang="ts">
  // One swag of the string is 240 wide. Ten of them cover any screen.
  const SWAG = 240;
  const COLORS = ['red', 'gold', 'green', 'blue'];
  const swags = Array.from({ length: 10 }, (_, i) => i * SWAG);
  const string = (dip: number) => swags.map((x) => `M${x} 5C${x + 62} ${dip} ${x + 176} ${dip + 1} ${x + SWAG} 5`).join('');
  const bulbs = swags.flatMap((x, s) => [0.14, 0.38, 0.62, 0.86].map((t, i) => ({
    x: x + 3 * (1 - t) ** 2 * t * 62 + 3 * (1 - t) * t * t * 176 + t ** 3 * SWAG,
    y: 5 + 3 * (1 - t) * t * 24,
    tilt: [14, -7, 6, -13][i],
    color: COLORS[(i + s) % 4],
    delay: ((i * 7 + s * 3) % 10) / -2.5,
  })));
  const flakes = Array.from({ length: 12 }, (_, i) => ({
    left: (i * 37 + 4) % 100, size: 12 + ((i * 5) % 4) * 4, time: 20 + ((i * 7) % 5) * 4, delay: -i * 5.3,
  }));
</script>

<div class="snow" aria-hidden="true">
  {#each flakes as f}
    <svg viewBox="0 0 24 24" style:left="{f.left}%" style:width="{f.size}px" style:animation-duration="{f.time}s" style:animation-delay="{f.delay}s">
      <path d="M12 2.500C12.300 8 11.800 15 12.100 21.500M3.800 7.200C9 10.200 15 13.600 20.300 16.900M20.200 7C15 10.300 9 13.500 3.700 17M9.700 4.200 12 6.500l2.400-2.200M9.800 19.900l2.300-2.300 2.200 2.200" />
    </svg>
  {/each}
</div>

<svg class="lights" aria-hidden="true">
  <path class="string" d={string(29)} />
  <path class="string faint" d={string(31)} />
  {#each bulbs as b}
    <g transform="translate({b.x} {b.y}) rotate({b.tilt})">
      <g class={['bulb', b.color]} style:animation-delay="{b.delay}s">
        <circle class="glow" cy="16" r="14" />
        <path class="glass" d="M-3.500 6C-9 11-7.500 21 .3 25 8 20.500 8.800 11 3.600 6Z" />
        <path class="hatch" d="M-5 15 2 8M-4.500 19.500 5.500 10M-1.500 22.500 6.500 14.500" />
      </g>
      <path class="cap" d="M-3.600 6.200C-3.800 4 -3.500 2 -3.300 .2 -1 -.4 1.500-.3 3.400.1 3.700 2 3.500 4 3.700 6.100 1.500 6.600-1.500 6.500-3.600 6.200ZM-3.300 3 3.400 2.800" />
    </g>
  {/each}
</svg>

<style>
  .lights { position: absolute; z-index: -1; top: env(safe-area-inset-top); left: 0; width: 100%; height: 58px; overflow: hidden; fill: none; stroke: #3a3733; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
  .faint { stroke-width: .8; opacity: .45; }
  .red { --tone: #c8392b; }
  .gold { --tone: #e0a526; }
  .green { --tone: #3a8455; }
  .blue { --tone: #3f6db3; }
  .bulb { animation: twinkle 4s ease-in-out infinite; }
  .glass { fill: var(--tone); fill-opacity: .75; }
  .glow { fill: var(--tone); stroke: none; opacity: .2; }
  .hatch { stroke-width: .9; opacity: .4; }
  .cap { fill: #8b857b; stroke-width: 1.1; }
  .snow { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
  .snow svg { position: absolute; top: -2rem; fill: none; stroke: #6f92bd; stroke-width: 1.5; stroke-linecap: round; opacity: .45; animation: fall linear infinite; }
  @keyframes twinkle { 50% { opacity: .5; } }
  @keyframes fall { 50% { transform: translate(1.5rem, 55vh) rotate(120deg); } to { transform: translate(-.5rem, calc(100vh + 4rem)) rotate(260deg); } }
  @media (max-height: 700px) { .lights { top: calc(env(safe-area-inset-top) - 6px); } }
  @media (prefers-reduced-motion: reduce) { .snow { display: none; } }
</style>

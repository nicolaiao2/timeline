<script lang="ts">
  const TREES = [{ x: 52, size: 0.78 }, { x: 180, size: 1.12, star: true }, { x: 312, size: 0.88 }];
  const BALLS = [[-7, -62, 'red'], [8, -52, 'gold'], [-13, -36, 'blue'], [4, -33, 'red'], [18, -24, 'gold'], [-20, -22, 'red'], [-3, -20, 'blue']] as const;
  const OUTLINE = 'M0-90C-4-80-10-72-16-66L-9-67C-13-57-19-50-25-45L-15-46C-20-34-27-24-34-17-20-13 18-13 34-17 27-25 20-35 16-46L25-45C18-51 13-58 10-67L16-66C10-73 4-81 0-90Z';
</script>

<svg class="trees" viewBox="0 0 360 122" aria-hidden="true">
  <defs>
    <pattern id="gran" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path class="needle" d="M1 0V5M3.600 0V5" /></pattern>
  </defs>
  {#each TREES as { x, size, star }}
    <g transform="translate({x} 112) scale({size})">
      <path class="trunk" d="M-5-15C-4.500-10-5.300-5-5 0H5C4.700-5 5.200-10 5-15Z" />
      <path class="tree" d={OUTLINE} />
      <path fill="url(#gran)" d={OUTLINE} />
      <path class="tinsel" d="M-11-65C-3-58 5-58 12-65M-18-45C-6-36 8-36 19-46M-27-24C-10-15 12-16 27-25" />
      {#each BALLS as [bx, by, color]}<circle class={color} cx={bx} cy={by} r="3.200" />{/each}
      {#if star}<path class="gold" d="M0-101 2.600-94.500 9.500-94 4.200-89.700 6-83 0-86.700-6-83-4.200-89.700-9.500-94-2.600-94.500Z" />{/if}
    </g>
  {/each}
  <path class="red" d="M93 92C103 91.500 113 92.300 123 92 123.500 99 122.600 106 123 112.500 113 112 103 113 93.300 112.500 92.700 106 93.400 99 93 92Z" />
  <path class="bow" d="M108 92C108.400 99 107.700 106 108 112M108 91.500C101 80 95 88 107.500 91.500 121 88 115 80 108 91.500" />
  <path class="blue" d="M236 97C246 96.600 258 97.300 268 97 268.400 102 267.700 108 268 112.500 258 112 246 113 236.300 112.500 235.700 107 236.300 102 236 97Z" />
  <path class="bow" d="M252 97C252.300 102 251.700 107 252 112M252 96.500C246 86 240 93 251.500 96.500 264 93 258 86 252 96.500" />
  <path d="M3 113.500C60 110.500 118 115 178 113S300 111 357 114M20 117.500C80 116 130 118.500 190 117" />
</svg>

<style>
  .trees { display: block; width: 100%; max-width: 28rem; margin: 0 auto; fill: none; stroke: var(--ink); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  .needle { stroke: #2f6b45; stroke-width: .9; opacity: .75; }
  .tree { fill: #5d9870; fill-opacity: .45; }
  .trunk { fill: #a9825b; }
  .tinsel { stroke: #c98f1a; stroke-width: 1.6; }
  circle { stroke-width: 1; }
  .red { fill: #c8392b; }
  .gold { fill: #e8b33a; }
  .blue { fill: #4a78bd; }
  .bow { stroke: #e8b33a; stroke-width: 2.4; }
</style>

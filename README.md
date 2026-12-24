# Tidslinje

Et familiespill for mobilen. Spillederen viser hendelser og musikk, og spillerne plasserer dem på hver sin tidslinje.

## Slik spiller dere

1. Spillederen lager en kortstokk, velger hvor mange kort som skal til for å vinne, og trykker **Start økt**.
2. De andre åpner siden og blir med med koden på fire bokstaver og et navn. Et lag deler én mobil.
3. Alle får ett startkort. Den som har tur, velger hvor det nye kortet passer, og låser svaret.
4. Spillederen avslører årstallet. Riktig kort blir stående, feil kort går ut.
5. Når noen har nok kort, spilles runden ferdig. Alle som har nådd målet da, vinner.

Regn med minst antall spillere ganger antall kort for seier, og gjerne halvparten til.

## Kortstokken

Kortene skrives i YAML, se [`eksempel.yaml`](eksempel.yaml). Åpne filen eller lim inn teksten på kortstokksiden. Den erstatter hele kortstokken når du lagrer. Enkeltkort kan også endres i skjemaet på siden, men da forsvinner kommentarene i teksten.

Kortstokken åpnes med en hemmelig lenke. Alle som har den, kan endre kortene, og den kan ikke gjenopprettes hvis den mistes. Ta vare på den, eller last ned YAML-filen.

## Development

Svelte and TypeScript on Cloudflare Workers, with one Durable Object per session and one per deck.

```bash
npm install
npm run dev      # http://localhost:8787
npm test         # rules and YAML format
npm run check    # types
npm run e2e      # plays a whole game; needs Google Chrome
```

- `shared/`: rules, YAML format and message types, used by both sides
- `worker/`: API, sessions and deck storage
- `src/`: the interface

## Hosting

Connect the repository to a Worker named `tidslinje` in the Cloudflare dashboard. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. Alternatively, run `npx wrangler login` and `npm run deploy`.

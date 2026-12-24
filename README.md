# Tidslinje

Et familiespill for mobilen. Spillederen viser hendelser og musikk, og spillerne plasserer dem på hver sin tidslinje.

## Slik spiller dere

1. Spillederen trykker **Start en ny økt**, velger periode og hvor mange kort som skal til for å vinne, og starter.
2. De andre åpner siden og blir med med koden på fire bokstaver og et navn. Et lag deler én mobil.
3. Alle får ett startkort. Den som har tur, drar det nye kortet dit det passer på tidslinjen, og låser svaret.
4. Spillederen avslører årstallet. Riktig kort blir stående, feil kort går ut.
5. Når noen har nok kort, spilles runden ferdig. Alle som har nådd målet da, vinner.

Regn med minst antall spillere ganger antall kort for seier, og gjerne halvparten til.

## Kortene

Alle kortene ligger i [`kort.yaml`](kort.yaml). Legg til en linje med årstall og tittel under riktig kategori, og push til `main`. Perioden som velges når økten starter, avgjør hvilke kort som blir med.

`npm test` sjekker filen og viser linjenummer ved feil. Den samme sjekken kjører før publisering, så en ødelagt fil stopper der.

Spillederen kan i tillegg legge til egne kort på siden. De lagres bare på den enheten, og nettleseren kan slette dem, så varige kort hører hjemme i filen.

Filen inneholder fasiten. Hold repoet privat hvis spillerne ikke skal kunne finne den.

## Development

Svelte and TypeScript on Cloudflare Workers, with one Durable Object per session.

```bash
npm install
npm run dev      # http://localhost:8787
npm test         # rules and kort.yaml
npm run check    # types
npm run e2e      # plays a whole game; needs Google Chrome
```

- `shared/`: rules, card format and message types, used by both sides
- `worker/`: API and sessions, with `kort.yaml` built in
- `src/`: the interface

## Hosting

Connect the repository to a Worker named `tidslinje` in the Cloudflare dashboard. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. Alternatively, run `npx wrangler login` and `npm run deploy`.

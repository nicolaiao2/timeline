# Tidslinje

To familiespill for mobilen. I **Tidslinje** kappes spillerne om å plassere hendelser og musikk på en felles tidslinje. I **0–1000** gjetter de et tall, og den som bommer minst, vinner.

## Slik spiller dere Tidslinje

1. Spillederen trykker **Start Tidslinje**, velger periode og antall runder, og starter.
2. De andre åpner siden og blir med med koden på fire bokstaver og et navn. Et lag deler én mobil.
3. Spillederen ser neste kort før de andre, gjør klar musikken og trykker **Vis kortet**. Da starter klokken.
4. Alle plasserer kortet på den samme tidslinjen og låser svaret. Ingen ser hvor de andre legger det.
5. Når sistemann har låst, kommer fasiten av seg selv, og så scoreboardet.
6. Flest poeng etter siste runde vinner.

Riktig svar gir 1000 poeng, som synker til 500 over 30 sekunder. Feil svar gir 0.

Hvis en mobil faller ut, kan spillederen trykke **Avslutt runden** eller fjerne spilleren. Perioden må ha minst ett kort mer enn antall runder.

## Slik spiller dere 0–1000

1. Spillederen trykker **Start 0–1000**, velger antall runder og deler koden.
2. Alle får det samme spørsmålet, og svaret er alltid et tall fra 0 til 1000. Skriv tallet eller dra i skyveknappen, og lås svaret.
3. Avstanden til fasiten blir poengene. Er svaret 206 og du gjetter 230, får du 24 poeng. Tiden teller ikke.
4. Lavest poengsum etter siste runde vinner. Den som ikke svarer, får 1000 poeng.

Spørsmålene ligger i [`sporsmal.yaml`](sporsmal.yaml), med ett svar og ett spørsmål per linje.

## Kortene

Alle kortene ligger i [`kort.yaml`](kort.yaml). Legg til en linje med årstall og tittel under riktig kategori, og push til `main`. Perioden som velges når økten starter, avgjør hvilke kort som blir med.

`npm test` sjekker filen og viser linjenummer ved feil. Den samme sjekken kjører før publisering, så en ødelagt fil stopper der.

Spillederen kan i tillegg legge til egne kort på siden. De lagres bare på den enheten, og nettleseren kan slette dem, så varige kort hører hjemme i filen.

`kort.yaml` og `sporsmal.yaml` inneholder fasiten. Hold repoet privat hvis spillerne ikke skal kunne finne den.

## Development

Svelte and TypeScript on Cloudflare Workers, with one Durable Object per session.

```bash
npm install
npm run dev      # http://localhost:8787
npm test         # rules, kort.yaml and sporsmal.yaml
npm run check    # types
npm run e2e      # plays both games; needs Google Chrome
```

- `shared/`: rules, card format and message types, used by both sides
- `worker/`: API and sessions, with `kort.yaml` and `sporsmal.yaml` built in
- `src/`: the interface

## Hosting

Connect the repository to a Worker named `tidslinje` in the Cloudflare dashboard. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. Alternatively, run `npx wrangler login` and `npm run deploy`.

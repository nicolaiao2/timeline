# Tidslinje: design

Dato: 24. desember 2026. Status: godkjent.

## Hensikt

En nettside for en familielek der alle samtidig plasserer hendelser, musikk og annet på én felles tidslinje. Den som svarer riktig og raskt, får flest poeng. Spillederen spiller ikke selv, men starter økten, deler koden og spiller av musikk. De andre blir med fra sin egen mobil.

## Mål

- Ryddig og rask innlegging av kort.
- Tidsperiode som kan endres. Standard er 1950 til inneværende år.
- Bli med ved å skrive kode og navn, uten konto eller installasjon.
- Kjapt og intuitivt å plassere et kort med én tommel.
- Så lite som mulig å gjøre for spillederen: ett trykk per runde.
- Spenning mellom rundene, med et scoreboard der folk synlig går forbi hverandre.

## Utenfor denne versjonen

- Ferdig innhold, automatisk henting av årstall og innebygd musikkavspilling.
- Egen storskjermvisning og innlogging.
- Tidsfrist. Runden venter på sistemann.

Det skal ikke være mulig å finne årstallet i nettleseren før det er avslørt.

## Kort

Et kort har tittel, år, kategori (hendelse, musikk eller annet) og eventuelt en http(s)-lenke som bare spillederen ser.

Kortene ligger i `kort.yaml` i repoet og bygges inn i Worker-en:

```yaml
hendelser:
  - 1969: Månelandingen

musikk:
  - 1985: Take On Me – a-ha
    lenke: https://example.com/sang
```

- Nye kort legges til i filen og publiseres med en push til `main`.
- Filen sjekkes ved bygging. Feil vises med linjenummer og stopper publiseringen.
- Innholdet sendes aldri til nettleseren før et kort er trukket. Oppsettssiden får bare årstallene, så den kan vise hvor mange kort perioden har.
- Spillederen velger fra- og til-år når økten settes opp. Bare kort i perioden blir med.
- Spillederen kan legge til egne kort på siden. Det er valgfritt. De lagres på enheten og sendes med når økten starter.

## Spillets gang

1. Spillederen velger periode og antall runder (standard 10) og starter en økt. Perioden må ha minst ett kort mer enn antall runder.
2. Spillere eller lag blir med med kode og unikt navn. Det er plass til 20. Ingen nye kan bli med etter start.
3. Spillet starter med ett åpent kort på den felles tidslinjen.
4. Spillederen ser neste kort og lenken før de andre, gjør klar musikken og trykker **Vis kortet**. Da starter klokken.
5. Alle får det samme kortet samtidig, velger plass og låser svaret. De andre ser hvem som har låst, men aldri hvor.
6. Når sistemann har låst, rettes runden automatisk. Kortet legges alltid på rett plass, så tidslinjen vokser hver runde. Kort fra samme år er riktige på begge sider av hverandre.
7. Fasiten vises i seks sekunder. Deretter kommer scoreboardet på alle skjermer, også spillederens.
8. Etter siste runde vises vinneren. Lik poengsum gir delt seier.

Riktig svar gir 1000 poeng, som synker jevnt til 500 over 30 sekunder. Deretter gir det 500. Feil eller manglende svar gir 0. Serveren måler tiden.

Spillederen kan avslutte en runde uten dem som mangler, eller fjerne en spiller. Uten det ville en død mobil stoppet spillet.

## Spillmodus 0–1000

En egen modus med egne spørsmål fra `sporsmal.yaml`. Økt, kode, spilleder, runder og scoreboard er som i Tidslinje.

- Alle får samme spørsmål. Svaret er et helt tall fra 0 til 1000, og spilleren skriver det eller bruker skyveknappen.
- Avstanden til fasiten gir poeng. Tiden teller ikke, og manglende svar gir 1000.
- Etter hver runde vises fasiten og alles svar, nærmest først. Fasiten og andres svar sendes ikke før det.
- Lavest poengsum vinner. Lik poengsum gir delt seier.

## Skjermer

Alt utformes for mobil i stående format, med store trykkflater og norsk tekst. Oppsettet skal også fungere på PC.

- **Forside:** bli med med kode, eller start en ny økt.
- **Ny økt:** periode, antall runder, antall kort i perioden og egne kort.
- **Venterom:** kode og deltakere.
- **Runde:** kortet øverst, den felles tidslinjen sidelengs under. Spilleren trykker på tidslinjen eller årsskalaen, eller drar kortet, og så **Lås svar**. Et stearinlys som brenner ned, viser poengene som er igjen.
- **Fasit:** årstallet, kortet på rett plass og hva hver spiller fikk.
- **Scoreboard:** starter i forrige rekkefølge, teller opp poengene og lar radene bytte plass. Teksten sier hvem som gikk forbi hvem.
- **Resultat:** vinner, scoreboard og tidslinjen.

Julepynten tegnes med samme blyantstrek: lyslenke, gran, julekuler og snø, med rødt, grønt og gull i tillegg til dagens farger. Den skal aldri ligge i veien for trykk eller lesing, og bevegelse slås av for dem som har bedt om det.

## Teknisk

Svelte, Vite og TypeScript på Cloudflare Workers, som i `stfu`. Worker-en heter `tidslinje`.

- Én Durable Object per økt eier tilstanden og reglene. Klientene kobler til med WebSocket, sender handlinger og får tilbake tilstanden tilpasset sin rolle.
- Serveren kontrollerer rolle, runde og alle inndata.
- Året på et uavslørt kort sendes aldri til noen. Neste kort og lenker sendes bare til spillederen, og andres plassering sendes ikke.
- Hver deltaker får en hemmelig nøkkel som lagres i nettleseren. Mobilen kobler seg til igjen med den etter skjermlås, omlasting eller nettbrudd.
- Økten lagres underveis og slettes etter 24 timer uten aktivitet.

## Vurderte løsninger

- **Bygge om reglene til felles runder (valgt):** én spillform, og serveren tar tiden og skjuler svarene.
- **Ny modus ved siden av turspillet:** beholder det gamle, men gir to regelsett å vedlikeholde.
- **Neste runde starter av seg selv:** ingen trykk, men klokken kan gå før musikken er klar.
- **Durable Object per økt (valgt):** umiddelbar oppdatering, én autoritativ tilstand og enkel gjenoppkobling.
- **Database med jevnlige spørringer:** enklere å forstå, men tregere og vanskeligere ved samtidige trykk.
- **Direkte mellom mobilene:** lite server, men økten dør når spillederens skjerm lukkes.

## Kontroll

- Automatiske tester av YAML-lesingen: `kort.yaml` selv, manglende felt, ugyldig år, ukjent kategori og feil linje.
- Automatiske tester av reglene: plassering, poeng, like år, automatisk retting, siste runde, for få kort og fjernet spiller.
- Test av at tilstanden til spillerne ikke inneholder uavslørte år, neste kort, lenker eller andres svar.
- Gjennomspilling i nettleser med én spilleder og to spillere i mobilstørrelse, inkludert gjenoppkobling.

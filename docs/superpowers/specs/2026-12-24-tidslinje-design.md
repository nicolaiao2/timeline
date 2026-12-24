# Tidslinje: design

Dato: 24. desember 2026. Status: godkjent.

## Hensikt

En nettside for en familielek der spillerne plasserer hendelser, musikk og annet på en tidslinje. Spillederen lager innholdet selv, starter en økt og deler en kode. De andre blir med fra sin egen mobil.

## Mål

- Ryddig og rask innlegging av kort.
- Tidsperiode som kan endres. Standard er 1950 til inneværende år.
- Bli med ved å skrive kode og navn, uten konto eller installasjon.
- Alle skjermer viser det samme til enhver tid.

## Utenfor denne versjonen

- Ferdig innhold, automatisk henting av årstall og innebygd musikkavspilling.
- Å utfordre andres plassering eller stjele kort.
- Storskjermvisning og innlogging.

Det skal ikke være mulig å finne årstallet i nettleseren før det er avslørt.

## Kortstokk

Et kort har:

| Felt | Krav |
|---|---|
| Tittel | Påkrevd |
| År | Påkrevd, helt tall |
| Kategori | Hendelse, musikk eller annet |
| Lenke | Valgfri, bare synlig for spillederen, må være http(s) |

Kortstokken lagres på serveren og åpnes med en hemmelig lenke. Den kan dermed fylles ut på PC og brukes på mobil. Nettleseren husker lenken. Alle som har lenken, kan endre kortstokken.

Hovedmåten å legge inn kort på er en YAML-fil:

```yaml
fra: 1950
til: 2026

hendelser:
  - 1969: Månelandingen
  - 1989: Berlinmuren faller

musikk:
  - 1985: Take On Me – a-ha
    lenke: https://example.com/sang

annet:
  - 1981: Den første IBM PC-en
```

- `fra`, `til`, `lenke` og alle kategoriene er valgfrie. Uten `fra` og `til` gjelder 1950 til inneværende år.
- Teksten kan lastes opp som fil eller limes inn på kortstokksiden.
- Siden viser antall kort per kategori før lagring. Feil vises med linjenummer og forklaring, og da lagres ingenting.
- En ny fil erstatter hele kortstokken etter bekreftelse. Filen er dermed fasiten, og samme fil kan endres og lastes opp på nytt.
- Kortstokken kan lastes ned som YAML. Kommentarer beholdes til et enkeltkort eller perioden endres i skjemaet.
- Et enkelt skjema kan legge til, endre og slette ett kort, for raske endringer på mobil.

Fra- og til-år lagres sammen med kortstokken. Kort utenfor perioden beholdes, men merkes og blir ikke med i spillet.

## Spillets gang

1. Spillederen åpner kortstokken, velger antall kort for seier (standard 10) og starter en økt. Skjermen viser en kode på fire bokstaver.
2. Spillere eller lag blir med med kode og navn. Navn må være unike i økten. Et lag deler én mobil. Det er plass til 20 spillere eller lag.
3. Spillederen starter spillet. Ingen nye kan bli med etter det. Kortene stokkes, og alle får ett startkort med synlig årstall.
4. Den som har tur, får et kort uten årstall, velger plass i sin egen tidslinje og låser svaret. Alle ser kortet, tidslinjen og den låste plasseringen.
5. Spillederen trykker **Avslør**. Riktig kort blir stående, feil kort går ut av spillet. Kort fra samme år er riktige på begge sider av hverandre.
6. Spillederen trykker **Neste**, og turen går videre.

Når noen når målet, spilles runden ferdig slik at alle får like mange turer. Alle som har nådd målet da, vinner sammen.

En ny runde starter bare hvis det er nok kort til alle. Ellers slutter spillet, og flest kort vinner. Likt antall gir delt seier. Spillet kan ikke starte uten minst ett startkort og ett spillkort per spiller.

Spillederen spiller ikke selv, men kan hoppe over en tur eller fjerne en spiller som har gått.

## Skjermer

Alt utformes for mobil i stående format, med store trykkflater og norsk tekst. Kortstokken skal også fungere på PC.

- **Forside:** bli med med kode, eller lag/åpne kortstokk.
- **Kortstokk:** kortliste sortert på år, YAML inn og ut, skjema for enkeltkort, periode og start økt.
- **Venterom:** kode og deltakere.
- **Spill:** kortet øverst, tidslinjen loddrett under. Den som har tur, trykker på et mellomrom og så **Lås svar**. Andre ser det samme uten knapper. Spillederen ser i tillegg lenken og sine egne knapper.
- **Resultat:** vinner og alle tidslinjene.

## Teknisk

Svelte, Vite og TypeScript på Cloudflare Workers, som i `stfu`. Worker-en heter `tidslinje`.

- Én Durable Object per økt eier tilstanden og reglene. Klientene kobler til med WebSocket, sender handlinger og får tilbake tilstanden tilpasset sin rolle.
- Én Durable Object per kortstokk lagrer kortene.
- Serveren kontrollerer rolle, tur og alle inndata.
- Året på et uavslørt kort sendes aldri til spillerne, og lenken sendes aldri til dem.
- Hver deltaker får en hemmelig nøkkel som lagres i nettleseren. Mobilen kobler seg til igjen med den etter skjermlås, omlasting eller nettbrudd.
- Økten lagres underveis og slettes etter 24 timer uten aktivitet.

## Vurderte løsninger

- **Durable Object per økt (valgt):** umiddelbar oppdatering, én autoritativ tilstand og enkel gjenoppkobling.
- **Database med jevnlige spørringer:** enklere å forstå, men tregere og vanskeligere ved samtidige trykk.
- **Direkte mellom mobilene:** lite server, men økten dør når spillederens skjerm lukkes.

## Kontroll

- Automatiske tester av YAML-lesingen: gyldig fil, manglende felt, ugyldig år, ukjent kategori og feil linje.
- Automatiske tester av reglene: plassering, like år, siste runde, tom kortstokk og fjernet spiller.
- Test av at tilstanden til spillerne ikke inneholder uavslørte år eller lenker.
- Gjennomspilling i nettleser med én spilleder og to spillere i mobilstørrelse, inkludert gjenoppkobling.

# Manuella testfall

Välj ett område nedan. För konton, roller, testdata och återställning, följ
[förberedelserna](./forberedelser.md). Sök efter ett fall-ID i
[registret över alla fall](../governance/manuella-testfall.md).

## Områden

- [Navigering](./navigering.md)
  Öppna navigationen, flytta fokus och skilj öppna poster åt i webbläsarens
  flikar.
- [Tillgänglighet](./tillganglighet.md)
  Prova fokus, hjälpkontroller, tabellrullning och minskad rörelse.
- [Autentisering och behörighet](./behorighet.md)
  Prova inloggning, utloggning och vad varje roll eller tilldelning får läsa och
  ändra.
- [Kravbibliotek](./kravbibliotek.md)
  Sök, filtrera och sortera krav. Prova detaljvyer, kravpaket, import och
  export.
- [Skapa krav och livscykel](./livscykel.md)
  Skapa krav och följ en version från utkast till granskning, publicering och
  arkivering.
- [Samarbete i kravdetalj](./samarbete.md)
  Lägg till krav i ett underlag, följ förbättringsförslag och jämför samtidiga
  ändringar.
- [Kravunderlag](./kravunderlag.md)
  Hantera krav, urval, avtal, RFI, rapporter och arbetsytans paneler.
- [Avsteg](./avsteg.md)
  Begär, granska, besluta och följ upp avsteg för bibliotekskrav och lokala
  krav.
- [Admincenter](./admincenter.md)
  Prova administrativa inställningar, referensdata, loggar, åtkomstöversyn och
  gallring.
- [Dataskydd och personuppgifter](./dataskydd.md)
  Förhandsgranska, exportera och radera personuppgifter och följ upp åtgärden i
  loggen.
- [Utvecklar- och robusthetsytor](./robusthet.md)
  Prova Developer Mode, tjänstens åtkomstkontroll, fellägen och diagnostik.

## Så läser du testunderlaget

Börja med fallets syfte, konto och förutsättningar. Följ sedan stegen och
jämför med det förväntade resultatet. Vid **Kräver mänsklig observation**
står vad du behöver göra eller observera själv och vilken utrustning du
behöver. En **känd lucka** anger vad som återstår att prova.

Under **Automatiskt motsvarande test** och **Ytterligare underlag** finns
testfilen, scenarionamnet och det resultat som scenariot kontrollerar för
just detta fall. Namnen före scenariot anger testprojekt och grupp, till
exempel språk eller tema. Läs resultatet vid varje hänvisning när samma
scenario används av flera fall.

- Ett **användarflöde** följer handlingar i gränssnittet. En
  **API-kontroll** provar tjänstens svar. En **teknisk kontroll** kan
  exempelvis jämföra rapportdata eller mäta en knapp i webbläsaren.
- **Utveckling** och **Produktionslik miljö** använder olika byggen av
  applikationen. **MCP-säkerhet** provar tjänstens åtkomst i en separat
  svit. Enhetstester och SQL Server-tester ger ytterligare delunderlag.

Listningen visar vilka tester som finns. För att se om de har körts och
lyckats, läs testrapporten för den aktuella versionen. Anteckna din egen
observation separat.

## Ersatta ID

Inga fall har ersatts.

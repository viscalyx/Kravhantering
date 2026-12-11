# Manuella testfall

Välj ett område nedan. För konton, roller, testdata och återställning, följ
[förberedelserna](./forberedelser.md). Om du har ett fall-ID kan du söka
efter det i mappen `docs/manual-tests/`.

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
  export. Följ AI-genereringen från väntetext till kravkandidater och analys.
- [Skapa krav och livscykel](./livscykel.md)
  Skapa och redigera krav, läs felreferenser och följ en version från utkast
  till granskning, publicering och arkivering.
- [Samarbete i kravdetalj](./samarbete.md)
  Lägg till krav i ett underlag, följ förbättringsförslag, läs felreferenser
  och jämför samtidiga ändringar.
- [Kravunderlag](./kravunderlag.md)
  Hantera krav, urval, avtal, RFI, rapporter och arbetsytans paneler.
  Läs felbesked när ett unikt krav ska lyftas och kontrollera sparat tillstånd
  efter ett fel vid redigering.
- [Avsteg](./avsteg.md)
  Begär, granska, besluta och följ upp avsteg för bibliotekskrav och lokala
  krav. Läs felreferenser och försök igen med den bevarade inmatningen.
- [Admincenter](./admincenter.md)
  Prova administrativa inställningar, referensdata, plattformsloggar,
  val mellan Inställningar och Test under Loggning, laddning av Test med
  minskad rörelse, väntetillstånd vid logglagring, journalbläddring och tom
  journal, telemetritest vid mottagarbyte, åtgärdslogg, åtkomstöversyn och
  gallring.
- [Dataskydd och personuppgifter](./dataskydd.md)
  Förhandsgranska, exportera och radera personuppgifter, följ upp åtgärden i
  loggen och läs information om kakan för inloggningsdiagnostik.
- [Utvecklar- och robusthetsytor](./robusthet.md)
  Prova tjänstens åtkomstkontroll, fellägen, diagnostik och leverans av
  kapacitetsdata till Grafana. Följ öppningsförsök och jourlarm för
  kravbiblioteket.

## Så läser du testunderlaget

Börja med fallets syfte, konto och förutsättningar. Följ sedan stegen och
jämför med det förväntade resultatet. Det motsvarande integrationstestet
utför samma handlingar automatiskt. Vid **Kräver mänsklig observation**
står vad du behöver göra eller observera själv och vilken utrustning du
behöver. En **känd lucka** anger vad som återstår att prova.

Varje integrationstest har ett eget fall-ID. Sök efter ID:t i testrapporten
för att hitta scenariot. Samma scenario kan innehålla steg för flera språk,
teman eller skärmstorlekar. Tester som kontrollerar olika resultat har egna
ID:n.

Under **Automatiskt motsvarande test** ser du vilket scenario som hör till
fallet. Under **Ytterligare underlag** kan du också hitta ett test från ett
annat fall. Vid varje länk står vilket resultat just det testet kontrollerar.

- Ett **användarflöde** följer handlingar i gränssnittet. En
  **API-kontroll** provar tjänstens svar. En **teknisk kontroll** kan
  exempelvis jämföra rapportdata eller mäta en knapp i webbläsaren.
- **Utveckling** och **Produktionslik miljö** använder olika byggen av
  applikationen. **MCP-säkerhet** provar tjänstens åtkomst i en separat
  svit.

Listningen visar vilka tester som finns. För att se om de har körts och
lyckats, läs testrapporten för den aktuella versionen. Anteckna din egen
observation separat.

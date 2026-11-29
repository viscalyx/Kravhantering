# Kör tester lokalt

Kör kommandona från projektets rot. Om projektet är nytt på din dator, följ
[anvisningarna för att komma igång](../../CONTRIBUTING.md#quick-start).
Börja med det test som täcker din ändring. Du kan köra en enskild testfil
medan du arbetar och sedan köra en större grupp inför en pull request.

## Välj test efter ändringen

| Vad vill du kontrollera? | Kommando |
| --- | --- |
| En funktion eller en React-komponent | `npm test` |
| Ett användarflöde i utvecklingsservern | `npm run test:integration` |
| Ett flöde i den produktionslika appen | `npm run test:integration:prodlike` |
| Tangentbord på en testsida i Chromium | `npm run test:technical-browser` |
| En regel eller transaktion i SQL Server | `npm run test:sql-integration` |
| Kopplingar mellan fall och tester | `npm run test:manual-mapping` |

Med projektets npm-beroenden installerade kan du köra
`npm run test:manual-mapping`. Kommandot listar scenarierna i utvecklings-,
produktionslik och MCP-miljö. Det kontrollerar att varje scenario har ett
unikt fall-ID över alla tre miljöerna och att hänvisningarna till test och
kompletterande underlag stämmer. För att pröva beteendet kör du själva testet.

## Kör ett enhetstest

Lägg filens sökväg efter `--` för att köra just den filen med Vitest.
Följande exempel testar hur komponenterna hanterar minskad rörelse.
Du kan köra det utan att starta appen.

```sh
npm test -- tests/unit/reduced-motion.test.ts
```

Använd `npm run test:watch -- tests/unit/reduced-motion.test.ts` om du vill
att Vitest kör om filen när du ändrar koden.

## Kör ett användarflöde med Playwright

Både utvecklingssviten och den produktionslika sviten använder Chromium,
SQL Server med projektets testdata och Keycloak för att logga in med
testkontona.

### Förbered tjänsterna

**I projektets utvecklingscontainer** startar SQL Server och Keycloak
automatiskt. Både utvecklingscontainern och Codespaces installerar Chromium.

**Om du kör direkt på datorn**, konfigurera först anslutningarna enligt
[databasguiden](sql-server-developer-workflow.md) och
[inloggningsguiden](auth-developer-workflow.md#local-development-without-devcontainers).
Starta sedan de lokala tjänsterna.

```sh
npm run db:up
npm run idp:up
```

`npm run idp:up` väntar tills Keycloak publicerar adresserna för inloggning
via OpenID Connect (OIDC) och de publika nycklarna för att verifiera token.
Om du förbereder en ny, disponibel utvecklingsdatabas på datorn, kör
`npm run db:setup` för att lägga in testdata. Kommandot raderar och
återskapar den konfigurerade databasen.

I båda miljöerna måste Keycloak ha projektets aktuella konfiguration för
testkonton och roller, `kravhantering-dev`. Om konton eller roller har
ändrats, följ [anvisningarna för att läsa in dem igen](auth-developer-workflow.md#seeded-users).
Om Chromium saknas eller om du har uppdaterat Playwright, kör
`npx playwright install chromium`.

### Välj miljö och scenario

Välj miljö efter vilken svit som innehåller testet. Utvecklingssviten använder
utvecklingsservern på port 3000. Den produktionslika sviten kör ett urval av
tester mot den byggda appen på port 3001. Du kan lista testerna i båda
sviterna utan att starta en webbläsare eller återställa databasen.

```sh
npm run test:integration -- --list
npm run test:integration:prodlike -- --list
```

Ange en fil för att köra alla tester i den. Lägg till `--grep` och fallets
ID följt av kolon för att välja ett enda scenario. Så här kör du NAV-09
i utvecklingsmiljön och AUTH-20 i den produktionslika miljön.

```sh
npm run test:integration -- navigation/global-navigation.spec.ts \
  --grep 'NAV-09:'
npm run test:integration:prodlike -- authentication/security.spec.ts \
  --grep 'AUTH-20:'
```

När du anger en testfil eller andra Playwright-argument kör Playwright urvalet
direkt. Utan sådana argument kör testverktyget fördefinierade grupper för att
begränsa minnesanvändningen. Det startar om servern mellan grupperna och
samlar resultaten i en rapport. För att köra en enda grupp, lista grupperna
för din miljö och använd namnet i första kolumnen efter `--chunk`.

```sh
node tests/integration-chunks.mjs list --suite dev
npm run test:integration -- --chunk dev-navigation
node tests/integration-chunks.mjs list --suite prodlike
npm run test:integration:prodlike -- --chunk prodlike-runtime-contract
```

När du är klar, kör `npm run idp:down` om du själv startade Keycloak med
`npm run idp:up`. Kör `npm run db:down` om du också vill stoppa den SQL Server
som du startade på datorn.

## Undersök ett fel

Öppna rapporten för miljön där testet misslyckades. Välj testets namn för att
se vilket steg som misslyckades och vilket resultat testet förväntade sig.

```sh
npm run test:integration:report:dev
npm run test:integration:report:prodlike
```

Vid en lokal körning av ett enskilt test gör Playwright normalt inga omförsök.
I utvecklingsmiljön sparas spåret som standard först vid ett omförsök.
Om du behöver se vad webbläsaren gjorde vid första felet, lägg till
`--trace=retain-on-failure --retries=0` i kommandot för det enskilda scenariot.
Om testet misslyckas kan du öppna spåret i rapporten och gå igenom stegen.
Spara den första rapporten och dess bilagor om du vill jämföra två körningar.

## Kör databastester

SQL-testerna körs separat från `npm test`. De provar bland annat samtidiga
ändringar, databasregler, transaktioner, återställning vid fel och sidindelning.
Starta SQL Server med `npm run db:up` om du kör direkt på datorn.

Sviten läser `.env.sqlserver`. Variabler i skalet har företräde. Normalt lägger
den till `_sql_integration_tests` efter databasnamnet. Om du anger
`SQLSERVER_INTEGRATION_TESTS_DB_NAME` väljer du själv namnet.
`SQLSERVER_INTEGRATION_TESTS_URL` anger hela anslutningen och har företräde.
Välj en databas som du kan radera. Sviten raderar och återskapar den och
kör migreringarna före testerna.

Kör `npm run test:sql-integration` för hela SQL-sviten. För att köra en enda
fil, ange sökvägen efter `--`. Här körs testerna för RFI-bedömningar.

```sh
npm run test:sql-integration -- \
  tests/sql-integration/rfi-assessments.sqlserver.test.ts
```

## Kontrollera ändringen inför en pull request

Kör `npm run check` för projektets gemensamma kontroller. De omfattar bland
annat typkontroll, stavning, länkar, testmappning och enhetstester. Kommandot
behöver även `dotenv-linter` och Lychee. De installeras separat från
npm-paketen och finns i projektets utvecklingscontainer.

Om du lägger till, flyttar, byter namn på eller tar bort en fil med
integrationstester, kör `npm run test:integration:chunks:generate`. Då
uppdateras listan över vilka filer som ingår i varje grupp. Kontrollera listan
med `npm run test:integration:chunks:check` och ta med den i ändringen.

Kör om berörda scenarier i de miljöer som ändringen påverkar, även när du
ändrar själva teststegen eller deras förväntade resultat. Om ett fel beror på
testernas ordning, kör om hela den berörda gruppen. Om en kontroll i CI
misslyckas visar [guiden till CI-jobben](ci-integration-ownership.md)
vilken svit som kördes.

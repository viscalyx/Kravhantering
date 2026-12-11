<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för utvecklar- och robusthetsytor

Prova tjänstens åtkomstkontroll, fellägen och diagnostik.

Anteckna commit, webbläsare och resultat för varje provad variant.

## Konfigurerade användare

Ada är administratör. MCP-proven använder den lokala tjänstens identitet.
Se [testkonton och roller](./forberedelser.md#konfigurerade-användare).

## Allmän förberedelse

1. Följ [den gemensamma förberedelsen](./forberedelser.md#allmän-förberedelse).
2. Använd Ada för administrativa åtgärder. MCP-proven kräver den lokala
   tjänstidentiteten. Prova ändringar av tjänstens konfiguration i en egen
   testmiljö och återställ den efteråt.
3. Efter provet, följ [anvisningarna för återställning](./forberedelser.md#efter-provet).

De tidigare fallen DEVTOOLS-01 till DEVTOOLS-05 utgick när utvecklaröverlägget
togs bort i [ärende 1827](https://github.com/viscalyx/Kravhantering/issues/1827).
Deras ID är reserverade.

## Testfall

<a id="mcp-01"></a>

### MCP-01: MCP HTTP kräver godkänd tjänsttoken

**Syfte:** Följ tjänstens svar vid avstängt, ofullständigt och aktivt läge.

**Användare:** Den lokala MCP-tjänstens testidentitet.

**Förutsättningar:** Använd den separata lokala MCP-testmiljön och dess
tjänstidentitet. Kontrollera vilken konfiguration som gäller innan du börjar.

**Känd lucka:** Det automatiska scenariot provar en aktiv tjänst med saknad
token och med en ogiltig tokensträng. Testaren kontrollerar avstängd och
felkonfigurerad tjänst samt de enskilda tokenvillkoren i steg 3.

**Kräver mänsklig observation:** Kontrollera svaren från den lokala
testtjänsten i avstängt, ofullständigt och aktivt läge. Jämför även readiness
när konfigurationen ändras.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Kontrollera svaren från den lokala testtjänsten i avstängt, ofullständigt och aktivt läge. Jämför även readiness när konfigurationen ändras."
  },
  "gap": "Det automatiska scenariot provar en aktiv tjänst med saknad token och med en ogiltig tokensträng. Testaren kontrollerar avstängd och felkonfigurerad tjänst samt de enskilda tokenvillkoren i steg 3.",
  "reference": "Använd den separata lokala MCP-testmiljön och dess tjänstidentitet. Kontrollera vilken konfiguration som gäller innan du börjar. Prova avstängd tjänst, ofullständig konfiguration och aktiv tjänst var för sig. Kontrollera åtkomst med och utan en giltig tjänsttoken.",
  "outcomes": [
    "En inaktiverad MCP-yta ger tom HTTP 404 för alla tre metoder utan OIDC- eller databasberoende, medan övrig readiness förblir frisk. Ogiltig aktiverad MCP-konfiguration underkänner readiness och ger ett stabilt, maskerat konfigurationsfel. Saknad eller ogiltig bearer-token ger HTTP 401 med `WWW-Authenticate: Bearer` utan att verifieringsdetaljer exponeras. Med giltig kortlivad tjänsttoken exponeras exakt den dokumenterade verktygsuppsättningen och seedade MCP-anrop fungerar utan oväntade verktyg."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "mcp",
      "spec": "tests/integration/mcp/seeded-scan.spec.ts",
      "title": "chromium > MCP seeded HTTP security gate > MCP-01: rejects missing and invalid bearer tokens over HTTP",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Tjänsten avvisar anrop med saknad eller ogiltig token."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "mcp",
      "spec": "tests/integration/mcp/seeded-scan.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "En godkänd tjänstidentitet kan använda de tillåtna verktygen med förberedda testdata.",
      "caseId": "MCP-03"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- MCP-säkerhet · API-kontroll. Tjänsten avvisar anrop med saknad eller ogiltig
  token.
  [seeded-scan.spec.ts](../../tests/integration/mcp/seeded-scan.spec.ts)
  ”chromium > MCP seeded HTTP security gate > MCP-01: rejects missing and
  invalid bearer tokens over HTTP”.
- MCP-säkerhet · API-kontroll. En godkänd tjänstidentitet kan använda de
  tillåtna verktygen med förberedda testdata.
  [seeded-scan.spec.ts](../../tests/integration/mcp/seeded-scan.spec.ts)
  ”chromium > MCP seeded HTTP security gate > MCP-03: runs the authenticated
  seeded MCP corpus”.

**Steg:**

1. Starta applikationen utan `MCP_CLIENT_ID` och anropa `/api/mcp` med `GET`,
   `POST` och `DELETE`, både med och utan bearer-token.
2. Aktivera MCP med `MCP_CLIENT_ID` men utelämna
   `AUTH_MCP_REQUIRED_SCOPES`. Kontrollera readiness och anropa `/api/mcp`.
3. Anropa en korrekt konfigurerad MCP-yta utan bearer-token och med ogiltiga
   tjänsttoken som var för sig har fel `typ`, `client_id`, scope eller ålder.
4. För provet med giltig tjänstidentitet, följ [MCP-03](#mcp-03). Där
   kontrollerar du verktygslistan och att tjänsten kan hantera ett testkrav.

**Förväntat resultat:**

- En inaktiverad MCP-yta ger tom HTTP 404 för alla tre
  metoder utan OIDC- eller databasberoende, medan övrig readiness förblir frisk.
  Ogiltig aktiverad MCP-konfiguration underkänner readiness och ger ett stabilt,
  maskerat konfigurationsfel. Saknad eller ogiltig bearer-token ger HTTP 401 med
  `WWW-Authenticate: Bearer` utan att verifieringsdetaljer exponeras. Med giltig
  kortlivad tjänsttoken exponeras exakt den dokumenterade verktygsuppsättningen
  och seedade MCP-anrop fungerar utan oväntade verktyg.

<a id="mcp-02"></a>

### MCP-02: principalen kan inspektera sin valideringssession

**Syfte:** Kontrollera vilka uppgifter tjänstidentiteten kan läsa om sin
validering.

**Användare:** Den lokala MCP-tjänstens testidentitet.

**Förutsättningar:** Använd den separata lokala MCP-testmiljön och dess
tjänstidentitet. Kontrollera vilken konfiguration som gäller innan du börjar.

**Kräver mänsklig observation:** Jämför vilket mål och vilken kravrad den
lokala klienten visar efter inspektion av valideringen. Kontrollera vilka
uppgifter svaret lämnar ut.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Jämför vilket mål och vilken kravrad den lokala klienten visar efter inspektion av valideringen. Kontrollera vilka uppgifter svaret lämnar ut."
  },
  "reference": "Använd den separata lokala MCP-testmiljön och dess tjänstidentitet. Kontrollera vilken konfiguration som gäller innan du börjar. Använd samma tjänstidentitet när du validerar och inspekterar. Jämför mål och kravrad i båda svaren.",
  "outcomes": [
    "Valideringen returnerar en token och inspektionen visar samma mål och inskickade kravrad. Samma valideringstoken skickas i inspektionsanropet men återges inte i svaret."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "mcp",
      "spec": "tests/integration/mcp/seeded-scan.spec.ts",
      "title": "chromium > MCP seeded HTTP security gate > MCP-02: principal can inspect its validation session",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Samma tjänstidentitet får tillbaka rätt mål och kravrad. Svaret döljer valideringstoken."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- MCP-säkerhet · API-kontroll. Samma tjänstidentitet får tillbaka rätt mål och
  kravrad. Svaret döljer valideringstoken.
  [seeded-scan.spec.ts](../../tests/integration/mcp/seeded-scan.spec.ts)
  ”chromium > MCP seeded HTTP security gate > MCP-02: principal can inspect
  its validation session”.

**Steg:**

1. Anslut med samma lokala tjänstidentitet som i [MCP-01](#mcp-01).
   Använd `requirements_manage_import` för alla tre anrop.
2. Välj `list_destinations` med `kind` satt till `requirements_library`.
   Anteckna ett tillåtet `areaId` från svaret.
3. Välj `validate`. Ange `destination` med samma `kind` och `areaId`.
   I `payload`, ange `schemaVersion` som `requirement-import.v4` och
   `requirements` som en lista med ett objekt. Skriv en egen kort kravtext
   i objektets `description`. Spara svarets `validationToken` för nästa steg.
4. Välj `inspect_validation` och skicka med samma `validationToken`.
   Jämför svarets `destination` och `submittedPayload` med det du skickade.

**Förväntat resultat:**

- Valideringen returnerar en token och inspektionen visar
  samma mål och inskickade kravrad. Samma valideringstoken skickas i
  inspektionsanropet men återges inte i svaret.

<a id="res-01"></a>

### RES-01: engelsk Admin-felåterhämtning

**Syfte:** Återvänd till en fungerande sida efter ett fel i engelska
Admincenter.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd testmiljön med sidan för simulerade renderingsfel.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · användarflöde. Admincenters felvy visar återhämtning på
engelska efter ett renderingsfel.
[error-boundary-smoke.spec.ts](../../tests/integration/platform/error-boundary-smoke.spec.ts)
”chromium > localized App Router error boundaries > RES-01: shows English
admin recovery for an admin client render failure”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/platform/error-boundary-smoke.spec.ts",
    "title": "chromium > localized App Router error boundaries > RES-01: shows English admin recovery for an admin client render failure",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Admincenters felvy visar återhämtning på engelska efter ett renderingsfel."
  },
  "reference": "Använd testmiljön med sidan för simulerade renderingsfel.",
  "outcomes": [
    "Feltexten är engelsk och länken återför till säker vy."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Byt till engelska, öppna Admin-felyta och använd återhämtningslänk.

**Förväntat resultat:**

- Feltexten är engelsk och länken återför till säker vy.

<a id="res-02"></a>

### RES-02: öppna startsidan före och efter inloggning

**Syfte:** Prova startsidan med och utan en aktiv session.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Ha en inloggad och en utloggad webbläsarprofil
tillgängliga.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · användarflöde. Startsidan svarar för både inloggad och
utloggad besökare.
[smoke.spec.ts](../../tests/integration/platform/smoke.spec.ts)
”chromium > RES-02: homepage loads for signed-in and signed-out sessions”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/platform/smoke.spec.ts",
    "title": "chromium > RES-02: homepage loads for signed-in and signed-out sessions",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Startsidan svarar för både inloggad och utloggad besökare."
  },
  "reference": "Ha en inloggad och en utloggad webbläsarprofil tillgängliga.",
  "outcomes": [
    "Startsidan laddar utan klientfel i båda sessionslägena."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna startsidan både utloggad och inloggad.

**Förväntat resultat:**

- Startsidan laddar utan klientfel i båda
  sessionslägena.

<a id="res-03"></a>

### RES-03: readiness och build-metadata

**Syfte:** Kontrollera att driftövervakningen får rätt besked om tjänstens
tillstånd.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd den produktionslika testmiljön och en tillåten
adress för hälsokontrollen.

**Kräver mänsklig observation:** Kontrollera readiness och bygginformation i
den produktionslika miljön och jämför uppgifterna du ser med den körda
versionen.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Kontrollera readiness och bygginformation i den produktionslika miljön och jämför uppgifterna du ser med den körda versionen."
  },
  "reference": "Använd den produktionslika testmiljön och en tillåten adress för hälsokontrollen.",
  "outcomes": [
    "Readiness svarar OK när databasen har samma migrations-`name` som `expectedDatabaseSchemaVersion` i `/build.json`. Vid fel svarar readiness endast med generell status `not_ready`; beroenden och felorsaker visas inte i svaret. Anrop från andra adresser stoppas vid den betrodda kanten. Metadata saknar känsliga värden. Automatiserad täckning ska verifiera aktuell körningsgren och en separat mismatch-gren om lokal miljö inte säkert kan tvinga fram schemafel. Tooltipen visar appversion i global sidopanel."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/platform/smoke.spec.ts",
      "title": "chromium > RES-03: readiness, build metadata, and navigation metadata are exposed safely",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Hälsokontrollen och metadata om bygget och navigationen lämnar bara tillåtna uppgifter."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · API-kontroll. Hälsokontrollen och metadata om bygget
  och navigationen lämnar bara tillåtna uppgifter.
  [smoke.spec.ts](../../tests/integration/platform/smoke.spec.ts)
  ”chromium > RES-03: readiness, build metadata, and navigation metadata are
  exposed safely”.

**Steg:**

1. Kontrollera readiness-endpoint från en tillåten IP-adress för proben och
   synlig buildmetadata enligt lokal miljö.
1. Hovra över Kravhantering-loggan i global sidopanel efter inloggning.

**Förväntat resultat:**

- Readiness svarar OK när databasen har samma
  migrations-`name` som `expectedDatabaseSchemaVersion` i `/build.json`. Vid
  fel svarar readiness endast med generell status `not_ready`; beroenden och
  felorsaker visas inte i svaret. Anrop från andra adresser stoppas vid den
  betrodda kanten. Metadata saknar känsliga värden. Automatiserad täckning ska
  verifiera aktuell körningsgren och en separat mismatch-gren om lokal miljö inte
  säkert kan tvinga fram schemafel. Tooltipen visar appversion i global
  sidopanel.

<a id="export-01"></a>

### EXPORT-01: orsaker till nekad export på svenska och engelska

**Syfte:** Skilja personens kvot från upptagen kapacitet, otillgänglig
kvotkontroll och nätverkets anropsgräns.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd en testmiljö där du kan styra tjänstens kapacitet
och kvoter och sedan återställa dem.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Meddelandet skiljer på gränser för användare,
tjänst och nätverk. Felmeddelandena provas på svenska och engelska.
[export-actor-quota.spec.ts](../../tests/integration/privacy/export-actor-quota.spec.ts)
”chromium > EXPORT-01: explains actor, service and network admission failures
in both languages”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/export-actor-quota.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Meddelandet skiljer på gränser för användare, tjänst och nätverk. Felmeddelandena provas på svenska och engelska.",
    "caseId": "EXPORT-01"
  },
  "reference": "Använd en testmiljö där du kan styra tjänstens kapacitet och kvoter och sedan återställa dem.",
  "outcomes": [
    "Felrutan förklarar orsaken och nästa steg på valt språk. Nätverksgränsen beskrivs separat från personens kvot. Interna fel visas aldrig. En väntetid lovar inte att tjänsten återhämtar sig. CSV-exporten visar samma förklaring om upptagen tjänstekapacitet. Det manuella försöket laddar ned CSV-filen, stänger felrutan och återför fokus till exportknappen."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/library.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Vid upptagen export visas nedräkningen. Nytt försök kräver ett aktivt val.",
      "caseId": "EXPORT-03"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Vid upptagen export visas nedräkningen. Nytt
  försök kräver ett aktivt val.
  [library.spec.ts](../../tests/integration/requirements/library.spec.ts)
  ”chromium > Requirements library > EXPORT-03: CSV export busy response shows
  a stable countdown and retries only on request”.

**Steg:**

1. Öppna Dataskydd på svenska och engelska.
1. Starta en JSON-export under vart och ett av följande kontrollerade
   testvillkor: förbrukad startkvot, pågående arbete, upptagen
   tjänstekapacitet, otillgänglig kvotkontroll och överskriden nätverksgräns.
1. Stäng felrutan mellan försöken.
1. Öppna därefter kravbiblioteket på svenska och starta en CSV-export med
   upptagen tjänstekapacitet.
1. Kontrollera att `Försök igen` är inaktiverad under nedräkningen och att
   inget nytt försök startar automatiskt.
1. Låt kapaciteten bli tillgänglig och välj `Försök igen`.

**Förväntat resultat:**

- Felrutan förklarar orsaken och nästa steg på valt
  språk. Nätverksgränsen beskrivs separat från personens kvot. Interna fel
  visas aldrig. En väntetid lovar inte att tjänsten återhämtar sig.
  CSV-exporten visar samma förklaring om upptagen tjänstekapacitet.
  Det manuella försöket laddar ned CSV-filen, stänger felrutan och återför
  fokus till exportknappen.

<a id="admin-30"></a>

### ADMIN-30: Säkerhet styr loggning av CSP-överträdelser

**Syfte:** Kontrollera att loggningen går att ändra medan webbläsarens skydd
består.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd lokala testdata. Skriv upp ursprungliga
inställningar och använd tillfälliga poster när du sparar ändringar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Växeln sparar inställningen för loggning av
CSP-händelser.
[ai-settings.spec.ts](../../tests/integration/admin/ai-settings.spec.ts)
”chromium > Admin settings > ADMIN-30: Security saves the CSP logging switch
and explains enforcement”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/ai-settings.spec.ts",
    "title": "chromium > Admin settings > ADMIN-30: Security saves the CSP logging switch and explains enforcement",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Växeln sparar inställningen för loggning av CSP-händelser."
  },
  "reference": "Använd lokala testdata. Skriv upp ursprungliga inställningar och använd tillfälliga poster när du sparar ändringar.",
  "outcomes": [
    "Ett booleskt värde sparas direkt och behålls efter omladdning. Hjälpen förklarar att avstängning stoppar loggning men att webbläsare kan fortsätta skicka rapporter och CSP-skyddet förblir aktivt. Fel visas och kontrollen återgår till sparat värde. Endast Admin får läsa eller ändra inställningen; ändringen följer ordinarie åtgärdslogg och säkerhetsaudit."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna Inställningar som Admin.
1. Välj kontrollen `Logga CSP-överträdelser` i sektionen Säkerhet med
   tangentbordet.
1. Kontrollera Sparar/Sparat, ladda om sidan och öppna fälthjälpen.
1. Simulera ett nätverksfel vid nästa ändring.
1. Återställ ursprungsvärdet.

**Förväntat resultat:**

- Ett booleskt värde sparas direkt och behålls efter
  omladdning. Hjälpen förklarar att avstängning stoppar loggning men att webbläsare
  kan fortsätta skicka rapporter och CSP-skyddet förblir aktivt. Fel visas och
  kontrollen återgår till sparat värde. Endast Admin får läsa eller ändra
  inställningen; ändringen följer ordinarie åtgärdslogg och säkerhetsaudit.

<a id="admin-34"></a>

### ADMIN-34: SQL-fel visar referens utan automatisk upprepning

**Syfte:** Användaren kan lämna en säker felreferens till driftpersonalen och
kontrollera sparat tillstånd innan en åtgärd upprepas.

**Användare:** Ada Admin.

**Förutsättningar:** En isolerad testmiljö med ett kontrollerat SQL-fel vid
sparning av en programinställning. Använd inte produktionsmiljön.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Vid SQL-fel visas felreferensen och uppmaningen
att kontrollera sparat tillstånd. Ändringen skickas bara en gång.
[ai-settings.spec.ts](../../tests/integration/admin/ai-settings.spec.ts)
”chromium > Admin settings > ADMIN-34: SQL failures show safe references
without repeating mutations”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/ai-settings.spec.ts",
    "title": "chromium > Admin settings > ADMIN-34: SQL failures show safe references without repeating mutations",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Vid SQL-fel visas felreferensen och uppmaningen att kontrollera sparat tillstånd. Ändringen skickas bara en gång."
  },
  "reference": "En isolerad testmiljö med ett kontrollerat SQL-fel vid sparning av en programinställning. Använd inte produktionsmiljön.",
  "outcomes": [
    "Felrutan visar säker text, referens, `sql_failure` och UTC-tidpunkt.",
    "Texten uppmanar till kontroll av sparat tillstånd före upprepning.",
    "Intern SQL, stack och hemligheter visas inte. Ingen automatisk upprepning sker. Fältets lokala återställning är inte bevis på databasens tillstånd."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/privacy/data-export.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "SQL-felet vid verkställande visar en säker referens. Åtgärden skickas en gång.",
      "caseId": "ADMIN-54"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/create.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Katalogfelet visas med referens och inmatade värden finns kvar.",
      "caseId": "ADMIN-55"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/library.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "SQL-felet vid rapporthämtning visas med referens utan automatisk upprepning.",
      "caseId": "ADMIN-56"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. SQL-felet vid verkställande visar en säker
  referens. Åtgärden skickas en gång.
  [data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
  ”chromium > ADMIN-54: privacy SQL failures retain safe references without
  repeating execution”.
- Utveckling · användarflöde. Katalogfelet visas med referens och inmatade
  värden finns kvar.
  [create.spec.ts](../../tests/integration/requirements/create.spec.ts)
  ”chromium > ADMIN-55: required catalog SQL failures keep safe references and
  form edits”.
- Utveckling · användarflöde. SQL-felet vid rapporthämtning visas med referens
  utan automatisk upprepning.
  [library.spec.ts](../../tests/integration/requirements/library.spec.ts)
  ”chromium > Requirements library > ADMIN-56: report download SQL failures
  retain safe references without automatic retry”.

**Steg:**

1. Öppna Inställningar och anteckna aktuell gräns för CSV-export.
2. Ändra gränsen under det kontrollerade felvillkoret och lämna fältet.
3. Läs felmeddelandet och kopiera referens, kod och tidpunkt.
4. Kontrollera nätverksfliken: endast ett sparförsök ska göras.
5. Aktivera ett kontrollerat SQL-fel även vid inläsning och ladda om sidan.
   Kontrollera referens, kod och tidpunkt i Importer, Exporter och Rapporter.
   Varje felruta ska erbjuda **Försök igen**.
6. Öppna Kolumner under ett kontrollerat SQL-fel vid inläsning. Kontrollera
   referensen och välj **Försök igen** efter att läsfelet har släppts. Ändra
   en kolumns synlighet, spara under ett SQL-fel och kontrollera samma
   säkra feluppgifter samt att bara ett sparförsök skickas.
7. Öppna Dataskydd, förhandsgranska en isolerad målperson och bekräfta
   radering under ett kontrollerat SQL-fel. Kontrollera referens, kod och
   tidpunkt samt att raderingen inte skickas igen automatiskt.
8. Öppna ett nytt kravformulär med ett SQL-fel vid inläsning av en
   obligatorisk katalog. Kontrollera katalogbenämning och SQL-referens,
   att `Spara` är blockerat och att texten bevaras när katalogen läses om.
9. Begär en PDF-rapport under ett SQL-fel. Kontrollera samma säkra
   feluppgifter i nedladdningsdialogen och att inget nytt försök görs
   automatiskt. Stäng felrutan.
10. Återställ felvillkoret och läs in sparat tillstånd före nästa ändring.

**Förväntat resultat:**

- Felrutan visar säker text, referens, `sql_failure` och UTC-tidpunkt.
- Texten uppmanar till kontroll av sparat tillstånd före upprepning.
- Intern SQL, stack och hemligheter visas inte. Ingen automatisk upprepning
  sker. Fältets lokala återställning är inte bevis på databasens tillstånd.

<a id="auth-13"></a>

### AUTH-13: Webbläsarens CSP-rapporter når säkerhetsloggen

**Syfte:** Följ en blockerad händelse från webbläsaren till säkerhetsloggen.

**Användare:** `ada.admin` med en inloggad testwebbläsare och åtkomst till
miljöns säkerhetslogg.

**Förutsättningar:** Använd den produktionslika testmiljön med tillgång till
säkerhetsloggen.

**Kräver mänsklig observation:** Prova rapportleveransen i den webbläsare och
version du vill verifiera. Anteckna om skriptet blockeras och om rapporten når
säkerhetsloggen. Det automatiska provet använder Chromium.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Prova rapportleveransen i den webbläsare och version du vill verifiera. Anteckna om skriptet blockeras och om rapporten når säkerhetsloggen. Det automatiska provet använder Chromium."
  },
  "reference": "Använd den produktionslika testmiljön med tillgång till säkerhetsloggen.",
  "outcomes": [
    "Testskriptet körs aldrig. Native rapportering kräver varken session eller applikationens specialheader. Med loggning på syns `security.csp.violation_reported` med endast fasta diagnostikkategorier och servermetadata. Avstängd loggning ger tomt 204-svar utan CSP-händelse, även för köade rapporter. Återaktivering fungerar utan omstart. Rapportleverans är bästa försök; se operatörsguiden för provade webbläsare och kompatibilitetsväg."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/csp-reporting.spec.ts",
      "title": "chromium > AUTH-13: native CSP violations stay blocked and reach privacy-safe security logs",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren blockerar överträdelsen och säkerhetsloggen får en händelse utan känsliga uppgifter."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · teknisk kontroll. Webbläsaren blockerar överträdelsen
  och säkerhetsloggen får en händelse utan känsliga uppgifter.
  [csp-reporting.spec.ts](../../tests/integration/authentication/csp-reporting.spec.ts)
  ”chromium > AUTH-13: native CSP violations stay blocked and reach
  privacy-safe security logs”.

**Steg:**

1. Kör i produktionslik miljö med tillgång till applikationens säkerhetslogg.
1. Med loggning aktiverad, öppna en kravlista och API-dokumentationen.
1. Skapa ett skriptelement utan nonce i webbläsarens utvecklarkonsol och försök
   sätta ett testvärde på `window`.
1. Vänta på webbläsarens rapportleverans.
1. Ladda om sidorna före varje ändring av inställningen för att undvika att
   webbläsaren undertrycker identiska rapporter.
1. Stäng av loggningen i Inställningar, upprepa försöket i redan öppna sidor,
   och aktivera sedan loggningen igen och upprepa.
1. Återställ ursprungsvärdet.

**Förväntat resultat:**

- Testskriptet körs aldrig. Native rapportering kräver
  varken session eller applikationens specialheader. Med loggning på syns
  `security.csp.violation_reported` med endast fasta diagnostikkategorier och
  servermetadata. Avstängd loggning ger tomt 204-svar utan CSP-händelse, även för
  köade rapporter. Återaktivering fungerar utan omstart. Rapportleverans är
  beroende av webbläsarstöd. Se [operatörsguiden](../operations/csp-reporting.md).

<a id="mcp-03"></a>

### MCP-03: Hantera ett testkrav genom en behörig MCP-klient

**Syfte:** Hantera ett testkrav genom en behörig MCP-klient.

**Användare:** Testanvändare med behörighet i den separata MCP-miljön.

**Förutsättningar:** Anslut en godkänd MCP-klient till testmiljön med
testanvändarens behörighet. Använd det disponibla testunderlaget och återställ
testdata efter provet. Anslutningen och de tillåtna verktygen beskrivs i
[guiden för lokala MCP-klienter](../integrations/mcp-server-user-guide.md#run-it-locally).

**Kräver mänsklig observation:** Jämför verktygslistan och det sparade kravets
innehåll i den klient du provar. Kontrollera att kravet försvinner ur
underlaget först när du tar bort kopplingen.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Jämför verktygslistan och det sparade kravets innehåll i den klient du provar. Kontrollera att kravet försvinner ur underlaget först när du tar bort kopplingen."
  },
  "reference": "Anslut en godkänd MCP-klient till testmiljön med testanvändarens behörighet. Använd det disponibla testunderlaget och återställ testdata efter provet.",
  "outcomes": [
    "Klienten visar de tillåtna verktygen. Ett nytt testkrav går att läsa och ändra samt lägga till och ta bort från testunderlaget."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "mcp",
      "spec": "tests/integration/mcp/seeded-scan.spec.ts",
      "caseId": "MCP-03",
      "kind": "api",
      "coverage": "partial",
      "purpose": "En godkänd tjänstidentitet kan använda de tillåtna verktygen med förberedda testdata."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- MCP-säkerhet · API-kontroll. En godkänd tjänstidentitet kan använda de
  tillåtna verktygen med förberedda testdata.
  [seeded-scan.spec.ts](../../tests/integration/mcp/seeded-scan.spec.ts)
  ”chromium > MCP seeded HTTP security gate > MCP-03: runs the authenticated
  seeded MCP corpus”.

**Steg:**

1. Lista de tillgängliga verktygen. Skapa ett disponibelt krav i det
   förberedda testområdet. Läs kravet, ändra texten och öppna det igen.
1. Lägg till kravet i testunderlaget och kontrollera listan. Ta bort
   kopplingen och läs listan på nytt.

**Förväntat resultat:**

- Klienten visar de tillåtna verktygen. Ett nytt testkrav går att läsa och
  ändra samt lägga till och ta bort från testunderlaget.

<a id="export-03"></a>

### EXPORT-03: Försök med CSV-export igen när tjänsten blir ledig

**Syfte:** Försök med CSV-export igen när tjänsten blir ledig.

**Användare:** `ada.admin`.

**Förutsättningar:** Konfigurera först ett kontrollerat 429-svar för
CSV-exporten med en kort Retry-After. Låt sedan nästa anrop lyckas. Ta bort
regeln när provet är klart.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Vid upptagen export visas nedräkningen. Nytt
försök kräver ett aktivt val.
[library.spec.ts](../../tests/integration/requirements/library.spec.ts)
”chromium > Requirements library > EXPORT-03: CSV export busy response shows a
stable countdown and retries only on request”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/library.spec.ts",
    "caseId": "EXPORT-03",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Vid upptagen export visas nedräkningen. Nytt försök kräver ett aktivt val."
  },
  "reference": "Konfigurera först ett kontrollerat 429-svar för CSV-exporten med en kort Retry-After. Låt sedan nästa anrop lyckas. Ta bort regeln när provet är klart.",
  "outcomes": [
    "En nedräkning visar när ett nytt försök är möjligt. Exporten startar först på din begäran, nedladdningen fungerar och fokus återgår till Exportera."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravbiblioteket och välj **Exportera**. Läs meddelandet om
   tillfälligt upptagen kapacitet.
1. Vänta ut nedräkningen utan att trycka. Välj sedan **Försök igen** och öppna
   den nedladdade CSV-filen.

**Förväntat resultat:**

- En nedräkning visar när ett nytt försök är möjligt. Exporten startar först
  på din begäran, nedladdningen fungerar och fokus återgår till Exportera.

<a id="obs-01"></a>

### OBS-01: Följ en kravunderlagsrapport i Grafana

**Syfte:** Kontrollera överlämning till insamlaren och lokal JSON-loggning
före, under och efter ett exportavbrott.

**Användare:** Ada.

**Förutsättningar:** Använd ett kravunderlag i Upphandling med minst ett krav.

**Separat förberedelse:** Starta den isolerade miljön för Grafana enligt
[utvecklarguiden](../development/devcontainer-developer-workflow.md#local-capacity-dashboard)
och starta applikationen med `OTEL_SDK_ENABLED=true npm run dev`. Behåll
applikationens terminal öppen. Stoppa och starta endast insamlaren när
teststegen anger det.

**Kräver mänsklig observation:** Jämför Grafana med den lokala journalen när
insamlaren fungerar, under exportavbrottet och efter återhämtning.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "external-client",
    "observation": "Jämför Grafana med den lokala journalen när insamlaren fungerar, under exportavbrottet och efter återhämtning."
  },
  "reference": "Använd ett kravunderlag i Upphandling med minst ett krav samt en isolerad insamlare som kan stoppas och startas oberoende av applikationen.",
  "outcomes": [
    "Den lokala journalen visar alltid rapportens kapacitetshändelse. Exportören visar startutfall, fel, påminnelse och återhämtning per signal. Efter återhämtning går det att hitta telemetri för den nya rapporten i Grafana.",
    "Rapporten och tjänstens ordinarie besked om beredskap och åtkomst fungerar under avbrottet och vid avstängd export."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Kontrollera att terminalen visar en tidsatt överlämning för mått, spår
   och loggar. Logga in som Ada, öppna kravunderlaget och välj **Kravbilaga för
   upphandling** i rapportmenyn. Anteckna klockslaget.
2. Öppna `http://localhost:3300`, logga in med läsbehörighet i Grafana
   och välj **Kravhantering Capacity
   Observability**. Välj ett tidsintervall som omfattar rapporten och leta
   upp operationens varaktighet, loggpost och spår. Jämför med JSON-raden
   för samma händelse i terminalen.
3. Stoppa insamlaren med
   `docker compose -f docker-compose.otel.yml stop otel-collector`.
   Hämta rapporten igen medan insamlaren är avstängd. Öppna
   `http://localhost:3000/api/ready`. Öppna även kravunderlagets
   adress i ett privat webbläsarfönster för att få inloggningsbeskedet.
   Kontrollera terminalen efter första misslyckade överlämningen och igen
   efter fem minuter.
4. Starta insamlaren igen med
   `docker compose -f docker-compose.otel.yml start otel-collector`.
   Vänta på återhämtningsposten och hämta en ny rapport. Följ samma rapport
   i Grafana och terminalen med det nya klockslaget.
5. Starta om appen med `OTEL_SDK_ENABLED=false npm run dev`. Hämta en ny
   rapport, kontrollera journalen och upprepa proven för beredskap och
   inloggning från steg 3. Återställ sedan applikationens konfiguration.

**Förväntat resultat:**

- Terminalen visar lokal JSON för varje rapport. Under avbrottet visar
  journalen en första varning och sedan en påminnelse per signal och
  mottagare. Nästa lyckade överlämning har en egen tid och en
  återhämtningspost.
- Grafana visar den första och den nya rapportens telemetri före respektive
  efter avbrottet. Den avstängda exporten ger enbart en lokal rapportpost.
- Rapporten, dess åtkomstkontroll och tjänstens besked om beredskap fungerar
  under avbrottet och när exporten är avstängd.

<a id="obs-02"></a>

### OBS-02: Följ öppning av kravbiblioteket och ta emot jourlarm

**Syfte:** Jämför webbläsarens besked med serverns svar och bekräfta
att jourlarmet går fram för ett faktiskt öppningsförsök.

**Användare:** Ada samt en driftoperatör med åtkomst till Grafana,
den skyddade källan för SQL-diagnostik och utvecklingsmiljöns jourmottagare.

**Förutsättningar:** Använd den isolerade utvecklingsstacken. Förbered ett
publicerat krav som har minst två läsbara versioner. Kontrollera miljö och
release i Grafana och konfigurera utvecklingsmiljöns mottagare enligt
[driftvägledningen](../operations/library-observability.md).

**Kräver mänsklig observation:** Kontrollera att jourmottagaren faktiskt tar
emot ett larm med miljö, release, antal och första felsökningsåtgärd.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "external-client",
    "observation": "Kontrollera att jourmottagaren faktiskt tar emot ett larm med miljö, release, antal och första felsökningsåtgärd."
  },
  "reference": "Isolerad Grafana-miljö och publicerat krav med två läsbara versioner. Styr väntetid vid läsning och navigering, framkalla kontrollerade renderingsfel och prova ett kontrollerat läsfel för ett länkat krav.",
  "outcomes": [
    "Ett öppningsfel efter ett lyckat serversvar visas som renderingsfel i samma miljö och release. Saknad klientobservation är okänd.",
    "Ett fel när en vald detalj visas för första gången registreras en gång för kravdetaljen, med tid från radvalet. Listans lyckade öppning finns kvar som egen observation.",
    "Ett länkat krav med tekniskt läsfel utanför listresultatet ger ett avslutat läsfel. Ett lyckat omförsök registreras separat.",
    "En tom sökning lyckas. Förhämtning som återanvänds räknas som en serverläsning. Ett avbrutet val redovisas separat och lokalt versionsval ger ingen ny serverläsning.",
    "Versioner som öppnas på en egen sida mäts från valet. Ett byte till kravbiblioteket medan den länkade genomförandeversionen väntar registreras en gång som avbrutet.",
    "Vid upprepade verkliga öppningsfel får utvecklingsmiljöns jourmottagare en avisering med berörd release och första åtgärd."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

1. Öppna **Kravbibliotek**. Sök efter ett krav-ID som saknas och låt
   söksvaret vänta innan det släpps fram. Bekräfta att listan blir tom.
2. Fokusera en rad så att förhämtning startar. Öppna och stäng detaljen
   innan svaret kommer fram. Öppna den igen och välj en äldre version bland
   de redan hämtade versionerna.
3. Öppna biblioteket på nytt. Låt servern leverera ett lyckat listsvar
   och gör det kontrollerat oläsbart för renderingen i webbläsaren.
4. Öppna biblioteket igen, fokusera kravraden och låt förhämtningen bli klar.
   Aktivera det kontrollerade felet för detaljens första rendering. Välj raden.
   Kontrollera att felvyn visas. Använd det kontrollerade fallet i
   [releasetestet](../../tests/release-smoke/library-observability.spec.ts).
5. Prova det kontrollerade läsfelet och försök sedan igen enligt
   [REQ-111](kravbibliotek.md#req-111). I Grafana ska läsfelet och det nya
   lyckade försöket visas som var sitt avslutat försök för kravdetaljen.
6. Prova versionsnavigeringen i [releasetestet](../../tests/release-smoke/library-observability.spec.ts).
   Fördröj öppningen av en äldre version från kravets egen sida. Kontrollera
   att den äldre versionens kravtext visas när svaret kommer fram. Följ länken
   till förslagets genomförandeversion medan nästa svar hålls tillbaka. Gå till
   **Kravbibliotek** innan versionen öppnas. Jämför båda utfallen i Grafana
   och kontrollera att tiderna omfattar väntan från valet.
7. Jämför vy, utfall, svarstider och antal i Grafana över provets tidsfönster.
   Kontrollera att listöppningen i steg 4 lyckades och att kravdetaljen fick
   ett renderingsfel med uppmätt tid från radvalet. Upprepa listfelet från
   steg 3 tills jourregeln löser ut och kontrollera mottagningen.

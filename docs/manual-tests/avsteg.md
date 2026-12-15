<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för avsteg

Begär, granska, besluta och följ upp avsteg för bibliotekskrav och lokala
krav.

Anteckna commit, webbläsare och resultat för varje provad variant.

## Konfigurerade användare

Ada eller Petra kan förbereda avsteget. Signe är medförfattare och Rita
granskar och beslutar.
Se [testkonton och roller](./forberedelser.md#konfigurerade-användare).

## Allmän förberedelse

1. Följ [den gemensamma förberedelsen](./forberedelser.md#allmän-förberedelse).
2. Använd ett eget kravunderlag med ett bibliotekskrav och ett lokalt krav. Låt
   Petra vara ansvarig och Signe medförfattare. Öppna en separat session för
   Rita som har rollen Reviewer. Använd ett krav utan pågående avsteg för varje
   nytt beslut.
3. Efter provet, följ [anvisningarna för återställning](./forberedelser.md#efter-provet).

## Testfall

<a id="dev-01"></a>

### DEV-01: spara och öppna avstegsutkast

**Syfte:** Kontrollera att ett avstegsutkast behåller sin motivering när du
öppnar kravet igen.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd ett eget kravunderlag med ett bibliotekskrav och ett
lokalt krav. Kontrollera att kraven saknar pågående avsteg.

**Automatiskt motsvarande test (integration eller webbläsare):**

Både biblioteks- och lokalkrav visar sparad status och motivering efter
omladdning.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts),
DEV-01.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "caseId": "DEV-01",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Både biblioteks- och lokalkrav visar sparad status och motivering efter omladdning."
  },
  "reference": "Använd ett eget kravunderlag med ett bibliotekskrav och ett lokalt krav. Kontrollera att kraven saknar pågående avsteg.",
  "outcomes": [
    "På båda kraven har avsteget statusen Utkast och visar samma motivering som när du sparade."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna bibliotekskravet i kravunderlaget. Välj **Begär ett avsteg**.
2. Fyll i **Motivering** och välj **Registrera avsteg**.
3. Ladda om sidan. Öppna samma krav och läs avstegets status och motivering.
4. Upprepa med det lokala kravet.

**Förväntat resultat:**

- På båda kraven har avsteget statusen **Utkast** och visar samma motivering
  som när du sparade.

<a id="dev-02"></a>

### DEV-02: begär granskning och kontrollera rollerna

**Syfte:** Kontrollera vilka åtgärder författaren och granskaren får när
granskningsbegäran är sparad.

**Användare:** `ada.admin` (Admin) och `rita.reviewer` (granskare).

**Förutsättningar:** Förbered ett avstegsutkast för ett bibliotekskrav enligt
[DEV-01](#dev-01). Använd separata webbläsarprofiler för Ada och Rita.

**Automatiskt motsvarande test (integration eller webbläsare):**

Samma granskningsbegäran ger rätt åtgärder för Ada och Rita i separata
sessioner.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts),
DEV-02.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "caseId": "DEV-02",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Samma granskningsbegäran ger rätt åtgärder för Ada och Rita i separata sessioner."
  },
  "reference": "Förbered ett avstegsutkast för ett bibliotekskrav enligt [DEV-01](#dev-01). Använd separata webbläsarprofiler för Ada och Rita.",
  "outcomes": [
    "Båda ser Granskning begärd.",
    "Ada ser ← Utkast och saknar Registrera beslut. Rita ser Registrera beslut och saknar ← Utkast."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna utkastet som Ada och välj **Granskning ↗**.
2. Kontrollera statusen och vilka åtgärder Ada kan välja i avsteget.
3. Öppna samma krav och avsteg som Rita. Kontrollera hennes åtgärder.

**Förväntat resultat:**

- Båda ser **Granskning begärd**.
- Ada ser **← Utkast** och saknar **Registrera beslut**. Rita ser
  **Registrera beslut** och saknar **← Utkast**.

<a id="dev-03"></a>

### DEV-03: avbryt återföring till utkast

**Syfte:** Behåll granskningsbegäran när författaren avbryter återföringen.

**Användare:** `ada.admin` för avsteget. Byt till `rita.reviewer` när du
kontrollerar granskarens åtgärder.

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren. För
medförfattarens behörighet, följ även [DEV-07](#dev-07).

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Efter avbruten återföring har avsteget fortfarande
statusen Granskning begärd.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-03: cancels
returning a deviation review to draft”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-03: cancels returning a deviation review to draft",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Efter avbruten återföring har avsteget fortfarande statusen Granskning begärd."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren. För medförfattarens behörighet, följ även [DEV-07](#dev-07).",
  "outcomes": [
    "Avsteget ligger kvar i granskning."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett avsteg där Ada har begärt granskning.
1. Välj **← Utkast** som Ada och avbryt i bekräftelserutan.

**Förväntat resultat:**

- Avsteget ligger kvar i granskning.

<a id="dev-04"></a>

### DEV-04: godkänn ett avsteg för ett bibliotekskrav

**Syfte:** Följ beslut, villkor och giltighetstid för ett bibliotekskrav som
ingår i kravunderlaget.

**Användare:** `ada.admin` för att begära avstegsgranskning och
`rita.reviewer` (granskare) för beslutet.

**Förutsättningar:** Förbered ett tillfälligt kravunderlag med ett
bibliotekskrav utan pågående avsteg. Använd skilda webbläsarprofiler för Ada
och Rita.

**Separat förberedelse:** Låt en lokal testproxy ge status 500 på det första
anropet som registrerar avsteget och på det första anropet som registrerar
beslutet. Använd `POST /api/specification-item-deviations/{id}` för avsteget
och `POST /api/deviations/{id}/decision` för beslutet. Sätt `code` till
`sql_failure`, `correlationId` till olika felreferenser och `timestamp` till en
tid i UTC. Släpp igenom nästa försök för varje åtgärd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Båda dialogerna visar en varningsikon och en
felreferens vid ett kontrollerat SQL-fel. Granskarens godkännande sparas med
motivering vid nästa försök. Det registrerade klockslaget följer
webbläsarens tidszon.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-04: can approve a
library requirement deviation after review is requested”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Båda dialogerna visar en varningsikon och en felreferens vid ett kontrollerat SQL-fel. Granskarens godkännande sparas med motivering vid nästa försök. Det registrerade klockslaget följer webbläsarens tidszon.",
    "caseId": "DEV-04"
  },
  "reference": "Använd ett tillfälligt kravunderlag med ett bibliotekskrav. Prova ett kontrollerat SQL-fel när Ada sparar avsteget och när Rita registrerar beslutet.",
  "outcomes": [
    "Varje SQL-fel visas en gång, i den öppna dialogen, med varningsikon, referens, felkod och UTC-tid. Inmatningen finns kvar inför nästa försök.",
    "Beslutet sparas som **Godkänd**, med motivering och eventuella villkor. Datumet anges som ”Gäller till och med” och omfattar hela den svenska dagen. Datumet är detsamma efter tidszonsbytet. Registrerat klockslag visas i webbläsarens tidszon.",
    "Ett beslut utan tidsbegränsning börjar gälla vid beslutet och har inget sista giltighetsdatum."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna bibliotekskravet som Ada och välj **Begär ett avsteg**. Fyll i en
   motivering och välj **Registrera avsteg**. Läs felbeskedet i dialogen och
   kontrollera motiveringen. Välj **Registrera avsteg** igen och begär
   granskning enligt [DEV-02](#dev-02).
2. Öppna bibliotekskravet som Rita. Välj **Registrera beslut** och sedan
   **Godkänn**. Skriv en motivering och ange villkor och slutdatum. Välj
   **Registrera beslut**. Läs felbeskedet i dialogen, kontrollera
   inmatningen och välj **Registrera beslut** igen.
3. Öppna beslutet igen och läs villkoren och datumet. Byt webbläsarens
   tidszon. Jämför datumet och det registrerade klockslaget.
4. Upprepa med ett bibliotekskrav utan tidsbegränsning. Använd ett separat
   tillfälligt avsteg.

**Förväntat resultat:**

- Varje SQL-fel visas en gång i den öppna dialogen, med varningsikon,
  referens, felkod och UTC-tid. Inmatningen finns kvar inför nästa försök.
- Beslutet sparas som **Godkänd**, med motivering och eventuella villkor.
  Datumet anges som ”Gäller till och med” och omfattar hela den svenska dagen.
  Datumet är detsamma efter tidszonsbytet. Registrerat klockslag visas i
  webbläsarens tidszon.
- Ett beslut utan tidsbegränsning börjar gälla vid beslutet och har inget
  sista giltighetsdatum.

För godkännande av ett lokalt krav, följ [DEV-50](#dev-50). För förnyelse av
ett godkännande, följ [DEV-11](#dev-11).

<a id="dev-05"></a>

### DEV-05: avslå ett avsteg för ett bibliotekskrav

**Syfte:** Kontrollera att ett avslag bevarar granskarens motivering.

**Användare:** `ada.admin` för att begära avstegsgranskning och
`rita.reviewer` (granskare) för beslutet.

**Förutsättningar:** Förbered ett tillfälligt kravunderlag med ett
bibliotekskrav med begärd avstegsgranskning enligt DEV-02. Använd en separat
profil för Rita.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Granskarens avslag sparas och motiveringen visas
på kravet.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-05: can reject a
library requirement deviation after review is requested”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskarens avslag sparas och motiveringen visas på kravet.",
    "caseId": "DEV-05"
  },
  "reference": "Förbered ett tillfälligt kravunderlag med ett bibliotekskrav med begärd avstegsgranskning enligt DEV-02. Använd en separat profil för Rita.",
  "outcomes": [
    "Statusen visar **Avslaget**. Motiveringen finns kvar och beslutet är låst."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna bibliotekskravet som Rita och välj **Registrera beslut**.
2. Välj **Avslå**, skriv en beslutsmotivering och välj **Registrera beslut**.
   Öppna beslutet på nytt.

**Förväntat resultat:**

- Statusen visar **Avslaget**. Motiveringen finns kvar och beslutet är låst.

För att granska spärren mot att ändra ett registrerat beslut, följ
[DEV-06](#dev-06).

<a id="dev-06"></a>

### DEV-06: behåll originalbeslut när avsteget följs upp

**Syfte:** Kontrollera att granskaren kan läsa ett registrerat beslut efter
en förnyelse och att beslutet är låst.

**Användare:** `petra.specresp` (ansvarig) och `rita.reviewer` (granskare).

**Förutsättningar:** Förbered ett avslag för ett bibliotekskrav och ett
godkännande för ett lokalt krav. Anteckna båda beslutsmotiveringarna.
Förbered sedan ett separat förnyelseutkast för det godkända avsteget som
Petra enligt [DEV-11](#dev-11). Lämna förnyelsen i **Utkast**.

**Automatiskt motsvarande test (integration eller webbläsare):**

Granskaren ser de låsta originalbesluten när ett separat förnyelseutkast har
sparats.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts),
DEV-06.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "caseId": "DEV-06",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren ser de låsta originalbesluten när ett separat förnyelseutkast har sparats."
  },
  "reference": "Förbered ett avslag för ett bibliotekskrav och ett godkännande för ett lokalt krav. Anteckna båda beslutsmotiveringarna. Förbered sedan ett separat förnyelseutkast för det godkända avsteget som Petra enligt [DEV-11](#dev-11). Lämna förnyelsen i Utkast.",
  "outcomes": [
    "Granskaren hittar samma beslut och motiveringar som före förnyelsen. De färdiga beslutens kort saknar knappar för att besluta igen, redigera eller ta bort.",
    "Förnyelsen visas som ett separat avsteg och hänvisar till det ursprungliga godkännandet."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna det avslagna avsteget som Rita. Kontrollera beslutet, motiveringen
   och vilka åtgärder som finns.
2. Öppna det lokala kravet som Rita. Kontrollera vilket godkännande förnyelsen
   hänvisar till. Läs originalbeslutet och motiveringen igen.

**Förväntat resultat:**

- Granskaren hittar samma beslut och motiveringar som före förnyelsen.
  De färdiga beslutens kort saknar knappar för att besluta igen, redigera
  eller ta bort.
- Förnyelsen visas som ett separat avsteg och hänvisar till det
  ursprungliga godkännandet.

Följ [DEV-12](#dev-12) för att kontrollera att ett avslut sparas som en
separat händelse i historiken.

<a id="dev-07"></a>

### DEV-07: endast kravgranskare kan besluta avsteg

**Syfte:** Kontrollera vem som kan begära granskning och vem som får fatta
beslut om avsteget.

**Användare:** `signe.speccoauthor`, `noah.noroles` och `rita.reviewer` i
skilda sessioner.

**Förutsättningar:** Förbered ett eget underlag med ett bibliotekskrav utan
pågående avsteg
enligt områdets anvisningar. Använd tre separata webbläsarprofiler för
Signe, Noah och Rita.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde och API-kontroll. Medförfattaren kan begära
granskning i gränssnittet. API-kontrollen
nekar beslut för medförfattaren och användaren utan roll samt sparar
granskarens beslut.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-07: specification
coauthors can request review but only reviewers can decide deviations”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Medförfattaren kan begära granskning i gränssnittet. API-kontrollen nekar beslut för medförfattaren och användaren utan roll samt sparar granskarens beslut.",
    "caseId": "DEV-07"
  },
  "reference": "Förbered ett eget underlag med ett bibliotekskrav utan pågående avsteg enligt områdets anvisningar. Använd tre separata webbläsarprofiler för Signe, Noah och Rita.",
  "outcomes": [
    "Signe kan begära granskning, återgå till Utkast och begära granskning igen. Signe saknar åtgärden Registrera beslut.",
    "Noah kan inte öppna avsteget eller fatta beslut. Rita kan välja Registrera beslut och spara ett godkännande med beslutsmotivering.",
    "API-kontrollen ger HTTP 403 för både Signe och Noah, och sparar Ritas beslut."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som Signe. Öppna bibliotekskravet i underlaget där hon är
   medförfattare. Välj **Begär ett avsteg**, fyll i **Motivering** och välj
   **Registrera avsteg**. Öppna avsteget igen och välj **Granskning ↗**.
2. Välj **← Utkast** och bekräfta. Begär granskning igen. Kontrollera om
   åtgärden **Registrera beslut** finns i vyn för det väntande avsteget.
3. Öppna samma kravunderlag i Noahs webbläsarprofil med länken till
   underlaget. Kontrollera om han kommer åt avsteget.
4. Öppna samma krav som Rita. Välj **Registrera beslut**, **Godkänn** och
   fyll i **Beslutsmotivering**. Registrera beslutet. Öppna avsteget igen
   och jämför den sparade motiveringen med texten du angav.

**Förväntat resultat:**

- Signe kan begära granskning, återgå till Utkast och begära granskning igen.
  Signe saknar åtgärden Registrera beslut.
- Noah kan inte öppna avsteget eller fatta beslut. Rita kan välja Registrera
  beslut och spara ett godkännande med beslutsmotivering.

Det automatiska API-provet kontrollerar dessutom att tjänsten avvisar
beslutsförsök från Signe och Noah med HTTP 403 och sparar granskarens beslut.

<a id="dev-08"></a>

### DEV-08: avsluta avsteg för ett kommande avtal i smal vy

**Syfte:** Kontrollera att avstegsutkast går att hitta och avsluta även på en
smal skärm när de hör till ett kommande avtal.

**Användare:** `petra.specresp` (ansvarig).

**Förutsättningar:** Använd ett eget kravunderlag med kommande avtal. Förbered
ett bibliotekskrav och ett lokalt krav. Öppna arbetsytan vid en bredd omkring
375 pixlar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Ett avsteg för ett framtida avtal går att avsluta
i smal vy. Både bibliotekskrav och kravunderlagslokala krav provas i den smala
vyn.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > DEV-08: ends future-agreement deviations in a narrow viewport”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ett avsteg för ett framtida avtal går att avsluta i smal vy. Både bibliotekskrav och kravunderlagslokala krav provas i den smala vyn.",
    "caseId": "DEV-08"
  },
  "reference": "Använd ett eget kravunderlag med kommande avtal. Förbered ett bibliotekskrav och ett lokalt krav. Öppna arbetsytan vid en bredd omkring 375 pixlar.",
  "outcomes": [
    "Båda avstegen går att hantera vid smal bredd. Rätt ärende visas som **Avbrutet** i historiken. Där borttagning är tillåten ligger åtgärden under **Begär ett avsteg**. Låsta avtal och behörigheter styr om åtgärden visas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna det kommande avtalet. Begär ett avsteg för ett bibliotekskrav och ett
   lokalt krav.
2. Använd tangentbordet för att nå **Avsluta utan beslut**. Läs berörda
   avtalsreferenser, ange en orsak och bekräfta. Upprepa för båda kravtyperna.
3. Ladda om och öppna **Tidigare avsteg**. Kontrollera att rätt ärende
   avslutades. Kontrollera placeringen av borttagningsåtgärden där den är
   tillåten.

**Förväntat resultat:**

- Båda avstegen går att hantera vid smal bredd. Rätt ärende visas som
  **Avbrutet** i historiken. Där borttagning är tillåten ligger åtgärden under
  **Begär ett avsteg**. Låsta avtal och behörigheter styr om åtgärden visas.

För redigering och begäran om granskning efter en konflikt, följ
[DEV-09](#dev-09). För återföring till utkast och avslut, följ
[DEV-10](#dev-10).

<a id="dev-09"></a>

### DEV-09: konflikt visas i registreringsdialogen

**Syfte:** Hantera en konflikt utan att förlora arbetet i avstegsdialogen.

**Användare:** `petra.specresp` (ansvarig), `signe.speccoauthor`
(medförfattare) och `rita.reviewer` (granskare).

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Konflikten visas i dialogen och ett nytt försök är
möjligt efter inläsning. Testet provar konflikt både för bibliotekskrav och
för kravunderlagslokalt krav.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > DEV-09: recovers from deviation conflicts, edits the draft and
requests review”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Konflikten visas i dialogen och ett nytt försök är möjligt efter inläsning. Testet provar konflikt både för bibliotekskrav och för kravunderlagslokalt krav.",
    "caseId": "DEV-09"
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
  "outcomes": [
    "Konflikten visas i den öppna dialogen. Motiveringen bevaras och kan sparas när konflikten är löst. Högst ett aktivt avsteg finns för samma kravinnehåll, även vid samtidiga anrop."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna avstegsformuläret och fyll i en motivering.
1. Låt en annan författare spara ett avsteg för samma kravinnehåll före din
   registrering.
1. Försök spara.
1. Avsluta därefter det konkurrerande ärendet utan beslut och försök igen.
1. Upprepa för båda kravtyperna.

**Förväntat resultat:**

- Konflikten visas i den öppna dialogen. Motiveringen
  bevaras och kan sparas när konflikten är löst. Högst ett aktivt avsteg finns
  för samma kravinnehåll, även vid samtidiga anrop.

<a id="dev-10"></a>

### DEV-10: avsluta avsteg utan beslut

**Syfte:** Avsluta en begäran som ännu saknar beslut.

**Användare:** `petra.specresp` (ansvarig), `signe.speccoauthor`
(medförfattare) och `rita.reviewer` (granskare).

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Separat förberedelse:** Öppna webbläsarens utvecklarverktyg. Förbered en
regel för att blockera `/api/requirements-specifications/<id>/agreement` i
nätverksverktyget. Ersätt `<id>` med kravunderlagets ID i den begäran till
`/agreement` som läser in avtalet. Låt regeln vara avstängd tills dialogen
för att avsluta avsteget är öppen. Ta bort regeln efter provet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Avsteget kan avslutas utan beslut. Testet provar
både bibliotekskrav och kravunderlagslokalt krav samt ett nätverksfel när
avsteget ska avslutas.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > DEV-10: returns deviations to draft and ends them without
decisions”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Avsteget kan avslutas utan beslut. Testet provar både bibliotekskrav och kravunderlagslokalt krav samt ett nätverksfel när avsteget ska avslutas.",
    "caseId": "DEV-10"
  },
  "reference": "Prova både bibliotekskrav och kravunderlagslokalt krav. Blockera POST-begäran som avslutar avsteget. Släpp fram den vid nästa försök.",
  "outcomes": [
    "Ärendet visas som **Avbrutet** med orsak, aktör och tidpunkt. Det går inte längre att begära granskning för samma avsteg. Ett nytt avsteg kan öppnas.",
    "Fel visas vid den valda åtgärden och dialogen behåller inmatningen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett avsteg som väntar på granskning. Återför ärendet till **Utkast**
   och bekräfta.
2. Välj **Avsluta utan beslut**. Läs eventuella berörda avtalsreferenser, ange
   en orsak och slå på nätverksregeln. Välj **Avsluta utan beslut** i
   dialogen. Kontrollera att verktyget blockerar POST-begäran till
   `/agreement`. Läs felmeddelandet och jämför fältet **Orsak** med texten
   du skrev.
3. Stäng av nätverksregeln. Välj **Avsluta utan beslut** igen i samma
   dialog och kontrollera att den stängs.
4. Ladda om. Läs ärendet i **Tidigare avsteg** och kontrollera att en ny
   ansökan går att öppna för samma krav.
5. Upprepa för den andra kravtypen.

**Förväntat resultat:**

- Ärendet visas som **Avbrutet** med orsak, aktör och tidpunkt. Det går inte
  längre att begära granskning för samma avsteg. Ett nytt avsteg kan öppnas.
- Vid nätverksfelet visas **Kunde inte spara avsteget.** i dialogen.
  Dialogen är fortfarande öppen och hela orsaken står kvar i fältet.
  Nästa försök avslutar avsteget med samma orsak.

För ett kommande avtal i smal vy, följ [DEV-08](#dev-08).

<a id="dev-11"></a>

### DEV-11: förnya och avsluta gemensam tillåtelse

**Syfte:** Följ en tillåtelse genom förnyelse och ansvarigs avslut.

**Användare:** `petra.specresp` (ansvarig), `signe.speccoauthor`
(medförfattare) och `rita.reviewer` (granskare).

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Förnyelse och ansvarigs avslut finns kvar när ett
utkast tas bort.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > DEV-11: shared renewal and responsible closure survive draft
discard”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Förnyelse och ansvarigs avslut finns kvar när ett utkast tas bort.",
    "caseId": "DEV-11"
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
  "outcomes": [
    "Det tidigare godkännandet ersätts för hela det gemensamma sammanhanget. Avslutet kvarstår i aktuellt avtal efter borttagning av utkastet. Originalbeslut och historiska tillstånd bevaras. Medförfattare eller Admin utan ansvarstilldelning får inte avsluta godkännandet. En obeslutad förnyelse måste avbrytas först. Utgånget godkännande kan inte avslutas igen; ett upprepat manuellt avslut skapar ingen extra historikpost. Efter manuellt avslut krävs ett nytt avsteg utan förnyelselänk och ett nytt granskningsbeslut. Det avslutade godkännandets historik bevaras."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Skapa och godkänn ett första avsteg. Registrera aktuellt avtal och ett
   oförändrat avtalsutkast.
2. Begär förnyelse och kontrollera berörda avtal. Begär granskning.
   Kontrollera att **Avsluta godkännande** och **Begär förnyelse** inte visas
   medan förnyelsen väntar på beslut, även innan granskning begärs.
   Kontrollera även ett utgånget godkännande: **Begär förnyelse** visas,
   men **Avsluta godkännande** visas inte.
3. Som granskare, ange nya villkor och giltighet samt godkänn.
4. Som tilldelad kravunderlagsansvarig, avsluta det nya godkännandet med
   motivering.
5. Ta bort avtalsutkastet och kontrollera uppföljningen enligt DEV-12.
   Kontrollera att **Begär förnyelse** inte visas och registrera i stället
   ett nytt avsteg med **Begär ett avsteg**.

**Förväntat resultat:**

- Det tidigare godkännandet ersätts för hela det
  gemensamma sammanhanget. Avslutet kvarstår i aktuellt avtal efter borttagning
  av utkastet. Originalbeslut och historiska tillstånd bevaras. Medförfattare
  eller Admin utan ansvarstilldelning får inte avsluta godkännandet. En obeslutad
  förnyelse måste avbrytas först. Utgånget godkännande kan inte avslutas igen;
  ett upprepat manuellt avslut skapar ingen extra historikpost. Efter manuellt
  avslut krävs ett nytt avsteg
  utan förnyelselänk och ett nytt granskningsbeslut. Det avslutade
  godkännandets historik bevaras.

<a id="dev-12"></a>

### DEV-12: följ upp upphörd tillåtelse

**Syfte:** Kontrollera hur listan och kravdetaljen visar ett krav som
använder ett avsteg vars tillåtelse har upphört.

**Användare:** `petra.specresp` (ansvarig). Använd `rita.reviewer` när du
förbereder godkännandet.

**Förutsättningar:** Förbered två lokala krav med användningsstatus Avviken.
Använd ett manuellt avslutat godkännande efter ett tidigare avtal i det
första fallet. Använd ett utgånget godkännande med en förnyelse som ännu
inte har beslutats i det andra fallet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Status, åtgärdsmeddelande och historik kontrolleras efter avslut eller
utgången giltighet.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts),
DEV-12.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "caseId": "DEV-12",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Status, åtgärdsmeddelande och historik kontrolleras efter avslut eller utgången giltighet."
  },
  "reference": "Förbered två lokala krav med användningsstatus Avviken. Använd ett manuellt avslutat godkännande efter ett tidigare avtal i det första fallet. Använd ett utgånget godkännande med en förnyelse som ännu inte har beslutats i det andra fallet.",
  "outcomes": [
    "Statusen är Avviken när tillåtelsen upphör. Både listan och kravdetaljen visar att kravet behöver följas upp.",
    "Meddelandet försvinner när du väljer Verifierad och återkommer när du väljer Implementerad. En obeslutad förnyelse ger ingen ny tillåtelse att välja Avviken.",
    "Historiken visar det ursprungliga beslutet. Avslutets motivering visas under Senare händelser."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravet där godkännandet har avslutats. Kontrollera
   användningsstatus och meddelandet i kravlistan och i kravdetaljen.
2. Välj **Verifierad** under **Användningsstatus**. Välj därefter
   **Implementerad** och kontrollera om **Avviken** går att välja igen.
3. Öppna det tidigare avtalet. Kontrollera det ursprungliga beslutet.
   Öppna **Senare händelser** och läs avslutets motivering.
4. Upprepa steg 1 och 2 för kravet med utgånget godkännande. Kontrollera
   att förnyelsen finns kvar och väntar på beslut.

**Förväntat resultat:**

- Statusen är **Avviken** när tillåtelsen upphör. Listan visar **Avstegets
  giltighet har upphört – åtgärd krävs** i båda fallen. Kravdetaljen visar
  samma meddelande när giltighetstiden har gått ut. Efter ett manuellt
  avslut visar kravdetaljen **Det godkända avsteget har avslutats –
  åtgärd krävs**.
- Meddelandet försvinner när du väljer **Verifierad** och återkommer när
  du väljer **Implementerad**. En obeslutad förnyelse ger ingen ny
  tillåtelse att välja **Avviken**.
- Historiken visar det ursprungliga beslutet. Avslutets motivering visas
  under **Senare händelser**.

<a id="dev-50"></a>

### DEV-50: godkänn ett avsteg för ett lokalt krav i kravunderlaget

**Syfte:** godkänn ett avsteg för ett lokalt krav i kravunderlaget.

**Användare:** `ada.admin` för att förbereda avsteget och `rita.reviewer` för
beslutet.

**Förutsättningar:** Använd ett tillfälligt kravunderlag med ett lokalt krav
och utan pågående avsteg.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Utkastet sparas med administratörens motivering.
Begäran om granskning sparas. Administratören får ingen beslutsknapp.
Granskarens godkännande sparas med motivering. Det registrerade klockslaget
följer webbläsarens tidszon. Efter beslutet saknas åtgärder för att besluta
igen, ändra eller ta bort avsteget.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-50: can approve a
specification-local requirement deviation after review is requested”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "caseId": "DEV-50",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Utkastet sparas med administratörens motivering. Begäran om granskning sparas. Administratören får ingen beslutsknapp. Granskarens godkännande sparas med motivering. Det registrerade klockslaget följer webbläsarens tidszon. Efter beslutet saknas åtgärder för att besluta igen, ändra eller ta bort avsteget."
  },
  "reference": "Använd ett tillfälligt kravunderlag med ett lokalt krav och utan pågående avsteg.",
  "outcomes": [
    "Efter granskarens beslut visar det lokala kravet statusen **Godkänd** och beslutsmotiveringen. Beslutet går att läsa efter omladdning."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna det lokala kravet i kravunderlaget och skapa ett avsteg med en
   motivering. Välj **Registrera avsteg** och därefter **Granskning ↗**.
1. Byt till Rita i en separat session. Öppna samma lokala krav, välj
   **Registrera beslut** och sedan **Godkänn**. Skriv en beslutsmotivering och
   bekräfta.
1. Ladda om och jämför status och beslutsmotivering med det du sparade.

**Förväntat resultat:**

- Efter granskarens beslut visar det lokala kravet statusen **Godkänd** och
  beslutsmotiveringen. Beslutet går att läsa efter omladdning.

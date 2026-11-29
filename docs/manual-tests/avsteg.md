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

### DEV-01: skapa avstegsutkast

**Syfte:** Spara ett motiverat utkast före granskning.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren. För
medförfattarens behörighet, följ även [DEV-07](#dev-07).

**Kräver mänsklig observation:** Öppna det sparade avsteget på nytt för både
bibliotekskrav och lokalt krav. Kontrollera att statusen är Utkast och att
motiveringen är oförändrad.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Öppna det sparade avsteget på nytt för både bibliotekskrav och lokalt krav. Kontrollera att statusen är Utkast och att motiveringen är oförändrad."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren. För medförfattarens behörighet, följ även [DEV-07](#dev-07). Skapa avsteg för både ett bibliotekskrav och ett lokalt krav. Kontrollera att motiveringen finns i respektive utkast.",
  "outcomes": [
    "Avsteget har statusen **Utkast** och visar den motivering du sparade."
  ],
  "gap": "Öppna det sparade avsteget på nytt för både bibliotekskrav och lokalt krav. Kontrollera att statusen är Utkast och att motiveringen är oförändrad.",
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Utkastet sparas med administratörens motivering.",
      "caseId": "DEV-04"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Utkastet sparas med administratörens motivering.",
      "caseId": "DEV-05"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Utkastet sparas med administratörens motivering.",
      "caseId": "DEV-50"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Utkastet sparas med administratörens motivering.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-04: can approve
  a library requirement deviation after review is requested”.
- Utveckling · användarflöde. Utkastet sparas med administratörens motivering.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-05: can reject a
  library requirement deviation after review is requested”.
- Utveckling · användarflöde. Utkastet sparas med administratörens motivering.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-50: can approve
  a specification-local requirement deviation after review is requested”.

**Steg:**

1. Logga in som Ada.
1. Öppna ett bibliotekskrav i det förberedda kravunderlaget.
1. Skapa ett avsteg, skriv en motivering och spara.
1. Öppna kravet igen.
1. Upprepa med ett lokalt krav.

**Förväntat resultat:**

- Avsteget har statusen **Utkast** och visar den
  motivering du sparade.

<a id="dev-02"></a>

### DEV-02: begär avstegsgranskning

**Syfte:** Följ hur författarens och granskarens åtgärder ändras vid begäran.

**Användare:** `ada.admin` för avsteget. Byt till `rita.reviewer` när du
kontrollerar granskarens åtgärder.

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren. För
medförfattarens behörighet, följ även [DEV-07](#dev-07).

**Kräver mänsklig observation:** Jämför åtgärderna i Adas och Ritas separata
sessioner för samma avsteg. Kontrollera att Rita kan besluta och att Ada kan
återta begäran.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Jämför åtgärderna i Adas och Ritas separata sessioner för samma avsteg. Kontrollera att Rita kan besluta och att Ada kan återta begäran."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren. För medförfattarens behörighet, följ även [DEV-07](#dev-07). Ada begär granskning. Rita kontrollerar vilka åtgärder granskaren därefter ser.",
  "outcomes": [
    "Granskning har begärts. Ada kan återta begäran. Rita kan registrera beslut. Ada saknar beslutsknappen."
  ],
  "gap": "Jämför åtgärderna i Adas och Ritas separata sessioner för samma avsteg. Kontrollera att Rita kan besluta och att Ada kan återta begäran.",
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Begäran om granskning sparas. Administratören får ingen beslutsknapp.",
      "caseId": "DEV-04"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Begäran om granskning sparas. Administratören får ingen beslutsknapp.",
      "caseId": "DEV-05"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Begäran om granskning sparas. Administratören får ingen beslutsknapp.",
      "caseId": "DEV-50"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Begäran om granskning sparas. Administratören
  får ingen beslutsknapp.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-04: can approve
  a library requirement deviation after review is requested”.
- Utveckling · användarflöde. Begäran om granskning sparas. Administratören
  får ingen beslutsknapp.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-05: can reject a
  library requirement deviation after review is requested”.
- Utveckling · användarflöde. Begäran om granskning sparas. Administratören
  får ingen beslutsknapp.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-50: can approve
  a specification-local requirement deviation after review is requested”.

**Steg:**

1. Öppna ett avstegsutkast som Ada.
1. Välj **Granskning ↗**.
1. Kontrollera åtgärderna både som Ada och som Rita i en separat session.

**Förväntat resultat:**

- Granskning har begärts. Ada kan återta begäran.
  Rita kan registrera beslut. Ada saknar beslutsknappen.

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
bibliotekskrav. Inled med ett avsteg där granskning har begärts enligt DEV-02.
Använd skilda webbläsarprofiler för Ada och Rita.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Granskarens godkännande sparas med motivering. Det
registrerade klockslaget följer webbläsarens tidszon.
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
    "purpose": "Granskarens godkännande sparas med motivering. Det registrerade klockslaget följer webbläsarens tidszon.",
    "caseId": "DEV-04"
  },
  "reference": "Förbered ett tillfälligt kravunderlag med ett bibliotekskrav. Inled med ett avsteg där granskning har begärts enligt DEV-02. Använd skilda webbläsarprofiler för Ada och Rita.",
  "outcomes": [
    "Beslutet sparas som **Godkänd**, med motivering och eventuella villkor. Datumet anges som ”Gäller till och med” och omfattar hela den svenska dagen. Datumet är detsamma efter tidszonsbytet. Registrerat klockslag visas i webbläsarens tidszon.",
    "Ett beslut utan tidsbegränsning börjar gälla vid beslutet och har inget sista giltighetsdatum."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna bibliotekskravet som Rita. Välj **Registrera beslut** och sedan
   **Godkänn**. Skriv en motivering och ange villkor och slutdatum. Välj
   **Registrera beslut**.
2. Öppna beslutet igen och läs villkoren och datumet. Byt webbläsarens
   tidszon. Jämför datumet och det registrerade klockslaget.
3. Upprepa med ett bibliotekskrav utan tidsbegränsning. Använd ett separat
   tillfälligt avsteg.

**Förväntat resultat:**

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

### DEV-06: registrerade avstegsbeslut är oföränderliga

**Syfte:** Skydda ett redan registrerat beslut från en ny ändring.

**Användare:** `rita.reviewer` (granskare). Förbered avsteget som
`petra.specresp`.

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Kräver mänsklig observation:** Öppna det ursprungliga beslutet efter en
förnyelse eller ett avslut. Jämför beslut och motivering med uppgifterna före
ändringen.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Öppna det ursprungliga beslutet efter en förnyelse eller ett avslut. Jämför beslut och motivering med uppgifterna före ändringen."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
  "outcomes": [
    "Originalbeslutet kan inte ändras eller tas bort. Förnyelse skapar ett nytt länkat avsteg. Avslut bevaras separat."
  ],
  "gap": "Öppna det ursprungliga beslutet efter en förnyelse eller ett avslut. Jämför beslut och motivering med uppgifterna före ändringen.",
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter beslutet saknas åtgärder för att besluta igen, ändra eller ta bort avsteget.",
      "caseId": "DEV-04"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter beslutet saknas åtgärder för att besluta igen, ändra eller ta bort avsteget.",
      "caseId": "DEV-05"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter beslutet saknas åtgärder för att besluta igen, ändra eller ta bort avsteget.",
      "caseId": "DEV-50"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Efter beslutet saknas åtgärder för att besluta
  igen, ändra eller ta bort avsteget.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-04: can approve
  a library requirement deviation after review is requested”.
- Utveckling · användarflöde. Efter beslutet saknas åtgärder för att besluta
  igen, ändra eller ta bort avsteget.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-05: can reject a
  library requirement deviation after review is requested”.
- Utveckling · användarflöde. Efter beslutet saknas åtgärder för att besluta
  igen, ändra eller ta bort avsteget.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-50: can approve
  a specification-local requirement deviation after review is requested”.

**Steg:**

1. Öppna godkänt eller avslaget avsteg för både bibliotekskrav och
   kravunderlagslokalt krav.
1. Försök fatta ett andra beslut, redigera eller ta bort avsteget.

**Förväntat resultat:**

- Originalbeslutet kan inte ändras eller tas bort.
  Förnyelse skapar ett nytt länkat avsteg. Avslut bevaras separat.

<a id="dev-07"></a>

### DEV-07: endast kravgranskare kan besluta avsteg

**Syfte:** Kontrollera behörigheten att begära granskning och att fatta
beslut.

**Användare:** `signe.speccoauthor`, `noah.noroles` och `rita.reviewer` i
skilda sessioner.

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Medförfattaren kan begära granskning. Beslut
kräver en granskare.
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
    "purpose": "Medförfattaren kan begära granskning. Beslut kräver en granskare.",
    "caseId": "DEV-07"
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
  "outcomes": [
    "Kravunderlagsmedförfattaren kan skapa, redigera, begära granskning och återta avsteg i sitt kravunderlag men saknar beslutsåtgärd och får 403 vid besluts-API. `noah.noroles` får också 403. `rita.reviewer` kan läsa kravunderlaget, ser beslutsåtgärden och kan godkänna eller avslå avsteget med beslutsmotivering."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som kravunderlagsmedförfattare `signe.speccoauthor`, öppna ett
   kravunderlag där användaren är medförfattare och skapa ett avsteg på ett
   krav.
1. Redigera avsteget vid behov, begär granskning och kontrollera att
   återtagning till utkast är möjlig.
1. Begär granskning igen om du har återtagit avsteget. Öppna det som Signe
   och kontrollera vilka åtgärder som syns.
1. Läs resultatet för DEV-07 i integrationsrapporten. Kontrollera att både
   Signes och Noahs beslutsförsök fick HTTP-status 403 (nekad åtkomst).
1. Logga till sist in som `rita.reviewer`, öppna samma kravunderlag och besluta
   avsteget.

**Förväntat resultat:**

- Kravunderlagsmedförfattaren kan skapa, redigera,
  begära granskning och återta avsteg i sitt kravunderlag men saknar
  beslutsåtgärd och får 403 vid besluts-API. `noah.noroles` får också 403.
  `rita.reviewer` kan läsa kravunderlaget, ser beslutsåtgärden och kan godkänna
  eller avslå avsteget med beslutsmotivering.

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

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Avsteget kan avslutas utan beslut. Testet provar
både bibliotekskrav och kravunderlagslokalt krav.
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
    "purpose": "Avsteget kan avslutas utan beslut. Testet provar både bibliotekskrav och kravunderlagslokalt krav.",
    "caseId": "DEV-10"
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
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
   en orsak och bekräfta.
3. Ladda om. Läs ärendet i **Tidigare avsteg** och kontrollera att en ny
   ansökan går att öppna för samma krav.
4. Upprepa för båda kravtyperna.

**Förväntat resultat:**

- Ärendet visas som **Avbrutet** med orsak, aktör och tidpunkt. Det går inte
  längre att begära granskning för samma avsteg. Ett nytt avsteg kan öppnas.
- Fel visas vid den valda åtgärden och dialogen behåller inmatningen.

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
discard and use Verified for follow-up”.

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

**Syfte:** Avgör vilka krav som behöver följas upp efter att ett godkännande
upphört.

**Användare:** `petra.specresp` (ansvarig), `signe.speccoauthor`
(medförfattare) och `rita.reviewer` (granskare).

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Kräver mänsklig observation:** Följ varningen i både lista och kravdetalj
när tillåtelsen upphör och användningsstatus ändras från och tillbaka till
Verifierad. Kontrollera att historiken finns kvar.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Följ varningen i både lista och kravdetalj när tillåtelsen upphör och användningsstatus ändras från och tillbaka till Verifierad. Kontrollera att historiken finns kvar."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
  "outcomes": [
    "Avviken behålls när tillåtelsen upphör. Åtgärdsflaggan visas i lista och detalj, släcks av Verifierad och återkommer efter ändring från Verifierad. Avviken kan inte väljas på nytt utan gällande tillåtelse. En obeslutad förnyelse förlänger inte tillåtelsen. Fryst historik behålls."
  ],
  "gap": "Följ varningen i både lista och kravdetalj när tillåtelsen upphör och användningsstatus ändras från och tillbaka till Verifierad. Kontrollera att historiken finns kvar.",
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Uppföljningen av ett upphört godkännande använder kravets status Verifierat.",
      "caseId": "DEV-11"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Uppföljningen av ett upphört godkännande
  använder kravets status Verifierat.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > DEV-11: shared renewal and responsible closure survive draft
  discard and use Verified for follow-up”.

**Steg:**

1. Öppna ett krav med utgånget eller manuellt avslutat godkännande och
   användningsstatus Avviken.
1. Kontrollera listan och detaljen.
1. Sätt Verifierad, ändra sedan till Implementerad.
1. Försök välja Avviken igen.
1. Öppna ett fryst historiskt avtal och kontrollera beslutet samt Senare
   händelser.

**Förväntat resultat:**

- Avviken behålls när tillåtelsen upphör. Åtgärdsflaggan
  visas i lista och detalj, släcks av Verifierad och återkommer efter ändring
  från Verifierad. Avviken kan inte väljas på nytt utan gällande tillåtelse.
  En obeslutad förnyelse förlänger inte tillåtelsen. Fryst historik behålls.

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

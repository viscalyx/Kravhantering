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

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Utkastet sparas med administratörens
motivering.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) >
DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a library requirement
deviation after review is requested”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a library requirement deviation after review is requested",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Utkastet sparas med administratörens motivering."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren. För medförfattarens behörighet, följ även [DEV-07](#dev-07). Skapa avsteg för både ett bibliotekskrav och ett lokalt krav. Kontrollera att motiveringen finns i respektive utkast.",
  "outcomes": [
    "Avsteget har statusen **Utkast** och visar den motivering du sparade."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-05/DEV-06/AUTHZ-09: can reject a library requirement deviation after review is requested",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Utkastet sparas med administratörens motivering."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a specification-local requirement deviation after review is requested",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Utkastet sparas med administratörens motivering."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Utkastet sparas med administratörens motivering.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) >
  DEV-01/DEV-02/DEV-05/DEV-06/AUTHZ-09: can reject a library requirement
  deviation after review is requested”.
- Utveckling · användarflöde. Utkastet sparas med administratörens motivering.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) >
  DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a specification-local
  requirement deviation after review is requested”.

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

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Begäran om granskning sparas.
Administratören får ingen beslutsknapp.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) >
DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a library requirement
deviation after review is requested”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a library requirement deviation after review is requested",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Begäran om granskning sparas. Administratören får ingen beslutsknapp."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren. För medförfattarens behörighet, följ även [DEV-07](#dev-07). Ada begär granskning. Rita kontrollerar vilka åtgärder granskaren därefter ser.",
  "outcomes": [
    "Granskning har begärts. Ada kan återta begäran. Rita kan registrera beslut. Ada saknar beslutsknappen."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-05/DEV-06/AUTHZ-09: can reject a library requirement deviation after review is requested",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Begäran om granskning sparas. Administratören får ingen beslutsknapp."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a specification-local requirement deviation after review is requested",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Begäran om granskning sparas. Administratören får ingen beslutsknapp."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Begäran om granskning sparas. Administratören får
  ingen beslutsknapp.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) >
  DEV-01/DEV-02/DEV-05/DEV-06/AUTHZ-09: can reject a library requirement
  deviation after review is requested”.
- Utveckling · användarflöde. Begäran om granskning sparas. Administratören får
  ingen beslutsknapp.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) >
  DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a specification-local
  requirement deviation after review is requested”.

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

Utveckling · del av användarflödet. Efter avbruten återföring har avsteget
fortfarande statusen Granskning begärd.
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

### DEV-04: godkänn avsteg

**Syfte:** Följ ett godkännande, dess villkor och giltighetstid.

**Användare:** `rita.reviewer` (granskare). Förbered avsteget som
`petra.specresp`.

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Granskarens godkännande sparas med
motivering. Det registrerade klockslaget följer webbläsarens tidszon.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) >
DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a library requirement
deviation after review is requested”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a library requirement deviation after review is requested",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskarens godkännande sparas med motivering. Det registrerade klockslaget följer webbläsarens tidszon."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren. Prova godkännande för bibliotekskrav och lokalt krav efter begärd granskning.",
  "outcomes": [
    "Beslut, villkor och inkluderande slutdatum bevaras. Slutdatum visas som exempelvis \"Gäller till och med 2026-09-30\". Datumet gäller hela den svenska dagen och är detsamma i alla tidszoner. Registrerade klockslag visas i webbläsarens tidszon. Tillåtelsen börjar vid beslutet."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a specification-local requirement deviation after review is requested",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskarens godkännande sparas med motivering. Det registrerade klockslaget följer webbläsarens tidszon."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Granskarens godkännande sparas med motivering. Det
  registrerade klockslaget följer webbläsarens tidszon.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) >
  DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a specification-local
  requirement deviation after review is requested”.

**Steg:**

1. Som behörig kravgranskare, godkänn avsteg med kommentar, valfria villkor och
   slutdatum.
1. Begär förnyelse om kravet redan har ett godkännande.
1. Prova även ingen tidsbegränsning.
1. Öppna beslutets registrerande information med webbläsaren inställd på en
   annan tidszon.

**Förväntat resultat:**

- Beslut, villkor och inkluderande slutdatum bevaras.
  Slutdatum visas som exempelvis "Gäller till och med 2026-09-30". Datumet
  gäller hela den svenska dagen och är detsamma i alla tidszoner. Registrerade
  klockslag visas i webbläsarens tidszon. Tillåtelsen börjar vid beslutet.

<a id="dev-05"></a>

### DEV-05: avslå avsteg

**Syfte:** Kontrollera att ett avslag bevarar granskarens motivering.

**Användare:** `rita.reviewer` (granskare). Förbered avsteget som
`petra.specresp`.

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Granskarens avslag sparas och motiveringen
visas på kravet.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) >
DEV-01/DEV-02/DEV-05/DEV-06/AUTHZ-09: can reject a library requirement
deviation after review is requested”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-05/DEV-06/AUTHZ-09: can reject a library requirement deviation after review is requested",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskarens avslag sparas och motiveringen visas på kravet."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren. Prova avslag för ett bibliotekskrav efter begärd granskning.",
  "outcomes": [
    "Avsteget markeras som avslaget och låses."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Som behörig kravgranskare, avslå avsteg med kommentar.

**Förväntat resultat:**

- Avsteget markeras som avslaget och låses.

<a id="dev-06"></a>

### DEV-06: registrerade avstegsbeslut är oföränderliga

**Syfte:** Skydda ett redan registrerat beslut från en ny ändring.

**Användare:** `rita.reviewer` (granskare). Förbered avsteget som
`petra.specresp`.

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Efter beslutet saknas åtgärder för att
besluta igen, ändra eller ta bort avsteget.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) >
DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a library requirement
deviation after review is requested”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a library requirement deviation after review is requested",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Efter beslutet saknas åtgärder för att besluta igen, ändra eller ta bort avsteget."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
  "outcomes": [
    "Originalbeslutet kan inte ändras eller tas bort. Förnyelse skapar ett nytt länkat avsteg. Avslut bevaras separat."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-05/DEV-06/AUTHZ-09: can reject a library requirement deviation after review is requested",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter beslutet saknas åtgärder för att besluta igen, ändra eller ta bort avsteget."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a specification-local requirement deviation after review is requested",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter beslutet saknas åtgärder för att besluta igen, ändra eller ta bort avsteget."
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
  ”chromium > Deviation lifecycle — desktop (1440×1200) >
  DEV-01/DEV-02/DEV-05/DEV-06/AUTHZ-09: can reject a library requirement
  deviation after review is requested”.
- Utveckling · användarflöde. Efter beslutet saknas åtgärder för att besluta
  igen, ändra eller ta bort avsteget.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) >
  DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a specification-local
  requirement deviation after review is requested”.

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

Utveckling · del av användarflödet. Medförfattaren kan begära granskning.
Beslut kräver en granskare.
[lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-07/AUTHZ-09:
specification coauthors can request review but only reviewers can decide
deviations”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/deviations/lifecycle.spec.ts",
    "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-07/AUTHZ-09: specification coauthors can request review but only reviewers can decide deviations",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Medförfattaren kan begära granskning. Beslut kräver en granskare."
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
1. Försök därefter besluta samma avsteg via UI och API.
1. Upprepa API-försöket som `noah.noroles`.
1. Logga till sist in som `rita.reviewer`, öppna samma kravunderlag och besluta
   avsteget.

**Förväntat resultat:**

- Kravunderlagsmedförfattaren kan skapa, redigera,
  begära granskning och återta avsteg i sitt kravunderlag men saknar
  beslutsåtgärd och får 403 vid besluts-API. `noah.noroles` får också 403.
  `rita.reviewer` kan läsa kravunderlaget, ser beslutsåtgärden och kan godkänna
  eller avslå avsteget med beslutsmotivering.

<a id="dev-08"></a>

### DEV-08: enhetlig avstegshantering och tydliga statusar

**Syfte:** Följ samma avsteg genom redigering och statusbyte i olika
kravtyper.

**Användare:** `petra.specresp` (ansvarig), `signe.speccoauthor`
(medförfattare) och `rita.reviewer` (granskare).

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Efter konflikt går det att återhämta,
redigera och begära granskning av avsteget.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > DEV-08 DEV-09: library deviation conflict recovery, editing and
review”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > DEV-08 DEV-09: library deviation conflict recovery, editing and review",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Efter konflikt går det att återhämta, redigera och begära granskning av avsteget."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
  "outcomes": [
    "Båda kravtyperna har samma avstegsflöde. Utkast och Granskning begärd skiljs åt och sparas efter omladdning. Åtgärderna påverkar rätt avsteg. Historiska ärenden kan öppnas via Tidigare avsteg. Kravets borttagningsåtgärd ligger direkt under Begär ett avsteg i åtgärdskolumnen och följer gällande behörighet och avtalslåsning."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > DEV-08 DEV-10: library deviation returns to draft and ends without a decision",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Avsteget kan återföras till utkast och avslutas utan beslut."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > DEV-08 DEV-10: library future-agreement deviation ends in a narrow viewport",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ett avsteg för ett framtida avtal går att avsluta i smal vy."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > DEV-08 DEV-09: local deviation conflict recovery, editing and review",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter konflikt går det att återhämta, redigera och begära granskning av avsteget."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > DEV-08 DEV-10: local deviation returns to draft and ends without a decision",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Avsteget kan återföras till utkast och avslutas utan beslut."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > DEV-08 DEV-10: local future-agreement deviation ends in a narrow viewport",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ett avsteg för ett framtida avtal går att avsluta i smal vy."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Avsteget kan återföras till utkast och avslutas
  utan beslut.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > DEV-08 DEV-10: library deviation returns to draft and ends without
  a decision”.
- Utveckling · användarflöde. Ett avsteg för ett framtida avtal går att avsluta
  i smal vy.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > DEV-08 DEV-10: library future-agreement deviation ends in a narrow
  viewport”.
- Utveckling · användarflöde. Efter konflikt går det att återhämta, redigera och
  begära granskning av avsteget.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > DEV-08 DEV-09: local deviation conflict recovery, editing and
  review”.
- Utveckling · användarflöde. Avsteget kan återföras till utkast och avslutas
  utan beslut.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > DEV-08 DEV-10: local deviation returns to draft and ends without a
  decision”.
- Utveckling · användarflöde. Ett avsteg för ett framtida avtal går att avsluta
  i smal vy.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > DEV-08 DEV-10: local future-agreement deviation ends in a narrow
  viewport”.

**Steg:**

1. Öppna ett bibliotekskrav och ett lokalt krav i ett kravunderlag utan avtal.
1. Skapa ett avsteg för respektive krav.
1. Redigera motiveringen, begär granskning och ladda om.
1. Kontrollera ärendet som behörig kravgranskare.
1. Återför till utkast med bekräftelse.
1. Skapa och avsluta även ett avstegsutkast på ett kommande avtal.
1. Använd tangentbord för granskning och en smal vy för avslut.

**Förväntat resultat:**

- Båda kravtyperna har samma avstegsflöde. Utkast och
  Granskning begärd skiljs åt och sparas efter omladdning. Åtgärderna påverkar
  rätt avsteg. Historiska ärenden kan öppnas via Tidigare avsteg. Kravets
  borttagningsåtgärd ligger direkt under Begär ett avsteg i åtgärdskolumnen och
  följer gällande behörighet och avtalslåsning.

<a id="dev-09"></a>

### DEV-09: konflikt visas i registreringsdialogen

**Syfte:** Hantera en konflikt utan att förlora arbetet i avstegsdialogen.

**Användare:** `petra.specresp` (ansvarig), `signe.speccoauthor`
(medförfattare) och `rita.reviewer` (granskare).

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Konflikten visas i dialogen och ett nytt
försök är möjligt efter inläsning.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > DEV-08 DEV-09: library deviation conflict recovery, editing and
review”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > DEV-08 DEV-09: library deviation conflict recovery, editing and review",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Konflikten visas i dialogen och ett nytt försök är möjligt efter inläsning."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
  "outcomes": [
    "Konflikten visas i den öppna dialogen. Motiveringen bevaras och kan sparas när konflikten är löst. Högst ett aktivt avsteg finns för samma kravinnehåll, även vid samtidiga anrop."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > DEV-08 DEV-09: local deviation conflict recovery, editing and review",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Konflikten visas i dialogen och ett nytt försök är möjligt efter inläsning."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Konflikten visas i dialogen och ett nytt försök är
  möjligt efter inläsning.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > DEV-08 DEV-09: local deviation conflict recovery, editing and
  review”.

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

Utveckling · del av användarflödet. Avsteget kan avslutas utan beslut.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > DEV-08 DEV-10: library deviation returns to draft and ends without
a decision”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > DEV-08 DEV-10: library deviation returns to draft and ends without a decision",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Avsteget kan avslutas utan beslut."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
  "outcomes": [
    "Ärendet visas som Avbrutet och finns kvar med orsak, aktör och tidpunkt. Det kan inte längre skickas till granskning och blockerar inte ett nytt avsteg. Ett delat ärende visar berörda avtalsreferenser före bekräftelsen. Fel visas vid åtgärden och dialogen behåller inmatningen."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > DEV-08 DEV-10: library future-agreement deviation ends in a narrow viewport",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Avsteget kan avslutas utan beslut."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > DEV-08 DEV-10: local deviation returns to draft and ends without a decision",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Avsteget kan avslutas utan beslut."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > DEV-08 DEV-10: local future-agreement deviation ends in a narrow viewport",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Avsteget kan avslutas utan beslut."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Avsteget kan avslutas utan beslut.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > DEV-08 DEV-10: library future-agreement deviation ends in a narrow
  viewport”.
- Utveckling · användarflöde. Avsteget kan avslutas utan beslut.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > DEV-08 DEV-10: local deviation returns to draft and ends without a
  decision”.
- Utveckling · användarflöde. Avsteget kan avslutas utan beslut.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > DEV-08 DEV-10: local future-agreement deviation ends in a narrow
  viewport”.

**Steg:**

1. Skapa ett avstegsutkast.
1. Välj Avsluta utan beslut i ärendet.
1. Läs förklaringen och ange orsak.
1. Bekräfta och ladda om.
1. Kontrollera att ett nytt avsteg får begäras.
1. Upprepa för båda kravtyperna och i ett kommande avtal.

**Förväntat resultat:**

- Ärendet visas som Avbrutet och finns kvar med orsak,
  aktör och tidpunkt. Det kan inte längre skickas till granskning och blockerar
  inte ett nytt avsteg. Ett delat ärende visar berörda avtalsreferenser före
  bekräftelsen. Fel visas vid åtgärden och dialogen behåller inmatningen.

<a id="dev-11"></a>

### DEV-11: förnya och avsluta gemensam tillåtelse

**Syfte:** Följ en tillåtelse genom förnyelse och ansvarigs avslut.

**Användare:** `petra.specresp` (ansvarig), `signe.speccoauthor`
(medförfattare) och `rita.reviewer` (granskare).

**Förutsättningar:** Förbered ett eget underlag enligt områdets anvisningar.
Använd skilda webbläsarprofiler för författaren och granskaren.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Förnyelse och ansvarigs avslut finns kvar
när ett utkast tas bort.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > DEV-11/DEV-12: shared renewal and responsible closure survive
draft discard and use Verified for follow-up”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > DEV-11/DEV-12: shared renewal and responsible closure survive draft discard and use Verified for follow-up",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Förnyelse och ansvarigs avslut finns kvar när ett utkast tas bort."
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

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Uppföljningen av ett upphört godkännande
använder kravets status Verifierat.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > DEV-11/DEV-12: shared renewal and responsible closure survive
draft discard and use Verified for follow-up”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > DEV-11/DEV-12: shared renewal and responsible closure survive draft discard and use Verified for follow-up",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Uppföljningen av ett upphört godkännande använder kravets status Verifierat."
  },
  "reference": "Förbered ett eget underlag enligt områdets anvisningar. Använd skilda webbläsarprofiler för författaren och granskaren.",
  "outcomes": [
    "Avviken behålls när tillåtelsen upphör. Åtgärdsflaggan visas i lista och detalj, släcks av Verifierad och återkommer efter ändring från Verifierad. Avviken kan inte väljas på nytt utan gällande tillåtelse. En obeslutad förnyelse förlänger inte tillåtelsen. Fryst historik behålls."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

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

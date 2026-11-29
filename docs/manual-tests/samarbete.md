<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för samarbete i kravdetalj

Lägg till krav i ett underlag, följ förbättringsförslag och jämför samtidiga
ändringar.

Anteckna commit, webbläsare och resultat för varje provad variant.

## Konfigurerade användare

Ada är administratör och Cora är medförfattare i testområdet. För prov med
samtidiga ändringar behövs två konton med tilldelning till samma kravområde.
Se [testkonton och roller](./forberedelser.md#konfigurerade-användare).

## Allmän förberedelse

1. Följ [den gemensamma förberedelsen](./forberedelser.md#allmän-förberedelse).
2. Använd ett eget redigerbart krav och ett kravunderlag som testpersonen får
   ändra. Ha två separata sessioner tillgängliga för prov med samtidiga
   ändringar.
3. Efter provet, följ [anvisningarna för återställning](./forberedelser.md#efter-provet).

## Testfall

<a id="col-01"></a>

### COL-01: lägg till krav i kravunderlag

**Syfte:** Lägg till rätt bibliotekskrav i det valda underlaget.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd ett eget krav. Förbered ett förslag i det läge som
åtgärden kräver och anteckna kravets ID.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Kravet läggs till i valt kravunderlag.
[collaboration.spec.ts](../../tests/integration/requirements/collaboration.spec.ts)
”chromium > Requirement collaboration > COL-01: adds a requirement to a
selected kravunderlag”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/collaboration.spec.ts",
    "title": "chromium > Requirement collaboration > COL-01: adds a requirement to a selected kravunderlag",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Kravet läggs till i valt kravunderlag."
  },
  "reference": "Använd ett eget krav. Förbered ett förslag i det läge som åtgärden kräver och anteckna kravets ID.",
  "outcomes": [
    "Kravet visas i valt kravunderlag."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett krav, använd åtgärden för att lägga till i kravunderlag och välj
   ett testunderlag.

**Förväntat resultat:**

- Kravet visas i valt kravunderlag.

<a id="col-02"></a>

### COL-02: registrera förbättringsförslag

**Syfte:** Registrera återkoppling på ett krav och identifiera
uppgiftslämnaren.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd ett eget krav. Förbered ett förslag i det läge som
åtgärden kräver och anteckna kravets ID.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Ett nytt förbättringsförslag går att
registrera från kravdetaljen.
[collaboration.spec.ts](../../tests/integration/requirements/collaboration.spec.ts)
”chromium > Requirement collaboration > COL-02: registers a new improvement
suggestion from requirement detail”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/collaboration.spec.ts",
    "title": "chromium > Requirement collaboration > COL-02: registers a new improvement suggestion from requirement detail",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ett nytt förbättringsförslag går att registrera från kravdetaljen."
  },
  "reference": "Använd ett eget krav. Förbered ett förslag i det läge som åtgärden kräver och anteckna kravets ID.",
  "outcomes": [
    "Förslaget visas som utkast med samma inloggade person som skapare. Ingen namninmatning krävs. Åtgärderna för att lösa eller avvisa är inte tillgängliga före granskning."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett krav och registrera ett förbättringsförslag.
1. Kontrollera att din inloggade identitet visas som skrivskyddad information
   under Inskickad av.
1. Fyll i innehållet och spara.
1. Försök lösa eller avvisa förslaget innan granskning begärts.

**Förväntat resultat:**

- Förslaget visas som utkast med samma inloggade person
  som skapare. Ingen namninmatning krävs. Åtgärderna för att lösa eller avvisa
  är inte tillgängliga före granskning.

<a id="col-02a"></a>

### COL-02a: redigera förbättringsförslag med ursprunglig skapare

**Syfte:** Bevara vem som lämnade förslaget när någon annan redigerar det.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd ett eget krav. Förbered ett förslag i det läge som
åtgärden kräver och anteckna kravets ID.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Förslaget kan redigeras med ursprunglig
uppgiftslämnare kvar.
[collaboration.spec.ts](../../tests/integration/requirements/collaboration.spec.ts)
”chromium > Requirement collaboration > COL-02a: edits content while retaining
the original submitter”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/collaboration.spec.ts",
    "title": "chromium > Requirement collaboration > COL-02a: edits content while retaining the original submitter",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Förslaget kan redigeras med ursprunglig uppgiftslämnare kvar."
  },
  "reference": "Använd ett eget krav. Förbered ett förslag i det läge som åtgärden kräver och anteckna kravets ID.",
  "outcomes": [
    "Den ursprungliga skaparen visas som skrivskyddad information och behålls efter sparandet. Spara aktiveras när innehållet ändras. Skaparen kan inte tilldelas om."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett redigerbart förslag som skapats av en annan person.
1. Kontrollera Inskickad av, ändra innehållet och spara.

**Förväntat resultat:**

- Den ursprungliga skaparen visas som skrivskyddad
  information och behålls efter sparandet. Spara aktiveras när innehållet
  ändras. Skaparen kan inte tilldelas om.

<a id="col-03"></a>

### COL-03: begär granskning av förbättringsförslag

**Syfte:** Lämna över ett förslagsutkast till granskning.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd ett eget krav. Förbered ett förslag i det läge som
åtgärden kräver och anteckna kravets ID.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Utkastet går att skicka till granskning.
[collaboration.spec.ts](../../tests/integration/requirements/collaboration.spec.ts)
”chromium > Requirement collaboration > COL-03: requests review for a draft
improvement suggestion”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/collaboration.spec.ts",
    "title": "chromium > Requirement collaboration > COL-03: requests review for a draft improvement suggestion",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Utkastet går att skicka till granskning."
  },
  "reference": "Använd ett eget krav. Förbered ett förslag i det läge som åtgärden kräver och anteckna kravets ID.",
  "outcomes": [
    "Status visar att granskning begärts."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett förslag och skicka det till granskning.

**Förväntat resultat:**

- Status visar att granskning begärts.

<a id="col-04"></a>

### COL-04: lös förbättringsförslag

**Syfte:** Registrera hur ett granskat förslag har åtgärdats.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd ett eget krav. Förbered ett förslag i det läge som
åtgärden kräver och anteckna kravets ID.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Granskaren kan avsluta förslaget med en
motivering.
[collaboration.spec.ts](../../tests/integration/requirements/collaboration.spec.ts)
”chromium > Requirement collaboration > COL-04: resolves a reviewable
improvement suggestion with motivation”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/collaboration.spec.ts",
    "title": "chromium > Requirement collaboration > COL-04: resolves a reviewable improvement suggestion with motivation",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren kan avsluta förslaget med en motivering."
  },
  "reference": "Använd ett eget krav. Förbered ett förslag i det läge som åtgärden kräver och anteckna kravets ID.",
  "outcomes": [
    "Motivering krävs, men ingen namninmatning. Förslaget markeras som åtgärdat och visar samma inloggade person både efter sparandet och i förslagets historik efter omladdning. Förslaget kan inte lösas eller avvisas en gång till."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett granskningsbart förslag och kontrollera att din inloggade
   identitet visas som skrivskyddad information under Granskad av.
1. Välj Åtgärda, ange motivering och registrera åtgärden.
1. Ladda om kravets detaljvy och kontrollera förslaget.
1. Försök fatta ett nytt beslut om samma förslag.

**Förväntat resultat:**

- Motivering krävs, men ingen namninmatning. Förslaget
  markeras som åtgärdat och visar samma inloggade person både efter sparandet
  och i förslagets historik efter omladdning. Förslaget kan inte lösas eller
  avvisas en gång till.

<a id="col-04a"></a>

### COL-04a: koppla genomförande med bibehållen beslutshistorik

**Syfte:** Skilj beslutet om ett förslag från den version som genomförde
ändringen.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd ett eget krav. Förbered ett förslag i det läge som
åtgärden kräver och anteckna kravets ID.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. PDF-filen skiljer versionen som fick
förslaget från versionen som genomförde det.
[collaboration-report.spec.ts](../../tests/integration/00-report-pdf/collaboration-report.spec.ts)
”chromium > COL-04a: suggestion history shows the feedback and implementing
versions separately”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/00-report-pdf/collaboration-report.spec.ts",
    "title": "chromium > COL-04a: suggestion history shows the feedback and implementing versions separately",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "PDF-filen skiljer versionen som fick förslaget från versionen som genomförde det."
  },
  "reference": "Använd ett eget krav. Förbered ett förslag i det läge som åtgärden kräver och anteckna kravets ID.",
  "outcomes": [
    "Förslaget tillhör fortfarande version 2. Kopplingen visar version 3 och Publicerad. Länken öppnar version 3. Ursprunglig motivering, person och beslutstid behålls. Kopplingen kan inte skrivas över. Enbart motivering gör inget påstående om genomförande. Otillgänglig eller obehörig version saknar navigeringslänk och visas som otillgänglig. En obehörig läsare kan inte koppla genomförande. Historikrapporten visar båda versionsrollerna."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/collaboration.spec.ts",
      "title": "chromium > Requirement collaboration > COL-04a: attaches implementation without changing the decision and hides unavailable version links",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslutet finns kvar när genomförandet kopplas. Otillgängliga versioner saknar öppningsbar länk."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Beslutet finns kvar när genomförandet kopplas.
  Otillgängliga versioner saknar öppningsbar länk.
  [collaboration.spec.ts](../../tests/integration/requirements/collaboration.spec.ts)
  ”chromium > Requirement collaboration > COL-04a: attaches implementation
  without changing the decision and hides unavailable version links”.

**Steg:**

1. Öppna ett förslag på version 2 som är åtgärdat med endast motivering.
1. Publicera version 3 och välj Koppla genomförandeversion på förslaget.
1. Kontrollera att versionsvalet får tangentbordsfokus.
1. Välj version 3, spara och ladda om.
1. Öppna versionslänken och förslagshistoriken.
1. Kontrollera även ett förslag med genomförande i ett utkast som läsaren
   saknar behörighet för, samt evidens vars version är raderad.

**Förväntat resultat:**

- Förslaget tillhör fortfarande version 2. Kopplingen
  visar version 3 och Publicerad. Länken öppnar version 3. Ursprunglig motivering,
  person och beslutstid behålls. Kopplingen kan inte skrivas över. Enbart
  motivering gör inget påstående om genomförande. Otillgänglig eller obehörig
  version saknar navigeringslänk och visas som otillgänglig. En obehörig läsare
  kan inte koppla genomförande. Historikrapporten visar båda versionsrollerna.

<a id="col-05"></a>

### COL-05: avvisa förbättringsförslag

**Syfte:** Avsluta ett granskat förslag med skälet till att det avvisas.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd ett eget krav. Förbered ett förslag i det läge som
åtgärden kräver och anteckna kravets ID.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Förslaget avvisas med motivering.
[collaboration.spec.ts](../../tests/integration/requirements/collaboration.spec.ts)
”chromium > Requirement collaboration > COL-05: dismisses an improvement
suggestion with motivation”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/collaboration.spec.ts",
    "title": "chromium > Requirement collaboration > COL-05: dismisses an improvement suggestion with motivation",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Förslaget avvisas med motivering."
  },
  "reference": "Använd ett eget krav. Förbered ett förslag i det läge som åtgärden kräver och anteckna kravets ID.",
  "outcomes": [
    "Förslaget får avvisad status. Motiveringen och samma inloggade person visas efter sparandet och i historiken efter omladdning. Förslaget kan inte lösas eller avvisas en gång till."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett granskningsbart förslag och kontrollera den skrivskyddade
   identiteten under Granskad av.
1. Välj Avvisa och ange motivering utan att fylla i något namn.
1. Spara och ladda om kravets detaljvy.
1. Försök därefter fatta ett nytt beslut om samma förslag.

**Förväntat resultat:**

- Förslaget får avvisad status. Motiveringen och samma
  inloggade person visas efter sparandet och i historiken efter omladdning.
  Förslaget kan inte lösas eller avvisas en gång till.

<a id="col-06"></a>

### COL-06: rapport för förslagshistorik innehåller förslag

**Syfte:** Läs förslagshistoriken för ett bestämt krav i en PDF.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd ett eget krav. Förbered ett förslag i det läge som
åtgärden kräver och anteckna kravets ID.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Rapportmenyn ger en PDF med kravets ID i
filnamnet och prioriteten i rapporten.
[collaboration-report.spec.ts](../../tests/integration/00-report-pdf/collaboration-report.spec.ts)
”chromium > COL-06: opens the suggestion-history report for a requirement with
suggestions”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/00-report-pdf/collaboration-report.spec.ts",
    "title": "chromium > COL-06: opens the suggestion-history report for a requirement with suggestions",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Rapportmenyn ger en PDF med kravets ID i filnamnet och prioriteten i rapporten."
  },
  "reference": "Använd ett eget krav. Förbered ett förslag i det läge som åtgärden kräver och anteckna kravets ID.",
  "outcomes": [
    "Rapporten för förslagshistorik kan hämtas som PDF för krav med förslag och servern returnerar PDF-svar. En prioritet visas med P-kod, lokaliserat namn, kontrastsäker färg och enbart en giltig konfigurerad ikon."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna rapport för förslagshistorik på ett krav med förslag.

**Förväntat resultat:**

- Rapporten för förslagshistorik kan hämtas som PDF för
  krav med förslag och servern returnerar PDF-svar. En prioritet visas med P-kod,
  lokaliserat namn, kontrastsäker färg och enbart en giltig konfigurerad ikon.

<a id="col-07"></a>

### COL-07: metadata visar kravområdesägare och taxonomi

**Syfte:** Identifiera kravets ägare, klassificering och kopplingar från
detaljen.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd ett eget krav. Förbered ett förslag i det läge som
åtgärden kräver och anteckna kravets ID.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Kravdetaljen visar ägare, klassificering,
paket och referenser.
[collaboration.spec.ts](../../tests/integration/requirements/collaboration.spec.ts)
”chromium > Requirement collaboration > COL-07: requirement detail metadata
shows owner, taxonomy, packages, and references”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/collaboration.spec.ts",
    "title": "chromium > Requirement collaboration > COL-07: requirement detail metadata shows owner, taxonomy, packages, and references",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Kravdetaljen visar ägare, klassificering, paket och referenser."
  },
  "reference": "Använd ett eget krav. Förbered ett förslag i det läge som åtgärden kräver och anteckna kravets ID.",
  "outcomes": [
    "Kravområdesägare, kategori, typ, kvalitetsegenskap, paket och referenser visas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravdetalj och granska metadata.

**Förväntat resultat:**

- Kravområdesägare, kategori, typ, kvalitetsegenskap,
  paket och referenser visas.

<a id="col-08"></a>

### COL-08: sammanjämka oberoende ändringar

**Syfte:** Spara två oberoende redigeringar av samma kravversion.

**Användare:** Två testkonton med medförfattaruppdrag i samma testområde.
Använd separata webbläsarprofiler.

**Förutsättningar:** Förbered ett redigerbart krav och öppna det i separata
sessioner för samtidig redigering.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Oberoende ändringar går att kombinera och
spara mot jämförd version.
[edit-reconciliation.spec.ts](../../tests/integration/requirements/edit-reconciliation.spec.ts)
”chromium > Requirement edit reconciliation > COL-08: combines independent
edits and saves the compared revision”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/edit-reconciliation.spec.ts",
    "title": "chromium > Requirement edit reconciliation > COL-08: combines independent edits and saves the compared revision",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Oberoende ändringar går att kombinera och spara mot jämförd version."
  },
  "reference": "Förbered ett redigerbart krav och öppna det i separata sessioner för samtidig redigering.",
  "outcomes": [
    "Båda författarnas ändringar behålls. Sparandet utgår från versionen som jämfördes. Om ytterligare en ändring hinner sparas krävs ny jämförelse utan att det egna resultatet försvinner."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Två kravområdesmedförfattare öppnar samma utkast.
1. Den första ändrar Acceptanskriterium och sparar.
1. Den andra ändrar Kravtext och försöker spara.
1. Välj Jämför med senaste och kontrollera ursprungligt, eget och senast sparat
   innehåll.
1. Fortsätt till formuläret, kontrollera resultatet och spara.

**Förväntat resultat:**

- Båda författarnas ändringar behålls. Sparandet utgår
  från versionen som jämfördes. Om ytterligare en ändring hinner sparas krävs
  ny jämförelse utan att det egna resultatet försvinner.

<a id="col-09"></a>

### COL-09: välj mellan motstridiga ändringar utan dataförlust

**Syfte:** Bevara båda förslagen tills redigeraren valt vilket värde som ska
användas.

**Användare:** Två testkonton med medförfattaruppdrag i samma testområde.
Använd separata webbläsarprofiler.

**Förutsättningar:** Förbered ett redigerbart krav och öppna det i separata
sessioner för samtidig redigering.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Avbryt bevarar båda värdena. Användaren
måste välja värde före granskning.
[edit-reconciliation.spec.ts](../../tests/integration/requirements/edit-reconciliation.spec.ts)
”chromium > Requirement edit reconciliation > COL-09: retains competing values
on cancel and requires a choice before review”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/edit-reconciliation.spec.ts",
    "title": "chromium > Requirement edit reconciliation > COL-09: retains competing values on cancel and requires a choice before review",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Avbryt bevarar båda värdena. Användaren måste välja värde före granskning."
  },
  "reference": "Förbered ett redigerbart krav och öppna det i separata sessioner för samtidig redigering.",
  "outcomes": [
    "Ursprunglig text och båda ändringarna finns kvar under jämförelsen. Fortsätt är inaktiverad tills ett uttryckligt val gjorts. Escape bevarar det osparade arbetet och återför fokus till jämförelseknappen. Resultatet kan redigeras före sparande. Motstridiga normreferens- och kravpaketsval kräver också val; mängder slås inte ihop automatiskt."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Två kravområdesmedförfattare ändrar Kravtext i samma utkast och försöker
   spara i turordning.
1. Den andra öppnar jämförelsen, avbryter med Escape och öppnar den igen.
1. Välj vilket värde som ska behållas, fortsätt till formuläret, komplettera
   texten och spara.

**Förväntat resultat:**

- Ursprunglig text och båda ändringarna finns kvar
  under jämförelsen. Fortsätt är inaktiverad tills ett uttryckligt val gjorts.
  Escape bevarar det osparade arbetet och återför fokus till jämförelseknappen.
  Resultatet kan redigeras före sparande. Motstridiga normreferens- och
  kravpaketsval kräver också val; mängder slås inte ihop automatiskt.

<a id="col-10"></a>

### COL-10: kopiera osparat arbete när granskning blockerar redigering

**Syfte:** Ta vara på osparade uppgifter när kravversionen har låsts för
redigering.

**Användare:** Två testkonton med medförfattaruppdrag i samma testområde.
Använd separata webbläsarprofiler.

**Förutsättningar:** Förbered ett redigerbart krav och öppna det i separata
sessioner för samtidig redigering.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Sparandet blockeras medan osparade värden
går att behålla och kopiera.
[edit-reconciliation.spec.ts](../../tests/integration/requirements/edit-reconciliation.spec.ts)
”chromium > Requirement edit reconciliation > COL-10: review blocks saving
while unsaved values can be copied and retained”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/edit-reconciliation.spec.ts",
    "title": "chromium > Requirement edit reconciliation > COL-10: review blocks saving while unsaved values can be copied and retained",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Sparandet blockeras medan osparade värden går att behålla och kopiera."
  },
  "reference": "Förbered ett redigerbart krav och öppna det i separata sessioner för samtidig redigering.",
  "outcomes": [
    "Formuläret förklarar granskningsbegränsningen och sparandet förblir blockerat. Kopieringen innehåller de osparade värdena och bekräftas utan att formuläret töms. Valda kategorier, typer, kravområden, prioriteter, kvalitetsegenskaper, normreferenser och kravpaket kopieras med läsbara namn och identifierare. Misslyckad kopiering visar ett fel och kan upprepas. Avbruten kassering behåller redigeringen. Arkiverad status och förlorad redigeringsbehörighet skyddas på samma sätt."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/edit-reconciliation.spec.ts",
      "title": "chromium > Requirement edit reconciliation > COL-10: archived blocks saving while unsaved values can be copied and retained",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Sparandet blockeras medan osparade värden går att behålla och kopiera."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/edit-reconciliation.spec.ts",
      "title": "chromium > Requirement edit reconciliation > COL-10: permission blocks saving while unsaved values can be copied and retained",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Sparandet blockeras medan osparade värden går att behålla och kopiera."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Sparandet blockeras medan osparade värden går att
  behålla och kopiera.
  [edit-reconciliation.spec.ts](../../tests/integration/requirements/edit-reconciliation.spec.ts)
  ”chromium > Requirement edit reconciliation > COL-10: archived blocks saving
  while unsaved values can be copied and retained”.
- Utveckling · användarflöde. Sparandet blockeras medan osparade värden går att
  behålla och kopiera.
  [edit-reconciliation.spec.ts](../../tests/integration/requirements/edit-reconciliation.spec.ts)
  ”chromium > Requirement edit reconciliation > COL-10: permission blocks saving
  while unsaved values can be copied and retained”.

**Steg:**

1. En medförfattare redigerar ett utkast.
1. En annan behörig person skickar det till Granskning.
1. Den första försöker spara och jämför med senaste.
1. Använd Kopiera osparat arbete.
1. Välj Visa senaste och avbryt kasseringen.

**Förväntat resultat:**

- Formuläret förklarar granskningsbegränsningen och
  sparandet förblir blockerat. Kopieringen innehåller de osparade värdena och
  bekräftas utan att formuläret töms. Valda kategorier, typer, kravområden,
  prioriteter, kvalitetsegenskaper, normreferenser och kravpaket kopieras med
  läsbara namn och identifierare. Misslyckad kopiering visar ett fel och
  kan upprepas. Avbruten kassering behåller redigeringen. Arkiverad status och
  förlorad redigeringsbehörighet skyddas på samma sätt.

<a id="col-11"></a>

### COL-11: avbruten navigering och omladdning bevarar redigeringen

**Syfte:** Behåll inmatningen när redigeraren avbryter ett sidbyte.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Förbered ett redigerbart krav och öppna det i separata
sessioner för samtidig redigering.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Utan föregående historikpost ligger
arbetet kvar i redigeraren.
[edit-reconciliation.spec.ts](../../tests/integration/requirements/edit-reconciliation.spec.ts)
”chromium > Requirement edit reconciliation > COL-11: an editor at the first
history entry keeps unsaved work when Back has no destination”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/edit-reconciliation.spec.ts",
    "title": "chromium > Requirement edit reconciliation > COL-11: an editor at the first history entry keeps unsaved work when Back has no destination",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Utan föregående historikpost ligger arbetet kvar i redigeraren."
  },
  "reference": "Förbered ett redigerbart krav och öppna det i separata sessioner för samtidig redigering.",
  "outcomes": [
    "Varje avbruten åtgärd behåller formuläret och den osparade texten. Bekräftad kassering tillåter navigering till den valda historikposten. Om redigeraren är den enda historikposten i en ny flik ska Bakåt och formulärets Avbryt behålla arbetet utan att skapa extra historikposter."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/edit-reconciliation.spec.ts",
      "title": "chromium > Requirement edit reconciliation > COL-11: language changes preserve editor context after confirmation",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Bekräftat språkbyte behåller redigeringens sammanhang."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/edit-reconciliation.spec.ts",
      "title": "chromium > Requirement edit reconciliation > COL-11: declined navigation, browser Back and reload preserve the live editor",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Nekad navigering, Bakåt och omladdning bevarar den öppna redigeraren."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Bekräftat språkbyte behåller redigeringens
  sammanhang.
  [edit-reconciliation.spec.ts](../../tests/integration/requirements/edit-reconciliation.spec.ts)
  ”chromium > Requirement edit reconciliation > COL-11: language changes
  preserve editor context after confirmation”.
- Utveckling · användarflöde. Nekad navigering, Bakåt och omladdning bevarar den
  öppna redigeraren.
  [edit-reconciliation.spec.ts](../../tests/integration/requirements/edit-reconciliation.spec.ts)
  ”chromium > Requirement edit reconciliation > COL-11: declined navigation,
  browser Back and reload preserve the live editor”.

**Steg:**

1. Öppna ett krav från kravdetaljen och ändra Kravtext.
1. Klicka på Kravunderlag i huvudnavigationen och avbryt kasseringen.
1. Försök byta språk och avbryt kasseringen.
1. Försök sedan gå bakåt i webbläsaren och avbryt.
1. Välj också en tidigare sida direkt i historikmenyn för att hoppa över en
   mellanliggande sida och avbryt.
1. Försök ladda om sidan och avbryt webbläsarens bekräftelse.
1. Välj slutligen den tidigare sidan och bekräfta kasseringen.
1. Öppna redigeringen igen, gör en ändring och upprepa med formulärets Avbryt.

**Förväntat resultat:**

- Varje avbruten åtgärd behåller formuläret och den
  osparade texten. Bekräftad kassering tillåter navigering till den valda
  historikposten. Om redigeraren är den enda historikposten i en ny flik ska
  Bakåt och formulärets Avbryt behålla arbetet utan att skapa extra
  historikposter.

Öppna även redigeringssidan för `INT0001` med `?view=review#notes` sist i
adressen. Ändra kravtexten. Byt till engelska och avbryt kasseringen.
Kontrollera att svenska, adressen och texten finns kvar. Byt språk igen och
bekräfta kasseringen. Den engelska redigeringssidan visar den sparade texten
för samma krav och adressen slutar fortfarande med `?view=review#notes`.
Kontrollera efter varje val att värdet för `locale` i webbläsarens lokala
lagring motsvarar sidans språk.

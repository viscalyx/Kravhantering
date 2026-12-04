<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för navigering

Öppna navigationen, flytta fokus och skilj öppna poster åt i webbläsarens
flikar.

Anteckna commit, webbläsare och resultat för varje provad variant.

## Konfigurerade användare

Ada är administratör, Petra ansvarar för testunderlaget och Noah saknar
tilldelning till det.
Se [testkonton och roller](./forberedelser.md#konfigurerade-användare).

## Allmän förberedelse

1. Följ [den gemensamma förberedelsen](./forberedelser.md#allmän-förberedelse).
2. Använd Ada för navigationen. Förbered även Noah och Petra för att prova
   fliktitlar med olika läsrätt.
3. Efter provet, följ [anvisningarna för återställning](./forberedelser.md#efter-provet).

## Testfall

<a id="nav-01"></a>

### NAV-01: global sidonavigering kan öppnas och stängas

**Syfte:** Kontrollera global navigation och tangentbordsvägen direkt till
sidans huvudinnehåll.

**Användare:** `ada.admin`.

**Förutsättningar:** Inloggad session med färdigladdad sida och utan öppen
dialog. Upprepa tangentbordsstegen på svenska och engelska, med ljust och
mörkt tema, i både skrivbords- och mobilvy.

**Kräver mänsklig observation:** Öppna hjälpen och mobilmenyn med skärmläsaren
på. Försök läsa innehållet bakom dem. Endast den öppna dialogens innehåll ska
gå att nå.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "screen-reader",
    "observation": "Öppna hjälpen och mobilmenyn med skärmläsaren på. Försök läsa innehållet bakom dem. Endast den öppna dialogens innehåll ska gå att nå."
  },
  "reference": "Inloggad session med färdigladdad sida och utan öppen dialog. Upprepa tangentbordsstegen på svenska och engelska, med ljust och mörkt tema, i både skrivbords- och mobilvy.",
  "outcomes": [
    "Första Tab visar genvägslänken före navigationen. Länken och dess fokusmarkering är läsbara i båda teman och vyerna.",
    "Enter flyttar fokus till huvudinnehållet. Nästa Tab går till en kontroll i sidans innehåll, även efter byte till kravunderlag. Huvudinnehållets fokusmål blir inget extra stopp vid vanlig tabbnavigering.",
    "Efter ett klick i innehållet fortsätter Tab från den platsen utan att börja om vid innehållets första kontroll.",
    "Fokus stannar i hjälpdialogen och återgår till Hjälp efter Escape. Bakgrunden kan inte nås med tangentbord eller skärmläsare medan hjälpen eller sidolådan är öppen.",
    "Fokus stannar i sidolådan när den är öppen. Escape och stängningsknappen återför fokus till öppningsknappen. Genvägslänken kan nås igen efteråt.",
    "Sidonavigeringen öppnas och stängs med respektive kontroll. Kravbibliotekets liståtgärder kan användas även efter växling av navigation, ändring av fönstret och rullning.",
    "Vid byte till skrivbordsläge stängs mobilmenyn och sidans kontroller och rullning fungerar."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen.",
      "caseId": "NAV-08"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen.",
      "caseId": "NAV-09"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Genvägslänken får tangentbordsfokus och flyttar fokus till den öppna sidans huvudinnehåll. Svenska och engelska provas i ljus och mörk dator- och mobilvy.",
      "caseId": "NAV-25"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Global navigation > NAV-01: global side navigation and mobile drawer open and close",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Sidomenyn öppnas och stängs. Mobilmenyn lämnar tillbaka fokus."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/mobile-smoke.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Mobilmenyn leder till kravbiblioteket.",
      "caseId": "AUTH-18"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-08: list workspace grows with the viewport and keeps actions
  beside the table”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-09: list workspaces stay accessible beside expanded and
  collapsed navigation”.
- Utveckling · användarflöde. Genvägslänken får tangentbordsfokus och flyttar
  fokus till den öppna sidans huvudinnehåll. Svenska och engelska provas i
  ljus och mörk dator- och mobilvy.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-25: skip link moves keyboard focus into the current page”.
- Utveckling · användarflöde. Sidomenyn öppnas och stängs. Mobilmenyn lämnar
  tillbaka fokus.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Global navigation > NAV-01: global side navigation and mobile
  drawer open and close”.
- Utveckling · användarflöde. Mobilmenyn leder till kravbiblioteket.
  [mobile-smoke.spec.ts](../../tests/integration/navigation/mobile-smoke.spec.ts)
  ”chromium > AUTH-18: mobile sign-in, navigation, and requirements-library
  access”.

**Steg:**

1. Öppna `/sv/requirements` eller `/en/requirements` i en ny flik. Vänta tills
   listans kontroller är tillgängliga och tryck Tab utan att först klicka på
   sidan.
1. Kontrollera att länken **Hoppa till huvudinnehållet** respektive
   **Skip to main content** får fokus och blir synlig. Tryck Enter och sedan
   Tab.
1. Klicka på texten **Inget kravpaketsfilter aktivt** respektive
   **No requirements package filter active**. Paketväljaren visas. Tryck Tab
   och kontrollera att dess första paket får fokus. Stäng med Escape.
1. Gå till **Kravunderlag** via navigationen utan att ladda om hela sidan.
   Använd Skift+Tab för att nå genvägslänken igen. Tryck Enter och sedan Tab.
1. Expandera och fäll ihop sidonavigeringen. Växla mellan kravbibliotek,
   kravunderlag, förvaltningsflikar, referensdata, administrationslistor,
   inställningar och identitet. Använd listans åtgärder efter
   navigationsväxling och rullning.
1. Öppna Hjälp med Enter, gå runt med Tab och Skift+Tab och stäng med Escape.
1. Öppna sidolådan i mobilvy. Från **Stäng meny**, tryck Skift+Tab och sedan
   Tab. Stäng med Escape och kontrollera att **Öppna meny** får fokus.
1. Tryck Skift+Tab för att nå genvägslänken, sedan Tab och Enter för att
   öppna menyn igen. Stäng med **Stäng meny**.
1. Öppna mobilmenyn och bredda fönstret till skrivbordsläge med menyn öppen.

**Förväntat resultat:**

- Första Tab visar genvägslänken före navigationen. Länken och dess
  fokusmarkering är läsbara i båda teman och vyerna.
- Enter flyttar fokus till huvudinnehållet. Nästa Tab går till en kontroll
  i sidans innehåll, även efter byte till kravunderlag. Huvudinnehållets
  fokusmål blir inget extra stopp vid vanlig tabbnavigering.
- Efter ett klick i innehållet fortsätter Tab från den platsen utan att
  börja om vid innehållets första kontroll.
- Fokus stannar i hjälpdialogen och återgår till Hjälp efter Escape.
  Bakgrunden kan inte nås med tangentbord eller skärmläsare medan hjälpen
  eller sidolådan är öppen.
- Fokus stannar i sidolådan när den är öppen. Escape och stängningsknappen
  återför fokus till öppningsknappen. Genvägslänken kan nås igen efteråt.
- Sidonavigeringen öppnas och stängs med respektive kontroll.
  Kravbibliotekets liståtgärder kan användas även efter växling av navigation,
  ändring av fönstret och rullning.
- Vid byte till skrivbordsläge stängs mobilmenyn och sidans kontroller och
  rullning fungerar.

<a id="nav-02"></a>

### NAV-02: Känn igen krav och valda versioner på webbläsarfliken

**Syfte:** Skilj två öppna krav och två versioner av samma krav åt med hjälp
av flikarnas namn.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd seedade poster. Upprepa med språkprefixen `/sv`
och `/en`.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Fliktiteln visar rätt krav och vald version.
Testet provar fliktitlar på svenska och engelska.
[global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
”chromium > NAV-02: tabs identify requirements and selected versions”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/navigation/global-navigation.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Fliktiteln visar rätt krav och vald version. Testet provar fliktitlar på svenska och engelska.",
    "caseId": "NAV-02"
  },
  "reference": "Använd seedade poster. Upprepa med språkprefixen `/sv` och `/en`.",
  "outcomes": [
    "Fliktiteln börjar med rätt krav-ID. För en vald version visar den även versionsnumret efter flikbyte och omladdning.",
    "Sidnamnet avslutas med `| Kravhantering` på svenska och `| Requirements Management` på engelska."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

De delar som har egna fall beskrivs i [NAV-03](#nav-03), [NAV-04](#nav-04),
[NAV-05](#nav-05), [NAV-06](#nav-06), [NAV-33](#nav-33) och
[AUTHZ-04](./behorighet.md#authz-04).

**Steg:**

1. Logga in som `ada.admin`. Öppna `/sv/krav/ANV0001` och `/sv/krav/ANV0002` i
   varsin flik. Kontrollera titlarna efter omdirigering.
1. Öppna `/sv/requirements/INT0001/1` i två flikar. Välj version 2 i
   versionshistoriken i den ena. Jämför titlarna och ladda om fliken.
1. Upprepa med engelska adresser som börjar med `/en/`.

**Förväntat resultat:**

- Fliktiteln börjar med rätt krav-ID. För en vald version visar den även
  versionsnumret efter flikbyte och omladdning.
- Sidnamnet avslutas med `| Kravhantering` på svenska och
  `| Requirements Management` på engelska.

<a id="nav-03"></a>

### NAV-03: Visa tidigare publicerad kravversion när ett utkast finns

**Syfte:** Visa tidigare publicerad kravversion när ett utkast finns.

**Användare:** `noah.noroles`, `olle.areaowner`, `cora.coauthor`, `ada.admin`
och `rita.reviewer`.

**Förutsättningar:** Skapa ett tillfälligt krav i Olles och Coras område.
Publicera version 1. Skapa version 2 med annan kravtext och
verifieringsuppgifter och låt den ha status Utkast.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Fliktiteln för den synliga versionen följer
läsarens åtkomst.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > NAV-03: version controls enforce access during draft”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "caseId": "NAV-03",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Fliktiteln för den synliga versionen följer läsarens åtkomst."
  },
  "reference": "Skapa ett tillfälligt krav i Olles och Coras område. Publicera version 1. Skapa version 2 med annan kravtext och verifieringsuppgifter och låt den ha status Utkast.",
  "outcomes": [
    "Läsaren ser version 1 och dess text. En direktlänk till version 2 läcker inga uppgifter. Den kravområdesansvariga, medförfattaren, administratören och granskaren kan öppna version 2 med status Utkast."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravet som Noah. Använd versionsväljaren för att öppna **v1
   Publicerad**. Läs versionsnummer och kravtext.
1. Öppna en direktlänk till version 2 i samma session. Kontrollera att den nya
   versionens text och verifieringsuppgifter saknas.
1. Logga in i separata sessioner som Olle, Cora, Ada och Rita. Öppna version
   1. Välj version 2 i historiken och läs den ändrade texten och
   verifieringsuppgifterna.

**Förväntat resultat:**

- Läsaren ser version 1 och dess text. En direktlänk till version 2 läcker
  inga uppgifter. Den kravområdesansvariga, medförfattaren, administratören och
  granskaren kan öppna version 2 med status Utkast.

<a id="nav-04"></a>

### NAV-04: Visa publicerad kravversion medan nästa granskas

**Syfte:** Visa publicerad kravversion medan nästa granskas.

**Användare:** `noah.noroles`, `olle.areaowner`, `cora.coauthor`, `ada.admin`
och `rita.reviewer`.

**Förutsättningar:** Skapa ett tillfälligt krav i Olles och Coras område.
Publicera version 1. Skapa version 2 med annan kravtext och
verifieringsuppgifter och låt den ha status Granskning.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Fliktiteln för den synliga versionen följer
läsarens åtkomst.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > NAV-04: version controls enforce access during review”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "caseId": "NAV-04",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Fliktiteln för den synliga versionen följer läsarens åtkomst."
  },
  "reference": "Skapa ett tillfälligt krav i Olles och Coras område. Publicera version 1. Skapa version 2 med annan kravtext och verifieringsuppgifter och låt den ha status Granskning.",
  "outcomes": [
    "Läsaren ser version 1 och dess text. En direktlänk till version 2 läcker inga uppgifter. Den kravområdesansvariga, medförfattaren, administratören och granskaren kan öppna version 2 med status Granskning."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravet som Noah. Använd versionsväljaren för att öppna **v1
   Publicerad**. Läs versionsnummer och kravtext.
1. Öppna en direktlänk till version 2 i samma session. Kontrollera att den nya
   versionens text och verifieringsuppgifter saknas.
1. Logga in i separata sessioner som Olle, Cora, Ada och Rita. Öppna version
   1. Välj version 2 i historiken och läs den ändrade texten och
   verifieringsuppgifterna.

**Förväntat resultat:**

- Läsaren ser version 1 och dess text. En direktlänk till version 2 läcker
  inga uppgifter. Den kravområdesansvariga, medförfattaren, administratören och
  granskaren kan öppna version 2 med status Granskning.

<a id="nav-05"></a>

### NAV-05: visa rätt fliktitel efter publicering och borttaget utkast

**Syfte:** visa rätt fliktitel efter publicering och borttaget utkast.

**Användare:** `noah.noroles` och `ada.admin`.

**Förutsättningar:** Förbered ett tillfälligt krav där version 2 har
publicerats och ersatt version 1.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Versionsval och fliktitel följer den publicerade
efterföljaren och ändras när ett utkast tas bort.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > NAV-05: version controls follow the published successor and draft
deletion”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "caseId": "NAV-05",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Versionsval och fliktitel följer den publicerade efterföljaren och ändras när ett utkast tas bort."
  },
  "reference": "Förbered ett tillfälligt krav där version 2 har publicerats och ersatt version 1.",
  "outcomes": [
    "Läsaren ser bara efterföljarens publicerade innehåll. Länkar till äldre eller saknade versioner visar samma tillåtna version. När utkastet tas bort blir fliktiteln ”Kravbibliotek | Kravhantering”."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna det tillfälliga kravet som Noah och välj **v2 Publicerad**.
   Kontrollera texten och att version 1 saknas i väljaren.
1. Öppna direktlänkar till version 1 och version 99. Läs vilket innehåll båda
   länkarna visar.
1. Logga in som Ada och skapa ett utkast till version 3. Öppna versionslänken,
   läs fliktiteln, välj **Ta bort** och bekräfta. Läs fliktiteln igen.

**Förväntat resultat:**

- Läsaren ser bara efterföljarens publicerade innehåll. Länkar till äldre
  eller saknade versioner visar samma tillåtna version. När utkastet tas bort
  blir fliktiteln ”Kravbibliotek | Kravhantering”.

<a id="nav-06"></a>

### NAV-06: Visa allmän fliktitel för poster som inte går att läsa

**Syfte:** Visa allmän fliktitel för poster som inte går att läsa.

**Användare:** `noah.noroles`.

**Förutsättningar:** Följ områdets förberedelse och använd tillfälliga
testdata för ändringar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Otillgängliga poster ger en allmän fliktitel som
skyddar postens identitet. Testet provar fliktitlar på svenska och engelska.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > NAV-06: unavailable records have generic tab titles in both
languages”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "caseId": "NAV-06",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Otillgängliga poster ger en allmän fliktitel som skyddar postens identitet. Testet provar fliktitlar på svenska och engelska."
  },
  "reference": "Följ områdets förberedelse och använd tillfälliga testdata för ändringar.",
  "outcomes": [
    "Version 1 av det offentliga kravet har ID och version i fliktiteln. Otillgängliga och obefintliga krav och kravunderlag har bara respektive biblioteks- eller listrubrik på valt språk."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som Noah och öppna `/sv/requirements/INT0001/1`. Läs webbläsarens
   fliktitel.
1. Öppna version 2 och 99 av samma krav. Öppna även `ANV0001` och ett
   obefintligt krav. Jämför titlarna.
1. Öppna det otillgängliga kravunderlaget `AUTHZ-SPEC-2026` och ett
   obefintligt kravunderlag. Jämför titlarna.
1. Upprepa via de engelska adresserna, som börjar med `/en/`.

**Förväntat resultat:**

- Version 1 av det offentliga kravet har ID och version i fliktiteln.
  Otillgängliga och obefintliga krav och kravunderlag har bara respektive
  biblioteks- eller listrubrik på valt språk.

<a id="nav-09"></a>

### NAV-09: Behåll listorna synliga när sidomenyn öppnas

**Syfte:** Behåll listorna synliga när sidomenyn öppnas.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett datorfönster som kan visas i 1 440 och 1 920
pixlars bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Användaren kan öppna listytorna och växla
navigationens läge. Testet mäter även listans placering vid varje bredd.
[global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
”chromium > NAV-09: list workspaces stay accessible beside expanded and
collapsed navigation”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/navigation/global-navigation.spec.ts",
    "caseId": "NAV-09",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Användaren kan öppna listytorna och växla navigationens läge. Testet mäter även listans placering vid varje bredd."
  },
  "reference": "Använd ett datorfönster som kan visas i 1 440 och 1 920 pixlars bredd.",
  "outcomes": [
    "Listans innehåll börjar till höger om menyn i båda lägena. På sidor med verktyg bredvid listan syns även verktygen i fönstret."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna listan med kravunderlag. Fäll ut och fäll ihop sidomenyn vid båda
   bredderna.
1. Upprepa för kravförvaltningens paket, normer, urvalsfrågor och RFI. Prova
   också listorna med referensdata och flikarna för inställningar, identitet,
   taxonomi och åtgärdslogg i Admincenter.

**Förväntat resultat:**

- Listans innehåll börjar till höger om menyn i båda lägena. På sidor med
  verktyg bredvid listan syns även verktygen i fönstret.

<a id="nav-25"></a>

### NAV-25: Hoppa till huvudinnehållet med tangentbordet

**Syfte:** Hoppa till huvudinnehållet med tangentbordet.

**Användare:** `ada.admin`.

**Förutsättningar:** Öppna kravbiblioteket på svenska. Prova även engelska,
ljust och mörkt tema samt dator- och mobilbredd med tangentbord.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Genvägslänken får tangentbordsfokus och flyttar
fokus till den öppna sidans huvudinnehåll. Svenska och engelska provas i ljus
och mörk dator- och mobilvy.
[global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
”chromium > NAV-25: skip link moves keyboard focus into the current page”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/navigation/global-navigation.spec.ts",
    "caseId": "NAV-25",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Genvägslänken får tangentbordsfokus och flyttar fokus till den öppna sidans huvudinnehåll. Svenska och engelska provas i ljus och mörk dator- och mobilvy."
  },
  "reference": "Öppna kravbiblioteket på svenska. Prova även engelska, ljust och mörkt tema samt dator- och mobilbredd med tangentbord.",
  "outcomes": [
    "Första trycket på Tab visar länken. Enter flyttar fokus till sidans huvudinnehåll och nästa tryck på Tab går vidare bland kontrollerna där."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Tryck Tab direkt efter att sidan öppnats. Läs länken **Hoppa till
   huvudinnehållet** eller **Skip to main content** och tryck Enter.
1. Tryck Tab igen. Följ sedan en länk till en annan sida och prova genvägen
   där.

**Förväntat resultat:**

- Första trycket på Tab visar länken. Enter flyttar fokus till sidans
  huvudinnehåll och nästa tryck på Tab går vidare bland kontrollerna där.

<a id="nav-33"></a>

### NAV-33: Känn igen öppna kravunderlag på webbläsarflikarna

**Syfte:** Känn igen öppna kravunderlag på webbläsarflikarna.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd testdata med kravunderlagen AUTHZ-SPEC-2026 och
DRIFT-FORV-BAS.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Fliktiteln identifierar rätt kravunderlag efter
omdirigeringen. Testet provar titlarna i flikarna på svenska och engelska.
[global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
”chromium > NAV-33: tabs identify specifications after canonical redirects”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/navigation/global-navigation.spec.ts",
    "caseId": "NAV-33",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Fliktiteln identifierar rätt kravunderlag efter omdirigeringen. Testet provar titlarna i flikarna på svenska och engelska."
  },
  "reference": "Använd testdata med kravunderlagen AUTHZ-SPEC-2026 och DRIFT-FORV-BAS.",
  "outcomes": [
    "Varje flik visar rätt kravunderlagskod och sidnamn på valt språk. Adressen innehåller underlagets numeriska ID."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna `/sv/specifications/AUTHZ-SPEC-2026` och
   `/sv/specifications/DRIFT-FORV-BAS` i var sin flik. Läs flikarnas namn och
   adresser.
1. Byt från `/sv/` till `/en/` i båda startadresserna och jämför igen.

**Förväntat resultat:**

- Varje flik visar rätt kravunderlagskod och sidnamn på valt språk. Adressen
  innehåller underlagets numeriska ID.

<a id="nav-08"></a>

### NAV-08: Behåll tabellens verktyg inom räckhåll när fönstret blir bredare

**Syfte:** Behåll tabellens verktyg inom räckhåll när fönstret blir bredare.

**Användare:** `ada.admin`.

**Förutsättningar:** Öppna kravbiblioteket i ett fönster som kan visas i 1 440
och 1 920 pixlars bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Kolumnväljaren kan öppnas efter rullning. Testet
mäter även arbetsytans bredd och åtgärdernas placering.
[global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
”chromium > NAV-08: list workspace grows with the viewport and keeps actions
beside the table”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/navigation/global-navigation.spec.ts",
    "caseId": "NAV-08",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Kolumnväljaren kan öppnas efter rullning. Testet mäter även arbetsytans bredd och åtgärdernas placering."
  },
  "reference": "Öppna kravbiblioteket i ett fönster som kan visas i 1 440 och 1 920 pixlars bredd.",
  "outcomes": [
    "Kravtexten får mer plats när fönstret blir bredare. Verktygen ligger kvar till höger om tabellen och kolumnväljaren går att öppna efter rullning."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Visa först den smalare bredden. Fäll ut och fäll ihop sidomenyn. Lägg märke
   till kravtextens bredd.
1. Gör samma sak i det bredare fönstret. Rulla ned, öppna kolumnväljaren och
   stäng den med Escape.

**Förväntat resultat:**

- Kravtexten får mer plats när fönstret blir bredare. Verktygen ligger kvar
  till höger om tabellen och kolumnväljaren går att öppna efter rullning.

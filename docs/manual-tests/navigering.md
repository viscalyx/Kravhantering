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
      "title": "chromium > NAV-01: list workspace grows with the viewport and keeps actions beside the table",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/specifications uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/requirements/stewardship?tab=packages uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/requirements/stewardship?tab=norms uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/requirements/stewardship?tab=questions uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/requirements/stewardship?tab=information-requests uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/requirement-areas uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/requirement-types uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/priority-levels uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/quality-characteristics uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/requirement-categories uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/specification-item-statuses uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/admin uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/admin?tab=settings uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/admin?tab=identity uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/admin?tab=taxonomy uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > NAV-01: /sv/admin?tab=actionAuditLog uses the workspace beside navigation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Webbläsaren mäter hur arbetsytan och dess kontroller ryms bredvid navigationen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Skip navigation: sv, desktop, light > NAV-01: skip link moves keyboard focus into the current page",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Genvägslänken får tangentbordsfokus och flyttar fokus till den öppna sidans huvudinnehåll."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Skip navigation: sv, desktop, dark > NAV-01: skip link moves keyboard focus into the current page",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Genvägslänken får tangentbordsfokus och flyttar fokus till den öppna sidans huvudinnehåll."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Skip navigation: sv, mobile, light > NAV-01: skip link moves keyboard focus into the current page",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Genvägslänken får tangentbordsfokus och flyttar fokus till den öppna sidans huvudinnehåll."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Skip navigation: sv, mobile, dark > NAV-01: skip link moves keyboard focus into the current page",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Genvägslänken får tangentbordsfokus och flyttar fokus till den öppna sidans huvudinnehåll."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Skip navigation: en, desktop, light > NAV-01: skip link moves keyboard focus into the current page",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Genvägslänken får tangentbordsfokus och flyttar fokus till den öppna sidans huvudinnehåll."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Skip navigation: en, desktop, dark > NAV-01: skip link moves keyboard focus into the current page",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Genvägslänken får tangentbordsfokus och flyttar fokus till den öppna sidans huvudinnehåll."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Skip navigation: en, mobile, light > NAV-01: skip link moves keyboard focus into the current page",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Genvägslänken får tangentbordsfokus och flyttar fokus till den öppna sidans huvudinnehåll."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Skip navigation: en, mobile, dark > NAV-01: skip link moves keyboard focus into the current page",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Genvägslänken får tangentbordsfokus och flyttar fokus till den öppna sidans huvudinnehåll."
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
      "title": "chromium > AUTH-01/NAV-01/REQ-01: mobile sign-in, navigation, and requirements-library access",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Mobilmenyn leder till kravbiblioteket."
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
  ”chromium > NAV-01: list workspace grows with the viewport and keeps actions
  beside the table”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/specifications uses the workspace beside navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/requirements/stewardship?tab=packages uses the
  workspace beside navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/requirements/stewardship?tab=norms uses the workspace
  beside navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/requirements/stewardship?tab=questions uses the
  workspace beside navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/requirements/stewardship?tab=information-requests uses
  the workspace beside navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/requirement-areas uses the workspace beside
  navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/requirement-types uses the workspace beside
  navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/priority-levels uses the workspace beside navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/quality-characteristics uses the workspace beside
  navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/requirement-categories uses the workspace beside
  navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/specification-item-statuses uses the workspace beside
  navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/admin uses the workspace beside navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/admin?tab=settings uses the workspace beside
  navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/admin?tab=identity uses the workspace beside
  navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/admin?tab=taxonomy uses the workspace beside
  navigation”.
- Utveckling · teknisk kontroll. Webbläsaren mäter hur arbetsytan och dess
  kontroller ryms bredvid navigationen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > NAV-01: /sv/admin?tab=actionAuditLog uses the workspace beside
  navigation”.
- Utveckling · användarflöde. Genvägslänken får tangentbordsfokus och flyttar
  fokus till den öppna sidans huvudinnehåll.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Skip navigation: sv, desktop, light > NAV-01: skip link moves
  keyboard focus into the current page”.
- Utveckling · användarflöde. Genvägslänken får tangentbordsfokus och flyttar
  fokus till den öppna sidans huvudinnehåll.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Skip navigation: sv, desktop, dark > NAV-01: skip link moves
  keyboard focus into the current page”.
- Utveckling · användarflöde. Genvägslänken får tangentbordsfokus och flyttar
  fokus till den öppna sidans huvudinnehåll.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Skip navigation: sv, mobile, light > NAV-01: skip link moves
  keyboard focus into the current page”.
- Utveckling · användarflöde. Genvägslänken får tangentbordsfokus och flyttar
  fokus till den öppna sidans huvudinnehåll.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Skip navigation: sv, mobile, dark > NAV-01: skip link moves
  keyboard focus into the current page”.
- Utveckling · användarflöde. Genvägslänken får tangentbordsfokus och flyttar
  fokus till den öppna sidans huvudinnehåll.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Skip navigation: en, desktop, light > NAV-01: skip link moves
  keyboard focus into the current page”.
- Utveckling · användarflöde. Genvägslänken får tangentbordsfokus och flyttar
  fokus till den öppna sidans huvudinnehåll.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Skip navigation: en, desktop, dark > NAV-01: skip link moves
  keyboard focus into the current page”.
- Utveckling · användarflöde. Genvägslänken får tangentbordsfokus och flyttar
  fokus till den öppna sidans huvudinnehåll.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Skip navigation: en, mobile, light > NAV-01: skip link moves
  keyboard focus into the current page”.
- Utveckling · användarflöde. Genvägslänken får tangentbordsfokus och flyttar
  fokus till den öppna sidans huvudinnehåll.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Skip navigation: en, mobile, dark > NAV-01: skip link moves
  keyboard focus into the current page”.
- Utveckling · användarflöde. Sidomenyn öppnas och stängs. Mobilmenyn lämnar
  tillbaka fokus.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Global navigation > NAV-01: global side navigation and mobile
  drawer open and close”.
- Utveckling · användarflöde. Mobilmenyn leder till kravbiblioteket.
  [mobile-smoke.spec.ts](../../tests/integration/navigation/mobile-smoke.spec.ts)
  ”chromium > AUTH-01/NAV-01/REQ-01: mobile sign-in, navigation, and
  requirements-library access”.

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

### NAV-02: fliktitlar för enskilda poster

**Syfte:** Skilj öppna krav, kravversioner och kravunderlag åt med hjälp av
webbläsarens fliktitel.

**Användare:** `ada.admin`, `noah.noroles` och `petra.specresp`.

**Förutsättningar:** Använd seedade poster. Upprepa med språkprefixen `/sv`
och `/en`.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Fliktiteln för den synliga versionen
följer läsarens åtkomst.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > NAV-02/AUTHZ-01: version controls enforce access during draft”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "title": "chromium > NAV-02/AUTHZ-01: version controls enforce access during draft",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Fliktiteln för den synliga versionen följer läsarens åtkomst."
  },
  "reference": "Använd seedade poster. Upprepa med språkprefixen `/sv` och `/en`.",
  "outcomes": [
    "För läsbara poster börjar titeln med Krav-ID eller Kravunderlagskod. Versionslänkarna visar rätt versionsnummer även efter flikbyte och omladdning. Titeln avslutas en gång med `| Kravhantering` på svenska och `| Requirements Management` på engelska.",
    "För saknade, nekade eller omatchade poster visas bara områdets titel och applikationsnamnet. På svenska är områdestitlarna **Kravbibliotek** och **Kravunderlag**, på engelska **Requirements Library** och **Requirements specifications**."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > NAV-02/AUTHZ-01: version controls enforce access during review",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Fliktiteln för den synliga versionen följer läsarens åtkomst."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > NAV-02/AUTHZ-01: version controls follow the published successor and draft deletion",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Versionsval och fliktitel följer den publicerade efterföljaren och ändras när ett utkast tas bort."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > Browser title access in sv > NAV-02/AUTHZ-01: unavailable records have generic tab titles",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Otillgängliga poster ger en allmän fliktitel som skyddar postens identitet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > Browser title access in en > NAV-02/AUTHZ-01: unavailable records have generic tab titles",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Otillgängliga poster ger en allmän fliktitel som skyddar postens identitet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/04-specification-responsible.spec.ts",
      "title": "chromium > NAV-02/AUTHZ-04/AUTH-10/AUTH-11: specification responsible users can manage assignments",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter byte av ansvarig avslöjar titeln inte innehållet för den tidigare ansvarige."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Browser titles in sv > NAV-02: tabs identify requirements and selected versions",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Fliktiteln visar rätt krav och vald version."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Browser titles in sv > NAV-02: tabs identify specifications after canonical redirects",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Fliktiteln identifierar rätt kravunderlag efter omdirigeringen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Browser titles in en > NAV-02: tabs identify requirements and selected versions",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Fliktiteln visar rätt krav och vald version."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/global-navigation.spec.ts",
      "title": "chromium > Browser titles in en > NAV-02: tabs identify specifications after canonical redirects",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Fliktiteln identifierar rätt kravunderlag efter omdirigeringen."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Fliktiteln för den synliga versionen följer
  läsarens åtkomst.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > NAV-02/AUTHZ-01: version controls enforce access during review”.
- Utveckling · användarflöde. Versionsval och fliktitel följer den publicerade
  efterföljaren och ändras när ett utkast tas bort.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > NAV-02/AUTHZ-01: version controls follow the published successor
  and draft deletion”.
- Utveckling · användarflöde. Otillgängliga poster ger en allmän fliktitel som
  skyddar postens identitet.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > Browser title access in sv > NAV-02/AUTHZ-01: unavailable records
  have generic tab titles”.
- Utveckling · användarflöde. Otillgängliga poster ger en allmän fliktitel som
  skyddar postens identitet.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > Browser title access in en > NAV-02/AUTHZ-01: unavailable records
  have generic tab titles”.
- Utveckling · användarflöde. Efter byte av ansvarig avslöjar titeln inte
  innehållet för den tidigare ansvarige.
  [04-specification-responsible.spec.ts](../../tests/integration/authorization/04-specification-responsible.spec.ts)
  ”chromium > NAV-02/AUTHZ-04/AUTH-10/AUTH-11: specification responsible users
  can manage assignments”.
- Utveckling · användarflöde. Fliktiteln visar rätt krav och vald version.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Browser titles in sv > NAV-02: tabs identify requirements and
  selected versions”.
- Utveckling · användarflöde. Fliktiteln identifierar rätt kravunderlag efter
  omdirigeringen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Browser titles in sv > NAV-02: tabs identify specifications after
  canonical redirects”.
- Utveckling · användarflöde. Fliktiteln visar rätt krav och vald version.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Browser titles in en > NAV-02: tabs identify requirements and
  selected versions”.
- Utveckling · användarflöde. Fliktiteln identifierar rätt kravunderlag efter
  omdirigeringen.
  [global-navigation.spec.ts](../../tests/integration/navigation/global-navigation.spec.ts)
  ”chromium > Browser titles in en > NAV-02: tabs identify specifications after
  canonical redirects”.

**Steg:**

1. Logga in som `ada.admin`. Öppna `/sv/krav/ANV0001` och
   `/sv/krav/ANV0002` i varsin flik. Kontrollera titlarna efter omdirigering.
1. Öppna `/sv/requirements/INT0001/1` i två flikar. Välj version 2 i
   versionshistoriken i den ena. Jämför titlarna och ladda om fliken.
1. Öppna `/sv/specifications/AUTHZ-SPEC-2026` och
   `/sv/specifications/DRIFT-FORV-BAS`. Jämför titlarna efter omdirigering
   till de numeriska adresserna.
1. Logga in som `noah.noroles`. Öppna publicerad version 1 av `INT0001`,
   sedan utkastet på `/sv/requirements/INT0001/2`, version 99 samt
   `/sv/requirements/INT0001/1?versionId=2`. Öppna även kravet `ANV0001`,
   kravunderlaget `AUTHZ-SPEC-2026` och en obefintlig post av vardera slaget.
1. Som `ada.admin`, öppna versionslänken till ett tillfälligt utkast som
   har en tidigare publicerad version. Välj **Ta bort** och bekräfta.
1. Som `petra.specresp`, skapa ett tillfälligt kravunderlag. Öppna detaljen
   och byt kravunderlagsansvarig till `ada.admin` via redigeringsformuläret.
   Kontrollera titeln och låt Ada ta bort testunderlaget efteråt.

**Förväntat resultat:**

- För läsbara poster börjar titeln med Krav-ID eller Kravunderlagskod.
  Versionslänkarna visar rätt versionsnummer även efter flikbyte och
  omladdning. Titeln avslutas en gång med `| Kravhantering` på svenska och
  `| Requirements Management` på engelska.
- För saknade, nekade eller omatchade poster visas bara områdets titel
  och applikationsnamnet. På svenska är områdestitlarna **Kravbibliotek**
  och **Kravunderlag**, på engelska **Requirements Library** och
  **Requirements specifications**.

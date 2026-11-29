<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för tillgänglighet

Prova fokus, hjälpkontroller, tabellrullning och minskad rörelse.

Anteckna commit, webbläsare och resultat för varje provad variant.

## Konfigurerade användare

Ada är administratör och Rita är granskare. Använd kontot som anges i
respektive fall.
Se [testkonton och roller](./forberedelser.md#konfigurerade-användare).

## Allmän förberedelse

1. Följ [den gemensamma förberedelsen](./forberedelser.md#allmän-förberedelse).
2. Börja som Ada. Ha ett tangentbord, en skärmläsare och en webbläsare med zoom
   tillgängliga. Anteckna webbläsare, hjälpmedel, zoom och tema för varje prov.
   Återställ inställningarna efteråt.
3. Efter provet, följ [anvisningarna för återställning](./forberedelser.md#efter-provet).

## Testfall

<a id="a11y-04"></a>

### A11Y-04: tangentbordsfokus syns i båda teman och kontrastlägen

**Syfte:** Fokus ska gå att skilja från kantlinjer och markerade val även när
operativsystemet styr färgerna.

**Användare:** `ada.admin` och `rita.reviewer`.

**Förutsättningar:** En stödd Windows-webbläsare med kontrastteman, samt ett
eget tillfälligt krav i status Utkast. Använd inte ett gemensamt krav för
borttagning. Kör först utan kontrasttema, därefter med ett ljust och ett mörkt
kontrasttema. Upprepa i applikationens ljusa och mörka tema.

**Kräver mänsklig observation:** Byt kontrasttema i Windows och följ
fokusmarkeringen med ögonen. Webbläsartesten använder simulerade paletter.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "visual-symbol-recognition",
    "observation": "Byt kontrasttema i Windows och följ fokusmarkeringen med ögonen. Webbläsartesten använder simulerade paletter."
  },
  "reference": "En stödd Windows-webbläsare med kontrastteman, samt ett eget tillfälligt krav i status Utkast. Använd inte ett gemensamt krav för borttagning. Kör först utan kontrasttema, därefter med ett ljust och ett mörkt kontrasttema. Upprepa i applikationens ljusa och mörka tema.",
  "outcomes": [
    "Varje fokuserad kontroll har en tydlig, sammanhängande fokusmarkering även när kontrasttemat tar bort skuggor. Markeringen följer fokus och går att skilja från aktiv navigationslänk och andra markerade val.",
    "Fokus stannar i den öppna dialogen vid Tab och Skift+Tab. Escape från bekräftelsen återför fokus till formulärets **Avbryt**. Bekräftat avslut återför fokus till **Nytt kravpaket**, och stängd väljare återför fokus till **Välj kravpaket**.",
    "Inget kravpaket sparas och det tillfälliga kravet kan raderas."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/keyboard-focus.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Fokusmarkeringen syns i navigationen och dialogerna med den valda paletten. Ljust och mörkt applikationstema provas med normal och simulerad ljus respektive mörk kontrastpalett.",
      "caseId": "A11Y-04"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Fokusmarkeringen syns i navigationen och
  dialogerna med den valda paletten. Ljust och mörkt applikationstema provas
  med normal och simulerad ljus respektive mörk kontrastpalett.
  [keyboard-focus.spec.ts](../../tests/integration/navigation/keyboard-focus.spec.ts)
  ”chromium > A11Y-04: keyboard focus remains visible across navigation and
  dialogs”.

**Steg:**

1. Öppna `/sv/requirements/new`. Använd Tab och Skift+Tab till aktiva och
   inaktiva navigationslänkar, först i hopfälld och sedan i expanderad
   navigation. Aktivera expansionsknappen med Enter.
2. Öppna **Välj kravpaket** med tangentbordet och välj **Nytt kravpaket**.
   Fyll i namn och syfte så att **Spara** blir tillgänglig, utan att spara.
3. Gå till **Spara**, **Stäng** och **Avbryt** med Tab och Skift+Tab.
   Fortsätt förbi dialogens sista respektive första kontroll.
4. Aktivera **Avbryt** och gå mellan bekräftelsens **Avbryt** och
   **Bekräfta**. Tryck Escape. Öppna bekräftelsen igen och bekräfta att
   utkastet till kravpaket ska kastas. Stäng väljaren med Escape.
5. Öppna det egna tillfälliga kravet och gå till **Ta bort** med Tab.
   Flytta kravet till Granskning. Logga in som `rita.reviewer`, öppna
   kravets granskningsversion och aktivera **← Utkast**. Gå mellan
   bekräftelsens **Bekräfta** och **Avbryt** med Tab och Skift+Tab.
   Tryck Escape och kontrollera att fokus återgår till **← Utkast**.
6. Återför det tillfälliga kravet till Utkast. Logga in som `ada.admin`
   och radera det som återställning.
7. Anteckna commit, operativsystem, webbläsare och version, kontrasttemats
   namn, applikationstema, kontroller och godkänt eller underkänt resultat.

**Förväntat resultat:**

- Varje fokuserad kontroll har en tydlig, sammanhängande fokusmarkering
  även när kontrasttemat tar bort skuggor. Markeringen följer fokus och
  går att skilja från aktiv navigationslänk och andra markerade val.
- Fokus stannar i den öppna dialogen vid Tab och Skift+Tab. Escape från
  bekräftelsen återför fokus till formulärets **Avbryt**. Bekräftat avslut
  återför fokus till **Nytt kravpaket**, och stängd väljare återför fokus
  till **Välj kravpaket**.
- Inget kravpaket sparas och det tillfälliga kravet kan raderas.

<a id="a11y-01"></a>

### A11Y-01: enhetliga hjälpkontroller är åtkomliga

**Syfte:** Öppna hjälpen med tangentbordet och identifiera vilket fält den hör
till.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Ha ett tangentbord tillgängligt och förbered en
hjälpknapp i både ett formulär och en dialog.

**Kräver mänsklig observation:** Prova hjälpknappen med tangentbordet i både
formuläret och dialogen.

**Känd lucka:** Det sammanhängande provet saknar ett eget automatiskt scenario.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Prova hjälpknappen med tangentbordet i både formuläret och dialogen."
  },
  "gap": "Prova hjälpknappen med tangentbordet i både formuläret och dialogen.",
  "reference": "Ha ett tangentbord tillgängligt och förbered en hjälpknapp i både ett formulär och en dialog.",
  "outcomes": [
    "Hjälpknappen har ett begripligt tillgänglighetsnamn, synlig tangentbordsfokus och växlar hjälppanelen. När panelen är öppen är den kopplad till knappen för hjälpmedel."
  ],
  "evidence": [
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/field-help-button.test.tsx",
      "title": "FieldHelpButton > uses the shared target, ARIA, focus, and icon treatment",
      "purpose": "Komponenten ger hjälpknappen namn, fokus och koppling till hjälpen."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Enhetstest · teknisk kontroll. Komponenten ger hjälpknappen namn, fokus och
  koppling till hjälpen.
  [field-help-button.test.tsx](../../tests/unit/field-help-button.test.tsx)
  ”FieldHelpButton > uses the shared target, ARIA, focus, and icon treatment”.

**Steg:**

1. Öppna ett formulär med en hjälpknapp, till exempel ett nytt krav, och flytta
   fokus till hjälpknappen med tangentbordet.
1. Aktivera den med Enter och kontrollera hjälppanelen.
1. Upprepa i en avstegs- eller förbättringsförslagsmodal.

**Förväntat resultat:**

- Hjälpknappen har ett begripligt tillgänglighetsnamn,
  synlig tangentbordsfokus och växlar hjälppanelen. När panelen är öppen är den
  kopplad till knappen för hjälpmedel.

<a id="a11y-02"></a>

### A11Y-02: fokus och bakgrund i staplade dialoger

**Syfte:** Kontrollera tangentbordsfokus, bakgrundsskydd och återgång när
flera dialoger öppnas ovanpå varandra.

**Användare:** `ada.admin` för kravpaket och kravformulär; `petra.specresp`
för avtal.

**Förutsättningar:** Kravpaketet Mobil användning och ett kravunderlag med
avtal och en senare arbetskopia med jämförbart kravinnehåll.

**Separat förberedelse:** Pausa nästa `POST /api/requirement-packages` när du
skapar ett paket. För en normreferens, pausa `POST /api/norm-references`.
Använd testmiljöns lokala proxy och lägg brytpunkten på begäran. Låt den
vänta medan du provar tangentbordet. Släpp sedan fram begäran och ta bort
brytpunkten. [Motsvarande förberedelse i Playwright](../../tests/integration/requirements/form-associations.spec.ts)

**Kräver mänsklig observation:** Använd skärmläsaren i de staplade dialogerna.
Lyssna efter dialogens namn och kontrollera att du bara kan läsa innehållet i
den översta dialogen.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "screen-reader",
    "observation": "Använd skärmläsaren i de staplade dialogerna. Lyssna efter dialogens namn och kontrollera att du bara kan läsa innehållet i den översta dialogen."
  },
  "reference": "Kravpaketet Mobil användning och ett kravunderlag med avtal och en senare arbetskopia med jämförbart kravinnehåll.",
  "outcomes": [
    "Fokus går direkt till dialogens rubrik eller avsedda kontroll. Bakgrunden kan varken nås, läsas eller aktiveras medan den översta dialogen är öppen. Escape stänger bara den översta dialogen när stängning är tillåten. Under sparande stannar fokus i dialogen och Escape stänger inte. Efter stängning återfår föregående dialog fokus och funktion; efter sista stängningen återfår sidan fokus och rullning. Inmatning bevaras när kassering nekas. Den manuella skärmläsarkontrollen redovisas separat från Playwright."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirement-packages/list.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter stängning återgår fokus till kontrollen som öppnade dialogen.",
      "caseId": "REQ-110"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/form-associations.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Nästlade dialoger behåller fokus och lämnar tillbaka det vid stängning.",
      "caseId": "LIFE-01B"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Fokus hålls i den öppna dialogen och återgår när den stängs.",
      "caseId": "SPEC-28"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Efter stängning återgår fokus till kontrollen
  som öppnade dialogen.
  [list.spec.ts](../../tests/integration/requirement-packages/list.spec.ts)
  ”chromium > HSA lookup capability — desktop (1440×1200) > REQ-110: keeps
  local responsibility data visible when external lookup is unavailable”.
- Utveckling · användarflöde. Nästlade dialoger behåller fokus och lämnar
  tillbaka det vid stängning.
  [form-associations.spec.ts](../../tests/integration/requirements/form-associations.spec.ts)
  ”chromium > LIFE-01B: association drafts, fixed groups and nested creation
  persist through requirement save”.
- Utveckling · användarflöde. Fokus hålls i den öppna dialogen och återgår när
  den stängs.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-28: edit the complete agreement in the requirement list and
  retain historical content and output”.

**Steg:**

1. Öppna kravpaketets redigering. Nå **Byt kravpaketsansvarig** med
   tangentbordet och tryck Enter. Kontrollera fokus direkt efter öppning.
2. Använd Tab och Shift+Tab runt hela dialogen. Tryck Escape och kontrollera
   att fokus återgår till öppningsknappen i redigeringen.
3. Öppna kravunderlagets arbetskopia, visa ett krav och öppna jämförelsen
   med föregående avtal med Enter. Upprepa fokus- och stängningskontrollen.
4. Öppna ett nytt krav och välj kravpaket. Öppna **Nytt kravpaket**, skriv
   ett namn och välj **Avbryt**. Kontrollera att bekräftelsens säkra val har
   fokus och att Tab och Shift+Tab stannar i bekräftelsen. Tryck Escape.
5. Fyll obligatoriska fält och spara. Medan sparandet pågår, prova Tab,
   Shift+Tab och Escape. Upprepa för en ny normreferens.
6. Upprepa navigeringen med skärmläsare, exempelvis NVDA med Firefox.
   Läs rubriker och kontroller i den översta dialogen. Försök läsa och
   aktivera bakgrundens kontroller. Anteckna webbläsarens och skärmläsarens
   versioner samt resultat; automatiska DOM-kontroller ersätter inte detta.

**Förväntat resultat:**

- Fokus går direkt till dialogens rubrik eller avsedda
  kontroll. Bakgrunden kan varken nås, läsas eller aktiveras medan den översta
  dialogen är öppen. Escape stänger bara den översta dialogen när stängning
  är tillåten. Under sparande stannar fokus i dialogen och Escape stänger inte.
  Efter stängning återfår föregående dialog fokus och funktion; efter sista
  stängningen återfår sidan fokus och rullning. Inmatning bevaras när kassering
  nekas. Den manuella skärmläsarkontrollen redovisas separat från Playwright.

<a id="a11y-05"></a>

### A11Y-05: rulla kravtabellen med tangentbord

**Syfte:** Läsa alla kolumner utan pekdon och behålla normal fokusordning.

**Användare:** `ada.admin`.

**Förutsättningar:** Kravbiblioteket innehåller seedade krav. Använd ett smalt
webbläsarfönster så att alla kolumner inte ryms. Upprepa med webbläsarens zoom
höjd till 400 procent, på svenska och engelska samt med ljust och mörkt tema.
Anteckna commit, webbläsarversion, zoom, skärmläsare och resultat. Markera
kombinationer som inte kan prövas som ej verifierade.

**Kräver mänsklig observation:** Zooma till 400 procent med webbläsarens egen
zoom. Använd skärmläsaren och lyssna efter rullningsområdets namn. Ett smalt
testfönster ger bara underlag för tangentbordsrullningen.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "screen-reader",
    "observation": "Zooma till 400 procent med webbläsarens egen zoom. Använd skärmläsaren och lyssna efter rullningsområdets namn. Ett smalt testfönster ger bara underlag för tangentbordsrullningen."
  },
  "reference": "Kravbiblioteket innehåller seedade krav. Använd ett smalt webbläsarfönster så att alla kolumner inte ryms. Upprepa med webbläsarens zoom höjd till 400 procent, på svenska och engelska samt med ljust och mörkt tema. Anteckna commit, webbläsarversion, zoom, skärmläsare och resultat. Markera kombinationer som inte kan prövas som ej verifierade. Playwright använder 320 px. Engelska körs med ljust tema och svenska med mörkt tema. Zoom och uppläsning provas manuellt.",
  "outcomes": [
    "Området har namnet “Lista över krav” respektive “Requirements list”. Alla kolumner kan läsas med piltangenterna utan att fokus fastnar. Tabbstoppet följer behovet av vågrät rullning. Krav-ID och kravtext finns kvar och rubrikerna följer kolumnerna vid rullning."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/table-keyboard-scroll.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Piltangenterna rullar tabellen och kolumnvalet avgör om rullningsområdet kan nås med Tab. Playwright provar engelska i ljust tema och svenska i mörkt tema.",
      "caseId": "A11Y-05"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Piltangenterna rullar tabellen och kolumnvalet
  avgör om rullningsområdet kan nås med Tab. Playwright provar engelska i
  ljust tema och svenska i mörkt tema.
  [table-keyboard-scroll.spec.ts](../../tests/integration/requirements/table-keyboard-scroll.spec.ts)
  ”chromium > A11Y-05: table keyboard access follows the visible columns”.

**Steg:**

1. Öppna kravbiblioteket och använd Tab tills kravtabellens rullningsområde
   får fokus. Kontrollera att skärmläsaren anger områdets namn och dess
   instruktion för piltangenterna.
2. Använd höger piltangent tills den sista kolumnen går att läsa. Använd
   vänster piltangent för att återgå till den första kolumnen.
3. Lämna området med Tab respektive Skift+Tab. Kontrollera att tabellens egna
   kontroller fortfarande går att använda.
4. Återställ zoom och bredda fönstret. Dölj valbara kolumner tills tabellen
   ryms. Kontrollera att området inte lägger till ett extra tabbstopp.
5. Visa versionskolumnen och bredda kravtextkolumnen med dess storlekskontroll.
   När tabellen inte längre ryms ska området åter kunna nås med Tab.

**Förväntat resultat:**

- Området har namnet “Lista över krav” respektive
  “Requirements list”. Alla kolumner kan läsas med piltangenterna utan att fokus
  fastnar. Tabbstoppet följer behovet av vågrät rullning. Krav-ID och kravtext
  finns kvar och rubrikerna följer kolumnerna vid rullning.

<a id="a11y-06"></a>

### A11Y-06: rulla i kravbiblioteket med minskad rörelse

**Syfte:** Nå en länkad kravdetalj och återgå till början av tabellen med
och utan minskad rörelse.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd seedade data och en webbläsare med stöd för
systemets inställning för minskad rörelse.

För länkar till följdfrågor i ett kravunderlag, följ [A11Y-16](#a11y-16).

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Länkar till krav och återgång till sidans början
följer inställningen för minskad rörelse.
[library.spec.ts](../../tests/integration/requirements/library.spec.ts)
”chromium > Requirements library > A11Y-06: linked requirements and return to
top respect reduced motion”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/library.spec.ts",
    "title": "chromium > Requirements library > A11Y-06: linked requirements and return to top respect reduced motion",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Länkar till krav och återgång till sidans början följer inställningen för minskad rörelse."
  },
  "reference": "Använd seedade data och en webbläsare med stöd för systemets inställning för minskad rörelse.",
  "outcomes": [
    "Kravdetaljen och tabellens början nås direkt med minskad rörelse. När minskad rörelse är avstängd rullar sidan mjukt till samma mål."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Stäng av minskad rörelse. Öppna `/sv/requirements?selected=INT0001`
   och kontrollera att kravdetaljen visas. Välj **Till toppen**.
2. Aktivera minskad rörelse. Öppna samma länk och välj **Till toppen** igen.
3. Återställ inställningen för minskad rörelse.

**Förväntat resultat:**

- Kravdetaljen och tabellens början nås direkt med minskad rörelse. När
  minskad rörelse är avstängd rullar sidan mjukt till samma mål.

<a id="a11y-03"></a>

### A11Y-03: rulla tabellen för kravversionsstatusar med tangentbord

**Syfte:** Läsa kravversionsstatusar med tangentbord och behålla fokusordningen
när tabellen ryms.

**Användare:** `ada.admin`.

**Förutsättningar:** Prova på svenska och engelska med ljust och mörkt tema.
Använd samma zoom och skärmläsare som i [A11Y-05](#a11y-05).

För tabellen över kravområden, följ [A11Y-07](#a11y-07).

**Kräver mänsklig observation:** Upprepa rullningen med verklig webbläsarzoom
och lyssna efter tabellens namn med skärmläsaren.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "screen-reader",
    "observation": "Upprepa rullningen med verklig webbläsarzoom och lyssna efter tabellens namn med skärmläsaren."
  },
  "reference": "Prova kravversionsstatusar på svenska och engelska i båda teman. Upprepa med verklig webbläsarzoom och skärmläsare.",
  "outcomes": [
    "Skärmläsaren läser upp rullningsområdet med samma lokaliserade namn som sidans rubrik. Piltangenterna visar samtliga kolumner när rullning behövs. Fokus kan lämna området och radåtgärderna fungerar."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/admin/table-keyboard-scroll.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Tabellen går att rulla med piltangenterna. När kolumnerna ryms försvinner det extra tabbstoppet. Tangentbordsprovet körs på engelska i ljust tema och på svenska i mörkt tema.",
      "caseId": "A11Y-03"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Tabellen går att rulla med piltangenterna. När
  kolumnerna ryms försvinner det extra tabbstoppet. Tangentbordsprovet körs på
  engelska i ljust tema och på svenska i mörkt tema.
  [table-keyboard-scroll.spec.ts](../../tests/integration/admin/table-keyboard-scroll.spec.ts)
  ”chromium > A11Y-03: scrolls requirement-statuses with the keyboard in both
  languages”.
**Steg:**

1. Öppna **Kravversionsstatusar** i Admincenter i ett smalt fönster.
2. Använd Tab för att nå tabellens rullningsområde. Kontrollera att dess namn
   motsvarar sidans rubrik även med skärmläsare.
3. Rulla till sista kolumnen med höger piltangent och tillbaka med vänster
   piltangent. Lämna området med Tab respektive Skift+Tab.
4. Bredda fönstret tills tabellen ryms. Flytta fokus bakåt från tabellens
   första åtgärd med Skift+Tab och tillbaka med Tab. Området ska inte lägga
   till ett extra tabbstopp. Minska fönstret och kontrollera att området åter
   kan nås med Tab.
5. Upprepa i ett bredare fönster med webbläsarens zoom på 400 procent.

**Förväntat resultat:**

- Skärmläsaren läser upp rullningsområdet med samma lokaliserade namn som
  sidans rubrik. Piltangenterna visar samtliga kolumner när rullning behövs.
  Fokus kan lämna området och radåtgärderna fungerar.

<a id="a11y-07"></a>

### A11Y-07: rulla tabellen för kravområden med tangentbordet

**Syfte:** Läsa kravområden med tangentbord och behålla fokusordningen när
tabellen ryms.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Prova på svenska och engelska med ljust och mörkt tema.
Använd samma zoom och skärmläsare som i [A11Y-05](#a11y-05).

**Kräver mänsklig observation:** Upprepa rullningen med verklig webbläsarzoom
och lyssna efter tabellens namn med skärmläsaren.

För tabellen över kravversionsstatusar, följ [A11Y-03](#a11y-03).

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "screen-reader",
    "observation": "Upprepa rullningen med verklig webbläsarzoom och lyssna efter tabellens namn med skärmläsaren."
  },
  "reference": "Prova kravområden på svenska och engelska i båda teman. Upprepa med verklig webbläsarzoom och skärmläsare.",
  "outcomes": [
    "Skärmläsaren läser upp rullningsområdet med samma lokaliserade namn som sidans rubrik. Piltangenterna visar samtliga kolumner när rullning behövs. Fokus kan lämna området och radåtgärderna fungerar."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/admin/table-keyboard-scroll.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Tabellen går att rulla med piltangenterna. När kolumnerna ryms försvinner det extra tabbstoppet. Tangentbordsprovet körs på engelska i ljust tema och på svenska i mörkt tema.",
      "caseId": "A11Y-07"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Tabellen går att rulla med piltangenterna. När
  kolumnerna ryms försvinner det extra tabbstoppet. Tangentbordsprovet körs på
  engelska i ljust tema och på svenska i mörkt tema.
  [table-keyboard-scroll.spec.ts](../../tests/integration/admin/table-keyboard-scroll.spec.ts)
  ”chromium > A11Y-07: scrolls requirement-areas with the keyboard in both
  languages”.

**Steg:**

1. Öppna **Kravområden** i Admincenter i ett smalt fönster.
2. Använd Tab för att nå tabellens rullningsområde. Kontrollera att dess namn
   motsvarar sidans rubrik även med skärmläsare.
3. Rulla till sista kolumnen med höger piltangent och tillbaka med vänster
   piltangent. Lämna området med Tab respektive Skift+Tab.
4. Bredda fönstret tills tabellen ryms. Flytta fokus bakåt från tabellens
   första åtgärd med Skift+Tab och tillbaka med Tab. Området ska inte lägga
   till ett extra tabbstopp. Minska fönstret och kontrollera att området åter
   kan nås med Tab.
5. Upprepa i ett bredare fönster med webbläsarens zoom på 400 procent.

**Förväntat resultat:**

- Skärmläsaren läser upp rullningsområdet med samma lokaliserade namn som
  sidans rubrik. Piltangenterna visar samtliga kolumner när rullning behövs.
  Fokus kan lämna området och radåtgärderna fungerar.

<a id="a11y-16"></a>

### A11Y-16: Följ en följdfråga när minskad rörelse aktiveras

**Syfte:** Nå samma följdfråga när minskad rörelse aktiveras medan
kravunderlaget är öppet.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd det seedade kravunderlaget med ID 8. Börja med
minskad rörelse avstängd i operativsystemet eller webbläsarens emulering.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Länkar till följdfrågor följer en ändring av
inställningen för minskad rörelse.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > A11Y-16: follow-up question links respect a live reduced-motion
change”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "caseId": "A11Y-16",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Länkar till följdfrågor följer en ändring av inställningen för minskad rörelse."
  },
  "reference": "Använd det seedade kravunderlaget med ID 8. Börja med minskad rörelse avstängd i operativsystemet eller webbläsarens emulering.",
  "outcomes": [
    "Panelen rullar mjukt till följdfrågan första gången. När minskad rörelse är aktiverad visas samma följdfråga direkt. Frågornas synlighet och de markerade svaren förblir desamma."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravunderlaget, öppna **Kravbibliotek** och välj
   **Kravurvalsfrågor**. Anteckna vilka frågor som visas och vilka svar som
   är markerade. Välj länken `DRF-KUF003` vid `DRF-KUF001`.
2. Rulla tillbaka till länken. Aktivera minskad rörelse utan att ladda om
   sidan och följ samma länk igen.
3. Jämför destinationen, de synliga frågorna och svaren. Återställ
   rörelseinställningen.

**Förväntat resultat:**

- Panelen rullar mjukt till följdfrågan första gången. När minskad rörelse
  är aktiverad visas samma följdfråga direkt. Frågornas synlighet och de
  markerade svaren förblir desamma.

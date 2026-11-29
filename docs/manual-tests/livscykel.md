<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för skapa krav och livscykel

Skapa krav och följ en version från utkast till granskning, publicering och
arkivering.

Anteckna commit, webbläsare och resultat för varje provad variant.

## Konfigurerade användare

Ada är administratör. Rita har rollen Reviewer och kan besluta om krav som har
skickats till granskning.
Se [testkonton och roller](./forberedelser.md#konfigurerade-användare).

## Allmän förberedelse

1. Följ [den gemensamma förberedelsen](./forberedelser.md#allmän-förberedelse).
2. Skapa ett eget krav som Ada. Använd Rita för beslut som kräver rollen
   Reviewer. Förbered kravet i det tillstånd där fallet börjar.
3. Efter provet, följ [anvisningarna för återställning](./forberedelser.md#efter-provet).

## Testfall

<a id="life-01"></a>

### LIFE-01: skapa krav från UI

**Syfte:** Kontrollera att ett sparat krav går att läsa och har
skapandehistorik.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Ett kravområde finns att välja i formuläret.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Det sparade kravet öppnas och dess
skapande syns i åtgärdsloggen på skrivbordet.
[create.spec.ts](../../tests/integration/requirements/create.spec.ts)
”chromium > Requirement creation > LIFE-01: form submit opens the saved
requirement and records its action history (desktop)”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/create.spec.ts",
    "title": "chromium > Requirement creation > LIFE-01: form submit opens the saved requirement and records its action history (desktop)",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Det sparade kravet öppnas och dess skapande syns i åtgärdsloggen på skrivbordet."
  },
  "reference": "Ett kravområde finns att välja i formuläret.",
  "outcomes": [
    "Kravet skapas, användaren skickas tillbaka till kravbiblioteket och den skapade kravversionen visas i inline-detalj utan `undefined` i URL:en. Åtgärdsloggen innehåller exakt en tillåten skapandehändelse med kravets unika ID."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna `/sv/requirements/new`, välj kravområde, fyll kravtext och spara
   kravet på både mobil och dator.
1. Öppna som administratör `/sv/admin/audit-log`.
1. Filtrera på `requirement.create`, måltypen `Requirement` och det skapade
   kravets databas-ID.

**Förväntat resultat:**

- Kravet skapas, användaren skickas tillbaka till
  kravbiblioteket och den skapade kravversionen visas i inline-detalj utan
  `undefined` i URL:en. Åtgärdsloggen innehåller exakt en tillåten skapandehändelse
  med kravets unika ID.

<a id="life-01d"></a>

### LIFE-01D: skydda osparad inmatning när ett nytt krav lämnas

**Syfte:** Kontrollera att navigering kräver ett uttryckligt beslut och att
nekad kassering bevarar inmatningen.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Ett kravområde och ett aktivt kravpaket finns.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Nekad navigering behåller inmatningen.
Bekräftad navigering lämnar formuläret.
[create.spec.ts](../../tests/integration/requirements/create.spec.ts)
”chromium > Requirement creation > LIFE-01D: new requirement preserves input
on declined link and leaves on confirmation”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/create.spec.ts",
    "title": "chromium > Requirement creation > LIFE-01D: new requirement preserves input on declined link and leaves on confirmation",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Nekad navigering behåller inmatningen. Bekräftad navigering lämnar formuläret."
  },
  "reference": "Ett kravområde och ett aktivt kravpaket finns.",
  "outcomes": [
    "Nekad kassering behåller formuläret, alla texter och val. Bekräftad kassering når kravunderlagslistan, den andra språkversionens nya formulär respektive kravbiblioteket utan en andra bekräftelse. Dialogen använder svenska respektive engelska enligt formulärets språk."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/create.spec.ts",
      "title": "chromium > Requirement creation > LIFE-01D: new requirement preserves input on declined language and leaves on confirmation",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Nekad navigering behåller inmatningen. Bekräftad navigering lämnar formuläret."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/create.spec.ts",
      "title": "chromium > Requirement creation > LIFE-01D: new requirement preserves input on declined Back and leaves on confirmation",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Nekad navigering behåller inmatningen. Bekräftad navigering lämnar formuläret."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/create.spec.ts",
      "title": "chromium > Requirement creation > LIFE-01D: new requirement preserves input on declined Cancel and leaves on confirmation",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Nekad navigering behåller inmatningen. Bekräftad navigering lämnar formuläret."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Nekad navigering behåller inmatningen. Bekräftad
  navigering lämnar formuläret.
  [create.spec.ts](../../tests/integration/requirements/create.spec.ts)
  ”chromium > Requirement creation > LIFE-01D: new requirement preserves input
  on declined language and leaves on confirmation”.
- Utveckling · användarflöde. Nekad navigering behåller inmatningen. Bekräftad
  navigering lämnar formuläret.
  [create.spec.ts](../../tests/integration/requirements/create.spec.ts)
  ”chromium > Requirement creation > LIFE-01D: new requirement preserves input
  on declined Back and leaves on confirmation”.
- Utveckling · användarflöde. Nekad navigering behåller inmatningen. Bekräftad
  navigering lämnar formuläret.
  [create.spec.ts](../../tests/integration/requirements/create.spec.ts)
  ”chromium > Requirement creation > LIFE-01D: new requirement preserves input
  on declined Cancel and leaves on confirmation”.

**Steg:**

1. Öppna kravbiblioteket och sedan formuläret för ett nytt krav.
2. Fyll kravtext och acceptanskriterium, välj kravområde och kravpaket,
   markera verifierbart och fyll verifieringsmetod.
3. Följ länken `Kravunderlag` och välj `Avbryt` i bekräftelsen.
4. Kontrollera samtliga värden och öppna paketväljaren för att kontrollera
   markeringen. Avbryt väljaren, följ länken igen och bekräfta kasseringen.
5. Upprepa från kravbiblioteket med språkbyte, webbläsarens Bakåt och
   formulärets `Avbryt`. Vid språkbyte, skriv även ny text i det engelska
   formuläret och bekräfta ett språkbyte tillbaka till svenska.

**Förväntat resultat:**

- Nekad kassering behåller formuläret, alla texter och
  val. Bekräftad kassering når kravunderlagslistan, den andra språkversionens
  nya formulär respektive kravbiblioteket utan en andra bekräftelse. Dialogen
  använder svenska respektive engelska enligt formulärets språk.

<a id="life-01e"></a>

### LIFE-01E: lämna ett oförändrat eller återställt nytt formulär

**Syfte:** Undvika onödiga varningar när det inte finns ändrad inmatning.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Kravbiblioteket är öppet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Ett orört eller återställt formulär går
att lämna direkt.
[create.spec.ts](../../tests/integration/requirements/create.spec.ts)
”chromium > Requirement creation > LIFE-01E: clean and restored new forms
leave without confirmation”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/create.spec.ts",
    "title": "chromium > Requirement creation > LIFE-01E: clean and restored new forms leave without confirmation",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ett orört eller återställt formulär går att lämna direkt."
  },
  "reference": "Kravbiblioteket är öppet.",
  "outcomes": [
    "`Spara` är inaktiverad i båda fallen. Båda avbrotten når kravbiblioteket utan en bekräftelsedialog."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett nytt krav och välj `Avbryt` utan att ändra något.
1. Öppna formuläret igen, skriv ett acceptanskriterium och ersätt texten med
   enbart blanksteg.
1. Välj `Avbryt` igen.

**Förväntat resultat:**

- `Spara` är inaktiverad i båda fallen. Båda
  avbrotten når kravbiblioteket utan en bekräftelsedialog.

<a id="life-01f"></a>

### LIFE-01F: skydda inmatning vid omladdning och stängning av flik

**Syfte:** Kontrollera webbläsarens skydd vid dokumentbyte.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Chromium med stöd för omladdningsbekräftelse.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Omladdning och stängning kräver
bekräftelse när formuläret har ändrats.
[create.spec.ts](../../tests/integration/requirements/create.spec.ts)
”chromium > Requirement creation > LIFE-01F: reload and tab close protect a
new requirement until departure is accepted”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/create.spec.ts",
    "title": "chromium > Requirement creation > LIFE-01F: reload and tab close protect a new requirement until departure is accepted",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Omladdning och stängning kräver bekräftelse när formuläret har ändrats."
  },
  "reference": "Chromium med stöd för omladdningsbekräftelse.",
  "outcomes": [
    "Webbläsarens egen dialog visas. Nekad omladdning eller stängning bevarar inmatningen. Accepterad omladdning visar ett tomt formulär; accepterad stängning stänger fliken. Ingen återställning efter webbläsaravslut utlovas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett nytt krav och skriv ett acceptanskriterium.
1. Ladda om och neka först, ladda sedan om och acceptera.
1. Skriv kravtext, stäng fliken och neka först, stäng sedan fliken och
   acceptera.

**Förväntat resultat:**

- Webbläsarens egen dialog visas. Nekad omladdning
  eller stängning bevarar inmatningen. Accepterad omladdning visar ett tomt
  formulär; accepterad stängning stänger fliken. Ingen återställning efter
  webbläsaravslut utlovas.

<a id="life-01g"></a>

### LIFE-01G: bevara inmatning och skydd efter valideringsfel och sparfel

**Syfte:** Kontrollera att endast ett lyckat sparande släpper skyddet.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Ett kravområde finns. Utvecklarverktyg kan ersätta svaret
för `POST /api/requirements` med HTTP 500 och JSON
`{"error":"Save unavailable"}` utan att ändra andra anrop.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Valideringsfel och misslyckat sparande
behåller inmatningen och skyddet för osparade ändringar.
[create.spec.ts](../../tests/integration/requirements/create.spec.ts)
”chromium > Requirement creation > LIFE-01G: validation and failed creation
preserve input and protection until successful save”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/create.spec.ts",
    "title": "chromium > Requirement creation > LIFE-01G: validation and failed creation preserve input and protection until successful save",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Valideringsfel och misslyckat sparande behåller inmatningen och skyddet för osparade ändringar."
  },
  "reference": "Ett kravområde finns. Utvecklarverktyg kan ersätta svaret för `POST /api/requirements` med HTTP 500 och JSON `{\"error\":\"Save unavailable\"}` utan att ändra andra anrop.",
  "outcomes": [
    "Första försöket fokuserar det obligatoriska kravområdet. Sparfelet visas utan att rensa texten. Avbryt och språkbyte kräver kassering. Det lyckade sparandet når kravbiblioteket med den sparade texten i inline-detalj utan kassering eller omladdningsvarning."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Skriv kravtext utan kravområde och försök spara.
1. Välj `Avbryt` och neka kasseringen.
1. Välj kravområde, aktivera felsvaret och spara igen.
1. Försök byta språk och neka kasseringen.
1. Ta bort felsvaret och spara.

**Förväntat resultat:**

- Första försöket fokuserar det obligatoriska
  kravområdet. Sparfelet visas utan att rensa texten. Avbryt och språkbyte
  kräver kassering. Det lyckade sparandet når kravbiblioteket med den sparade
  texten i inline-detalj utan kassering eller omladdningsvarning.

<a id="life-01h"></a>

### LIFE-01H: behåll skyddet utan föregående historikpost

**Syfte:** Kontrollera att ett avbrott utan destination inte släpper skyddet.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Öppna `/sv/requirements/new` direkt i en ny flik i en
inloggad session, så att webbläsarens Bakåt inte har någon destination.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Avbryt utan föregående sida behåller
inmatningen och skyddet.
[create.spec.ts](../../tests/integration/requirements/create.spec.ts)
”chromium > Requirement creation > LIFE-01H: a new form at the first history
entry keeps input and protection after Cancel”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/create.spec.ts",
    "title": "chromium > Requirement creation > LIFE-01H: a new form at the first history entry keeps input and protection after Cancel",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Avbryt utan föregående sida behåller inmatningen och skyddet."
  },
  "reference": "Öppna `/sv/requirements/new` direkt i en ny flik i en inloggad session, så att webbläsarens Bakåt inte har någon destination.",
  "outcomes": [
    "Formuläret och markeringen finns kvar efter Bakåt och Avbryt. Språkbyte kräver fortfarande en kassering."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Markera verifierbart.
1. Försök gå Bakåt.
1. Välj formulärets `Avbryt` och bekräfta kasseringen.
1. Lägg till `#description` sist i adressen och tryck Retur.
1. Gå Bakåt till formulärets adress utan fragment.
1. Välj `Avbryt` igen och bekräfta.
1. Försök sedan byta språk.

**Förväntat resultat:**

- Formuläret och markeringen finns kvar efter Bakåt
  och Avbryt. Språkbyte kräver fortfarande en kassering.

<a id="life-01i"></a>

### LIFE-01I: avbryt till en sida med annat ursprung

**Syfte:** Kontrollera att Avbryt kan återgå till en annan webbplats.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** En inloggad session och en sida på ett annat ursprung med
en länk till `/sv/requirements/new`. Länken öppnas i samma flik.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Bekräftat avbrott återgår till föregående
sida på annat ursprung.
[create.spec.ts](../../tests/integration/requirements/create.spec.ts)
”chromium > Requirement creation > LIFE-01I: confirmed Cancel returns to a
cross-origin predecessor”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/create.spec.ts",
    "title": "chromium > Requirement creation > LIFE-01I: confirmed Cancel returns to a cross-origin predecessor",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Bekräftat avbrott återgår till föregående sida på annat ursprung."
  },
  "reference": "En inloggad session och en sida på ett annat ursprung med en länk till `/sv/requirements/new`. Länken öppnas i samma flik.",
  "outcomes": [
    "Nekad kassering bevarar texten. Bekräftad kassering återgår till den föregående webbplatsen utan en andra bekräftelse."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Följ länken och skriv kravtext.
1. Välj `Avbryt` och neka kasseringen.
1. Kontrollera texten.
1. Välj `Avbryt` igen och bekräfta kasseringen.

**Förväntat resultat:**

- Nekad kassering bevarar texten. Bekräftad kassering
  återgår till den föregående webbplatsen utan en andra bekräftelse.

<a id="life-01j"></a>

### LIFE-01J: behåll skyddet efter återgång till ett tidigare fragment

**Syfte:** Kontrollera att en fragmentändring inte släpper formulärets skydd.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** En inloggad session.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Förflyttning till ett annat fragment
behåller skyddet för senare navigering och omladdning.
[create.spec.ts](../../tests/integration/requirements/create.spec.ts)
”chromium > Requirement creation > LIFE-01J: fragment-only Cancel keeps later
navigation and reload guarded”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/create.spec.ts",
    "title": "chromium > Requirement creation > LIFE-01J: fragment-only Cancel keeps later navigation and reload guarded",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Förflyttning till ett annat fragment behåller skyddet för senare navigering och omladdning."
  },
  "reference": "En inloggad session.",
  "outcomes": [
    "Avbryt återgår till `#description` och behåller formuläret med texten. Senare navigering och omladdning kräver fortfarande bekräftelse. Nekad kassering bevarar texten; bekräftad navigering når kravunderlagslistan."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna `/sv/requirements/new#description` och skriv kravtext.
2. Ändra endast adressens fragment till `#acceptanceCriteria` utan omladdning.
3. Välj `Avbryt` och bekräfta kasseringen.
4. Följ länken `Kravunderlag` och neka kasseringen. Kontrollera texten.
5. Försök ladda om och neka webbläsarens bekräftelse. Kontrollera texten.
6. Följ `Kravunderlag` igen och bekräfta kasseringen.

**Förväntat resultat:**

- Avbryt återgår till `#description` och behåller
  formuläret med texten. Senare navigering och omladdning kräver fortfarande
  bekräftelse. Nekad kassering bevarar texten; bekräftad navigering når
  kravunderlagslistan.

<a id="life-01a"></a>

### LIFE-01A: referensdata återhämtas i kravbibliotekets kravformulär

**Syfte:** Återhämta ett kravformulär med osparad text efter ett katalogfel.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Öppna formuläret för ett nytt krav i ett område där du
får skapa krav.

**Kräver mänsklig observation:** Prova formuläret i webbläsaren medan
katalogen är otillgänglig och när sessionen går ut. Detta formulär har ett
manuellt undantag.

**Känd lucka:** Det sammanhängande provet saknar ett eget automatiskt scenario.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Prova formuläret i webbläsaren medan katalogen är otillgänglig och när sessionen går ut. Detta formulär har ett manuellt undantag."
  },
  "gap": "Prova formuläret i webbläsaren medan katalogen är otillgänglig och när sessionen går ut. Detta formulär har ett manuellt undantag.",
  "reference": "Öppna formuläret för ett nytt krav i ett område där du får skapa krav.",
  "outcomes": [
    "Formuläret öppnas direkt och oberoende fält kan redigeras. Misslyckad inläsning blockerar både vanlig och programmatisk sändning utan att rensa formuläret. Endast misslyckade kataloger läses in på nytt. Fokus återgår till `Försök igen` efter ännu ett fel. En lyckad uppdatering gör formuläret sparbart. Arkiverade val kan tas bort men inte läggas till igen, och varje associationsfält stoppar ett 201:a val utan att låsa val som behöver tas bort. Efter utloggningen visar flik A den befintliga dialogen för utgången session och skickar sedan användaren till inloggningen."
  ],
  "evidence": [
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/requirement-form.test.tsx",
      "title": "RequirementForm > preserves edits, blocks programmatic submit, and retries only failed reference data",
      "purpose": "Osparade värden finns kvar och endast katalogen som fallerade hämtas igen."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Enhetstest · teknisk kontroll. Osparade värden finns kvar och endast katalogen
  som fallerade hämtas igen.
  [requirement-form.test.tsx](../../tests/unit/requirement-form.test.tsx)
  ”RequirementForm > preserves edits, blocks programmatic submit, and retries
  only failed reference data”.

**Steg:**

1. Blockera en av formulärets katalogförfrågningar i webbläsarens
   utvecklarverktyg och öppna `/sv/requirements/new`.
1. Skriv kravtext medan katalogerna läses in. Kontrollera statusen, det
   berörda inaktiverade valet och förklaringen vid `Spara`.
1. Låt förfrågningen misslyckas, kontrollera den översatta katalogbenämningen
   och försök skicka formuläret programmatiskt.
1. Ta bort blockeringen och välj `Försök igen`. Kontrollera att kravtext och
   gjorda val finns kvar och spara sedan.
1. Redigera ett krav med en vald arkiverad normreferens och ett valt arkiverat
   kravpaket. Kontrollera märkningarna och ta bort båda. Kontrollera att de
   försvinner direkt, inte kan läggas till igen och att inget nytt
   kataloganrop görs. Kontrollera att aktiva värden fortfarande kan väljas.
1. Använd testdata med 201 aktiva normreferenser och 201 aktiva kravpaket.
   Välj 200 värden i vardera fältet. Kontrollera den lokaliserade
   fältvägledningen, att ett 201:a värde inte kan väljas och att ett valt värde
   fortfarande kan tas bort. Upprepa gränsen oberoende för båda fälten.
1. Byt kravtyp och kontrollera att `Spara` är inaktiverad tills matchande
   kvalitetsegenskaper har lästs in.
1. Behåll formuläret öppet med en osparad ändring i flik A. Öppna
   applikationen i flik B i samma webbläsarsession och logga ut genom
   användarmenyn. Gå tillbaka till flik A och ändra kravtyp så att
   kvalitetsegenskaper begärs.

**Förväntat resultat:**

- Formuläret öppnas direkt och oberoende fält kan
  redigeras. Misslyckad inläsning blockerar både vanlig och programmatisk
  sändning utan att rensa formuläret. Endast misslyckade kataloger läses in på
  nytt. Fokus återgår till `Försök igen` efter ännu ett fel. En lyckad
  uppdatering gör formuläret sparbart. Arkiverade val kan tas bort men inte
  läggas till igen, och varje associationsfält stoppar ett 201:a val utan att
  låsa val som behöver tas bort. Efter utloggningen visar flik A den befintliga
  dialogen för utgången session och skickar sedan användaren till inloggningen.

<a id="life-01b"></a>

### LIFE-01B: välj och skapa kravpaket och normreferenser i kravformuläret

**Syfte:** Skapa och välj kopplingar utan att förlora arbetet i
kravformuläret.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Öppna formuläret för ett nytt krav i ett område där du
får skapa krav.

**Separat förberedelse:** Pausa nästa `POST /api/requirement-packages` när du
skapar ett paket. För en normreferens, pausa `POST /api/norm-references`.
Använd testmiljöns lokala proxy och lägg brytpunkten på begäran. Låt den
vänta medan du provar tangentbordet. Släpp sedan fram begäran och ta bort
brytpunkten. [Motsvarande förberedelse i Playwright](../../tests/integration/requirements/form-associations.spec.ts)

**Kräver mänsklig observation:** Använd skärmläsaren för att avgöra om
innehållet bakom den översta dialogen går att nå. Testet av gränssnittet kan
inte höra uppläsningen.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "screen-reader",
    "observation": "Använd skärmläsaren för att avgöra om innehållet bakom den översta dialogen går att nå. Testet av gränssnittet kan inte höra uppläsningen."
  },
  "reference": "Öppna formuläret för ett nytt krav i ett område där du får skapa krav.",
  "outcomes": [
    "Endast `Välj` tillämpar urvalet. Sökning bevarar markeringar och rader byter inte grupp medan dialogen är öppen. Nya objekt sparas direkt och finns kvar även när urvalet avbryts. Normreferensen behåller sin formella referens, får ett genererat ID och sparas med tom version. Avbryt och Escape återför fokus till rätt öppningsknapp. Kravets sparmål och associationer bevaras vid redigering."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/form-associations.spec.ts",
      "title": "chromium > LIFE-01B/A11Y-02: association drafts, fixed groups and nested creation persist through requirement save",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Val i underdialogerna följer med när användaren sparar kravet."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Val i underdialogerna följer med när användaren
  sparar kravet.
  [form-associations.spec.ts](../../tests/integration/requirements/form-associations.spec.ts)
  ”chromium > LIFE-01B/A11Y-02: association drafts, fixed groups and nested
  creation persist through requirement save”.

**Steg:**

1. Öppna ett nytt krav.
1. Öppna `Välj` vid Kravpaket och Normreferenser med Enter.
1. Kontrollera att fokus flyttas in direkt och stannar i väljaren med Tab och
   Skift+Tab.
1. Markera objekt, sök och avbryt.
1. Öppna igen och kontrollera att det tidigare urvalet gäller.
1. Tillämpa med `Välj` och öppna igen.
1. Avmarkera en tidigare vald rad; raden ska stanna i `Redan valda` tills
   dialogen stängs.
1. Kontrollera räknarens text med noll, ett och två markerade objekt.

Skapa ett nytt paket med namn och syfte samt en normreferens med obligatoriska
fält från respektive väljdialog. Använd en unik formell referens, till exempel
`SFS 2026:12345`, och lämna Normreferens-ID och Version tomma. Kontrollera
ansvarssammanfattningen för paketet. Avbryt först den översta dialogen och
kontrollera fokus och sökning.
Skriv ett namn och välj Avbryt. Gå runt i bekräftelsen med Tab och Skift+Tab.
Kontrollera med skärmläsare att sidans innehåll och underliggande dialoger
inte går att nå. Neka kasseringen med Escape och kontrollera att namnet finns
kvar och att fokus återgår till Avbryt i skapandedialogen. Under en långsam
sparning ska Tab stanna i dialogen även när kontroller är inaktiverade och
Escape får inte avbryta sparningen.
Spara därefter ett nytt objekt medan sökningen döljer det. Läs notisen, rensa
sökningen och kontrollera att objektet är markerat sist i `Redan valda`.
Avbryt väljdialogen, öppna igen och välj det nya objektet. Spara kravet med
`Detaljsida`, öppna redigering och kontrollera sparade val. Ändra kravtexten
och spara med `Listvy`.

**Förväntat resultat:**

- Endast `Välj` tillämpar urvalet. Sökning bevarar
  markeringar och rader byter inte grupp medan dialogen är öppen. Nya objekt
  sparas direkt och finns kvar även när urvalet avbryts. Normreferensen behåller
  sin formella referens, får ett genererat ID och sparas med tom version.
  Avbryt och Escape återför fokus till rätt öppningsknapp. Kravets sparmål och
  associationer bevaras vid redigering.

<a id="life-01c"></a>

### LIFE-01C: använd kravformulärets väljare med tangentbord

**Syfte:** Nå och använda båda väljarna på bred och smal skärm.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Öppna formuläret för ett nytt krav i ett område där du
får skapa krav.
Prova 320 px med infälld navigation samt 1440 och 1920 px med infälld och
utfälld navigation. Använd båda teman. På smal skärm ska alla kontroller gå
att nå. På bred skärm ska fokus återgå till rätt väljare.

**Kräver mänsklig observation:** Prova både kravpaket och normreferenser. Läs
de långa namnen, välj ett objekt och ta bort dess märke med tangentbordet.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Prova både kravpaket och normreferenser. Läs de långa namnen, välj ett objekt och ta bort dess märke med tangentbordet."
  },
  "reference": "Prova 320 px med infälld navigation samt 1440 och 1920 px med infälld och utfälld navigation. Använd båda teman. På smal skärm ska alla kontroller gå att nå. På bred skärm ska fokus återgå till rätt väljare.",
  "outcomes": [
    "Fält, hjälp och avslutande kontroller går att nå. Tab stannar i dialogen och fokus återgår till väljknappen efter stängning. Långa namn och listor går att läsa och rulla. Märken kan tas bort separat."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/form-associations.spec.ts",
      "title": "chromium > LIFE-01C: form and selector geometry at 320px with both themes and navigation states",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Med infälld navigation i båda teman ryms formuläret utan sidledsrullning. Tab stannar i väljaren och Escape återför fokus."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/form-associations.spec.ts",
      "title": "chromium > LIFE-01C: form and selector geometry at 1440px with both themes and navigation states",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Med infälld och utfälld navigation i båda teman ryms formuläret utan sidledsrullning. Tab stannar i väljaren och Escape återför fokus."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/form-associations.spec.ts",
      "title": "chromium > LIFE-01C: form and selector geometry at 1920px with both themes and navigation states",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Med infälld och utfälld navigation i båda teman ryms formuläret utan sidledsrullning. Tab stannar i väljaren och Escape återför fokus."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Med infälld navigation i båda teman ryms
  formuläret utan sidledsrullning. Tab stannar i väljaren och Escape återför
  fokus.
  [form-associations.spec.ts](../../tests/integration/requirements/form-associations.spec.ts)
  ”chromium > LIFE-01C: form and selector geometry at 320px with both themes
  and navigation states”.

- Utveckling · användarflöde. Med infälld och utfälld navigation i båda teman
  ryms formuläret utan sidledsrullning. Tab stannar i väljaren och Escape
  återför fokus.
  [form-associations.spec.ts](../../tests/integration/requirements/form-associations.spec.ts)
  ”chromium > LIFE-01C: form and selector geometry at 1440px with both themes
  and navigation states”.
- Utveckling · användarflöde. Med infälld och utfälld navigation i båda teman
  ryms formuläret utan sidledsrullning. Tab stannar i väljaren och Escape
  återför fokus.
  [form-associations.spec.ts](../../tests/integration/requirements/form-associations.spec.ts)
  ”chromium > LIFE-01C: form and selector geometry at 1920px with both themes
  and navigation states”.

**Steg:**

1. Öppna ett nytt krav, nå båda väljknapparna med Tab och öppna dem med Enter.
1. Navigera genom sökning, kryssrutor och knappar.
1. Läs paketens syften och normreferensernas fullständiga namn.
1. Tillämpa val och läs märkets tooltip med mus och tangentbord.
1. Stäng dialogerna med Escape.
1. Upprepa på mobil, med utfälld och infälld navigation samt i ljust och mörkt
   tema.

**Förväntat resultat:**

- Fält, hjälp och avslutande kontroller går att nå.
  Tab stannar i dialogen och fokus återgår till väljknappen efter stängning.
  Långa namn och listor går att läsa och rulla. Märken kan tas bort separat.

<a id="life-02"></a>

### LIFE-02: validera obligatoriska fält vid skapande

**Syfte:** Se vad som behöver fyllas i innan ett nytt krav kan sparas.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Öppna formuläret för ett nytt krav i ett område där du
får skapa krav.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Formuläret visar fel när obligatoriska
uppgifter saknas och inget krav skickas.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-02: incomplete
requirement creation stays client-side invalid”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-02: incomplete requirement creation stays client-side invalid",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Formuläret visar fel när obligatoriska uppgifter saknas och inget krav skickas."
  },
  "reference": "Öppna formuläret för ett nytt krav i ett område där du får skapa krav.",
  "outcomes": [
    "Obligatoriska fält är markerade med asterisk, fältfel visas och inget krav skapas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Kontrollera att ett helt oförändrat formulär inte kan skickas.
1. Gör sedan en ofullständig ändring, till exempel fyll kravtext men lämna ett
   annat obligatoriskt fält tomt, och försök skicka.

**Förväntat resultat:**

- Obligatoriska fält är markerade med asterisk,
  fältfel visas och inget krav skapas.

<a id="life-03"></a>

### LIFE-03: skicka utkast till granskning

**Syfte:** Kontrollera åtgärderna medan kravversionen går från utkast till
granskning.

**Användare:** Administratören `ada.admin`, som saknar rollen granskare.

**Förutsättningar:** Skapa ett tillfälligt krav i utkast. Använd ett
nätverksverktyg som kan pausa och släppa en enskild förfrågan.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Utkastet övergår till granskning och
åtgärderna följer det nya läget.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-03: draft requirement
can be sent to review from the UI”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-03: draft requirement can be sent to review from the UI",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Utkastet övergår till granskning och åtgärderna följer det nya läget."
  },
  "reference": "Skapa ett tillfälligt krav i utkast. Använd ett nätverksverktyg som kan pausa och släppa en enskild förfrågan.",
  "outcomes": [
    "Medan svaret väntar är `Dela` inaktiverad och `Granskning ↗` saknas. När svaret kommer är `Granskning` aktuellt steg och `Dela` går att använda igen. Varken `Granskning ↗`, `Publicera ↗` eller `Redigera` visas för administratören."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna utkastet i kravbiblioteket och invänta knappen `Granskning ↗`.
2. Pausa nästa förfrågan till `/api/requirement-statuses` och välj
   `Granskning ↗`. Kontrollera åtgärderna medan svaret väntar.
3. Släpp förfrågan och kontrollera aktuellt steg och tillgängliga åtgärder.

**Förväntat resultat:**

- Medan svaret väntar är `Dela` inaktiverad och
  `Granskning ↗` saknas. När svaret kommer är `Granskning` aktuellt steg och
  `Dela` går att använda igen. Varken `Granskning ↗`, `Publicera ↗` eller
  `Redigera` visas för administratören.

<a id="life-04"></a>

### LIFE-04: återför granskningskrav till utkast

**Syfte:** Låt granskaren återföra kravversionen till författaren för ny
redigering.

**Användare:** `ada.admin` för förberedelsen och `rita.reviewer` för
granskarens beslut.

**Förutsättningar:** Skapa ett eget krav och låt författaren skicka utkastet
till granskning innan Rita öppnar det.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Granskaren kan återföra en kravversion
till utkast.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-04/AUTHZ-09: requirement
in review can be returned to draft from the UI by a Reviewer”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-04/AUTHZ-09: requirement in review can be returned to draft from the UI by a Reviewer",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren kan återföra en kravversion till utkast."
  },
  "reference": "Skapa ett eget krav och låt författaren skicka utkastet till granskning innan Rita öppnar det.",
  "outcomes": [
    "Kravet blir utkast igen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna krav i granskning och välj återför till utkast.

**Förväntat resultat:**

- Kravet blir utkast igen.

<a id="life-05"></a>

### LIFE-05: godkänn och publicera granskat krav

**Syfte:** Publicera den granskade versionen och följ föregångaren i
historiken.

**Användare:** `ada.admin` för förberedelsen och `rita.reviewer` för
granskarens beslut.

**Förutsättningar:** Skapa ett eget krav och låt författaren skicka utkastet
till granskning innan Rita öppnar det.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Granskaren kan publicera en kravversion
som väntar på granskning.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-05/AUTHZ-09: requirement
in review can be published from the UI by a Reviewer”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-05/AUTHZ-09: requirement in review can be published from the UI by a Reviewer",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren kan publicera en kravversion som väntar på granskning."
  },
  "reference": "Skapa ett eget krav och låt författaren skicka utkastet till granskning innan Rita öppnar det.",
  "outcomes": [
    "Den nya kravversionen blir publicerad och den tidigare publicerade kravversionen blir arkiverad i samma publiceringsåtgärd."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/lifecycle.spec.ts",
      "title": "chromium > Requirement lifecycle manual cases > LIFE-05: publishing a successor archives the previous published version",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den nya publicerade versionen ersätter den tidigare, som arkiveras."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Den nya publicerade versionen ersätter den
  tidigare, som arkiveras.
  [lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
  ”chromium > Requirement lifecycle manual cases > LIFE-05: publishing a
  successor archives the previous published version”.

**Steg:**

1. Öppna krav i granskning och godkänn publicering.
1. Om kravet har en tidigare publicerad version, öppna historiken efter
   publiceringen.

**Förväntat resultat:**

- Den nya kravversionen blir publicerad och den tidigare
  publicerade kravversionen blir arkiverad i samma publiceringsåtgärd.

<a id="life-06"></a>

### LIFE-06: skapa ny utkastversion från publicerat krav

**Syfte:** Redigera vidare medan läsaren fortfarande har tillgång till
publicerad text.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd en egen publicerad kravversion. Använd ett nytt
krav för varje förlopp som ändrar eller avslutar versionen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Ändring av ett publicerat krav skapar en
ny utkastversion.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-06: editing a published
requirement creates a new draft version”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-06: editing a published requirement creates a new draft version",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ändring av ett publicerat krav skapar en ny utkastversion."
  },
  "reference": "Använd en egen publicerad kravversion. Använd ett nytt krav för varje förlopp som ändrar eller avslutar versionen.",
  "outcomes": [
    "En ny utkastversion skapas utan att historiken tappas. Standarddetaljen visar fortfarande den publicerade kravtexten och exponerar inte utkastets kravtext. Arkivering är inte tillgänglig eller avvisas medan den nyare utkastversionen finns."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett publicerat krav, notera den publicerade kravtexten och skapa en ny
   version med en tydligt annan kravtext.
1. Öppna kravets standarddetalj utan versionsnummer och försök starta
   arkivering.

**Förväntat resultat:**

- En ny utkastversion skapas utan att historiken tappas.
  Standarddetaljen visar fortfarande den publicerade kravtexten och exponerar
  inte utkastets kravtext. Arkivering är inte tillgänglig eller avvisas medan
  den nyare utkastversionen finns.

<a id="life-07"></a>

### LIFE-07: återställ arkiverad kravversion

**Syfte:** Gör en arkiverad version tillgänglig för fortsatt arbete.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Förbered en arkiverad version. För jämförelsen behövs
också ett krav med en nyare version.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. En arkiverad kravversion kan återställas
från gränssnittet.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-07: restores an archived
requirement version through the UI”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-07: restores an archived requirement version through the UI",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "En arkiverad kravversion kan återställas från gränssnittet."
  },
  "reference": "Förbered en arkiverad version. För jämförelsen behövs också ett krav med en nyare version.",
  "outcomes": [
    "Den arkiverade kravversionen förblir skrivskyddad. Återskapandet skapar en ny utkastversion med den valda versionens innehåll och lämnar den arkiverade versionen oförändrad. Om kravet saknar publicerad version och har en arkiverad föregångare fortsätter det att visas med beräknad kravstatus `Arkiverad` medan den nya utkastversionen väntar."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett arkiverat krav, kontrollera att kravversionen inte kan redigeras
   och välj `Återskapa version`.
1. Kontrollera även ett arkiverat krav som redan har en ny utkastversion.

**Förväntat resultat:**

- Den arkiverade kravversionen förblir skrivskyddad.
  Återskapandet skapar en ny utkastversion med den valda versionens innehåll
  och lämnar den arkiverade versionen oförändrad. Om kravet saknar publicerad
  version och har en arkiverad föregångare fortsätter det att visas med
  beräknad kravstatus `Arkiverad` medan den nya utkastversionen väntar.

<a id="life-08"></a>

### LIFE-08: avbryt initiering av arkivering

**Syfte:** Behåll ett publicerat krav när författaren ångrar arkiveringen.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd en egen publicerad kravversion. Använd ett nytt
krav för varje förlopp som ändrar eller avslutar versionen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Avbruten arkivering lämnar den publicerade
versionen oförändrad.
[lifecycle.spec.ts](../../tests/integration/archiving/lifecycle.spec.ts)
”chromium > Archive lifecycle — desktop (1440×1200) > LIFE-08: cancels archive
initiation without changing Published state”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/archiving/lifecycle.spec.ts",
    "title": "chromium > Archive lifecycle — desktop (1440×1200) > LIFE-08: cancels archive initiation without changing Published state",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Avbruten arkivering lämnar den publicerade versionen oförändrad."
  },
  "reference": "Använd en egen publicerad kravversion. Använd ett nytt krav för varje förlopp som ändrar eller avslutar versionen.",
  "outcomes": [
    "Kravet förblir oförändrat."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Starta arkivering och avbryt bekräftelsen.

**Förväntat resultat:**

- Kravet förblir oförändrat.

<a id="life-09"></a>

### LIFE-09: godkänn arkivering efter ett avbrutet godkännande

**Syfte:** Slutför granskarens godkännande av en begärd arkivering.

**Användare:** `ada.admin` för förberedelsen och `rita.reviewer` för
granskarens beslut.

**Förutsättningar:** Använd en egen publicerad kravversion. Använd ett nytt
krav för varje förlopp som ändrar eller avslutar versionen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Granskaren kan avbryta och sedan godkänna
arkiveringen.
[lifecycle.spec.ts](../../tests/integration/archiving/lifecycle.spec.ts)
”chromium > Archive lifecycle — desktop (1440×1200) > reviewer archive
decisions > LIFE-09: approves archiving after cancelling the approval once”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/archiving/lifecycle.spec.ts",
    "title": "chromium > Archive lifecycle — desktop (1440×1200) > reviewer archive decisions > LIFE-09: approves archiving after cancelling the approval once",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren kan avbryta och sedan godkänna arkiveringen."
  },
  "reference": "Använd en egen publicerad kravversion. Använd ett nytt krav för varje förlopp som ändrar eller avslutar versionen.",
  "outcomes": [
    "Endast den bekräftade arkiveringen genomförs."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Starta arkivering, avbryt, starta igen och bekräfta.

**Förväntat resultat:**

- Endast den bekräftade arkiveringen genomförs.

<a id="life-10"></a>

### LIFE-10: avbryt arkivering efter avbruten åtgärd

**Syfte:** Låt granskaren avbryta arkiveringen och kontrollera kravets
slutläge.

**Användare:** `ada.admin` för förberedelsen och `rita.reviewer` för
granskarens beslut.

**Förutsättningar:** Använd en egen publicerad kravversion. Använd ett nytt
krav för varje förlopp som ändrar eller avslutar versionen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Granskaren kan lämna bekräftelsen och
sedan avbryta arkiveringen.
[lifecycle.spec.ts](../../tests/integration/archiving/lifecycle.spec.ts)
”chromium > Archive lifecycle — desktop (1440×1200) > reviewer archive
decisions > LIFE-10: cancels archiving after cancelling the cancellation
once”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/archiving/lifecycle.spec.ts",
    "title": "chromium > Archive lifecycle — desktop (1440×1200) > reviewer archive decisions > LIFE-10: cancels archiving after cancelling the cancellation once",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren kan lämna bekräftelsen och sedan avbryta arkiveringen."
  },
  "reference": "Använd en egen publicerad kravversion. Använd ett nytt krav för varje förlopp som ändrar eller avslutar versionen.",
  "outcomes": [
    "Status följer den slutligt bekräftade åtgärden."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Testa flödet för att avbryta pågående arkivering och bekräfta först andra
   gången.

**Förväntat resultat:**

- Status följer den slutligt bekräftade åtgärden.

<a id="life-11"></a>

### LIFE-11: detaljrapporter finns per status

**Syfte:** Jämför rapportmenyn och åtkomsten med kravversionens status.

**Användare:** `ada.admin` och `noah.noroles` (utan uppdrag).

**Förutsättningar:** Förbered krav med versionshistorik och minst en genomförd
granskning.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Rapportmenyn visar alternativen för
kravets status.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-11: authorized report
menu matches requirement status”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-11: authorized report menu matches requirement status",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Rapportmenyn visar alternativen för kravets status."
  },
  "reference": "Förbered krav med versionshistorik och minst en genomförd granskning.",
  "outcomes": [
    "Tillgängliga rapporter matchar kravets status. Rapporter för historik, granskning, kombinerad granskning och förslagshistorik går bara att hämta när användaren har åtkomst till kravets historik."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/00-report-pdf/authorization-boundaries.spec.ts",
      "title": "chromium > REQ-10/LIFE-11/SPEC-10d/AUTH-10/AUTH-11: report PDFs enforce published and history boundaries",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Historikrapporten kräver åtkomst till den begärda versionen."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · API-kontroll. Historikrapporten kräver åtkomst till den
  begärda versionen.
  [authorization-boundaries.spec.ts](../../tests/integration/00-report-pdf/authorization-boundaries.spec.ts)
  ”chromium > REQ-10/LIFE-11/SPEC-10d/AUTH-10/AUTH-11: report PDFs enforce
  published and history boundaries”.

**Steg:**

1. Kontrollera rapportåtkomst för ett publicerat krav och försök hämta rapport
   för historik, granskning, kombinerad granskning och förslagshistorik utan
   åtkomst till historik.

**Förväntat resultat:**

- Tillgängliga rapporter matchar kravets status.
  Rapporter för historik, granskning, kombinerad granskning och förslagshistorik
  går bara att hämta när användaren har åtkomst till kravets historik.

<a id="life-12"></a>

### LIFE-12: utkastbyte av kravpaketsmedlemskap bevarar publicerad föregångare

**Syfte:** Följ paketmedlemskapet före och efter publicering av nästa version.

**Användare:** `ada.admin` för förberedelsen och `rita.reviewer` för
granskarens beslut.

**Förutsättningar:** Använd en egen publicerad kravversion. Använd ett nytt
krav för varje förlopp som ändrar eller avslutar versionen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Vid publicering följer paketmedlemskapet
den nya versionen.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-12: publication replaces
practical package membership”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-12: publication replaces practical package membership",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Vid publicering följer paketmedlemskapet den nya versionen."
  },
  "reference": "Använd en egen publicerad kravversion. Använd ett nytt krav för varje förlopp som ändrar eller avslutar versionen.",
  "outcomes": [
    "Före publicering visar kravpaketet fortfarande den publicerade föregångaren. Ett opublicerat utkast med annat paketval ersätter inte den publicerade kravversionens praktiska paketmedlemskap. Efter publicering visar det gamla paketet inte längre kravet och det nya paketet visar den nya publicerade kravversionen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Skapa eller välj ett publicerat krav som ingår i ett kravpaket.
1. Skapa en ny utkastversion med ett annat kravpaketsval.
1. Öppna kravpaketslistans dialog för kopplade krav innan publicering.
1. Skicka sedan utkastet till granskning och publicera det.
1. Öppna båda kravpaketens listor över kopplade krav.

**Förväntat resultat:**

- Före publicering visar kravpaketet fortfarande den
  publicerade föregångaren. Ett opublicerat utkast med annat paketval ersätter
  inte den publicerade kravversionens praktiska paketmedlemskap. Efter
  publicering visar det gamla paketet inte längre kravet och det nya paketet
  visar den nya publicerade kravversionen.

<a id="life-13"></a>

### LIFE-13: arkivering utan efterträdare bevarar pakethistorik

**Syfte:** Hitta kravet via dess tidigare paket efter arkivering.

**Användare:** `ada.admin` för förberedelsen och `rita.reviewer` för
granskarens beslut.

**Förutsättningar:** Använd en egen publicerad kravversion. Använd ett nytt
krav för varje förlopp som ändrar eller avslutar versionen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Det arkiverade kravets tidigare
paketmedlemskap visas.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-13: package membership
remains visible for the archived package-history fixture”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-13: package membership remains visible for the archived package-history fixture",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Det arkiverade kravets tidigare paketmedlemskap visas."
  },
  "reference": "Använd en egen publicerad kravversion. Använd ett nytt krav för varje förlopp som ändrar eller avslutar versionen.",
  "outcomes": [
    "Den arkiverade kravversionens paketkoppling bevaras som historik och arkiveringsanropet kan göras utan efterträdare. Kravet visas inte längre i paketets praktiska lista."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Skapa eller välj ett publicerat krav som ingår i ett kravpaket.
1. Arkivera kravet utan att först skapa en ny kravversion, godkänn arkiveringen
   och öppna den arkiverade kravversionens historik.
1. Öppna därefter paketets praktiska lista över kopplade eller användbara krav.

**Förväntat resultat:**

- Den arkiverade kravversionens paketkoppling bevaras
  som historik och arkiveringsanropet kan göras utan efterträdare. Kravet visas
  inte längre i paketets praktiska lista.

<a id="life-14"></a>

### LIFE-14: svenska gransknings- och historikrapporter är lokaliserade

**Syfte:** Läs versionsändringar och datum på svenska i PDF-rapporterna.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Förbered krav med versionshistorik och minst en genomförd
granskning.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Gransknings- och historikrapporterna
använder svenska texter.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-14/LIFE-15: report PDFs
support Swedish and English locales”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-14/LIFE-15: report PDFs support Swedish and English locales",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Gransknings- och historikrapporterna använder svenska texter."
  },
  "reference": "Förbered krav med versionshistorik och minst en genomförd granskning.",
  "outcomes": [
    "Metadataändringarnas rubrik och kolumner samt tidslinjens datumetiketter visas på svenska. Skapat datum visas endast när inget publicerat, arkiverat eller redigerat datum finns för tidslinjeposten. Tidigare och ny prioritet visas separat som P-kod, tankstreck och svenskt namn."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Välj svenska och skapa PDF för granskningsrapport, kombinerad
   granskningsrapport och historikrapport.
1. Använd kravversioner som visar metadataändringar, en ändrad prioritet samt
   publicerat, arkiverat, redigerat och skapat datum.

**Förväntat resultat:**

- Metadataändringarnas rubrik och kolumner samt
  tidslinjens datumetiketter visas på svenska. Skapat datum visas endast när
  inget publicerat, arkiverat eller redigerat datum finns för tidslinjeposten.
  Tidigare och ny prioritet visas separat som P-kod, tankstreck och svenskt namn.

<a id="life-15"></a>

### LIFE-15: engelska gransknings- och historikrapporter förblir engelska

**Syfte:** Läs versionsändringar och datum på engelska i PDF-rapporterna.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Förbered krav med versionshistorik och minst en genomförd
granskning.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Gransknings- och historikrapporterna
använder engelska texter.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-14/LIFE-15: report PDFs
support Swedish and English locales”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-14/LIFE-15: report PDFs support Swedish and English locales",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Gransknings- och historikrapporterna använder engelska texter."
  },
  "reference": "Förbered krav med versionshistorik och minst en genomförd granskning.",
  "outcomes": [
    "Metadataändringarnas rubrik och kolumner samt tidslinjens datumetiketter visas på engelska. Datumurvalet är oförändrat från det svenska testfallet och inga svenska strukturetiketter visas. Prioriteten visas med samma P-kod och sitt engelska namn."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Välj engelska och skapa PDF för review report, combined review report och
   history report med samma slags metadataändringar och livscykeldatum som i
   LIFE-14.

**Förväntat resultat:**

- Metadataändringarnas rubrik och kolumner samt
  tidslinjens datumetiketter visas på engelska. Datumurvalet är oförändrat från
  det svenska testfallet och inga svenska strukturetiketter visas. Prioriteten
  visas med samma P-kod och sitt engelska namn.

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

Utveckling · användarflöde. Det sparade kravet öppnas och dess skapande syns i
åtgärdsloggen på skrivbordet.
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

Utveckling · användarflöde. Nekad navigering behåller inmatningen. Bekräftad
navigering lämnar formuläret.
[create.spec.ts](../../tests/integration/requirements/create.spec.ts)
”chromium > Requirement creation > LIFE-01D: new requirement preserves input
when departure is declined”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/create.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Nekad navigering behåller inmatningen. Bekräftad navigering lämnar formuläret.",
    "caseId": "LIFE-01D"
  },
  "reference": "Ett kravområde och ett aktivt kravpaket finns.",
  "outcomes": [
    "Nekad kassering behåller formuläret, alla texter och val. Bekräftad kassering når kravunderlagslistan, den andra språkversionens nya formulär respektive kravbiblioteket utan en andra bekräftelse. Dialogen använder svenska respektive engelska enligt formulärets språk."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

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

Utveckling · användarflöde. Ett orört eller återställt formulär går att lämna
direkt.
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

Utveckling · användarflöde. Omladdning och stängning kräver bekräftelse när
formuläret har ändrats.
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

Utveckling · användarflöde. Valideringsfel och misslyckat sparande behåller
inmatningen och skyddet för osparade ändringar.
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

Utveckling · användarflöde. Avbryt utan föregående sida behåller inmatningen
och skyddet.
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

Utveckling · användarflöde. Bekräftat avbrott återgår till föregående sida på
annat ursprung.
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

Utveckling · användarflöde. Förflyttning till ett annat fragment behåller
skyddet för senare navigering och omladdning.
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

### LIFE-01A: Spara ett påbörjat krav när en katalog blir tillgänglig igen

**Syfte:** Behåll text och val medan du försöker läsa in kategorierna på nytt.

**Användare:** `ada.admin` (administratör).

**Förutsättningar:** Använd ett testområde där du får skapa och ta bort egna
utkast. Börja med ett tomt kravformulär.

**Separat förberedelse:** Blockera `/api/requirement-categories` i
webbläsarens utvecklarverktyg. Använd testmiljöns proxy för att kunna pausa
och sedan släppa fram svaret från `/api/quality-characteristics` när du väljer
kravtyp. Ta bort båda reglerna efter provet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Kravtexten och området finns kvar efter ett nytt
försök och utkastet går att spara.
[create.spec.ts](../../tests/integration/requirements/create.spec.ts)
”LIFE-01A”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/create.spec.ts",
    "caseId": "LIFE-01A",
    "kind": "overlap",
    "coverage": "full",
    "purpose": "Kravtexten och området finns kvar efter ett nytt försök och utkastet går att spara."
  },
  "reference": "Använd ett testområde där du får skapa och ta bort egna utkast. Börja med ett tomt kravformulär.",
  "outcomes": [
    "Formuläret anger vilken katalog som saknas. Kategori och Spara är spärrade. Fokus återgår till Försök igen om nästa försök också misslyckas.",
    "När kategorierna går att läsa finns text och område kvar. Spara blir tillgänglig när egenskaperna för vald kravtyp har lästs in. Det sparade utkastet visar din kravtext."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Nytt krav** i kravbiblioteket. Skriv en igenkännbar kravtext och
   välj ett kravområde.
1. Läs felmeddelandet om kategorier. Kontrollera om du kan välja kategori
   eller spara. Välj **Försök igen** medan blockeringen är kvar.
1. Ta bort blockeringen och välj **Försök igen**. Kontrollera kategorifältet,
   texten och det valda området.
1. Pausa svaret för kvalitetsegenskaper enligt förberedelsen. Välj en kravtyp
   och kontrollera **Spara**. Släpp fram svaret. Välj **Spara** och läs
   kravtexten i den öppna detaljvyn. Ta bort testutkastet.

**Förväntat resultat:**

- Formuläret anger vilken katalog som saknas. Kategori och Spara är spärrade.
  Fokus återgår till Försök igen om nästa försök också misslyckas.
- När kategorierna går att läsa finns text och område kvar. Spara blir
  tillgänglig när egenskaperna för vald kravtyp har lästs in. Det sparade
  utkastet visar din kravtext.

De andra formulärproven från LIFE-01A finns i [LIFE-22](#life-22) för
arkiverade val, [LIFE-23](#life-23) för högsta antal val och
[LIFE-24](#life-24) för utgången session.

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
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Val i underdialogerna följer med när användaren sparar kravet.",
      "caseId": "LIFE-01B"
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
  ”chromium > LIFE-01B: association drafts, fixed groups and nested creation
  persist through requirement save”.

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
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Med infälld navigation i båda teman ryms formuläret utan sidledsrullning. Tab stannar i väljaren och Escape återför fokus. Med infälld och utfälld navigation i båda teman ryms formuläret utan sidledsrullning. Tab stannar i väljaren och Escape återför fokus.",
      "caseId": "LIFE-01C"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Med infälld navigation i båda teman ryms
  formuläret utan sidledsrullning. Tab stannar i väljaren och Escape återför
  fokus. Med infälld och utfälld navigation i båda teman ryms formuläret utan
  sidledsrullning. Tab stannar i väljaren och Escape återför fokus.
  [form-associations.spec.ts](../../tests/integration/requirements/form-associations.spec.ts)
  ”chromium > LIFE-01C: form selectors remain usable across widths, themes and
  navigation states”.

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

Utveckling · användarflöde. Formuläret visar fel när obligatoriska uppgifter
saknas och inget krav skickas.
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

Utveckling · användarflöde. Utkastet övergår till granskning och åtgärderna
följer det nya läget.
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

Utveckling · användarflöde. Granskaren kan återföra en kravversion till
utkast.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-04: requirement in
review can be returned to draft from the UI by a Reviewer”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren kan återföra en kravversion till utkast.",
    "caseId": "LIFE-04"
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

Utveckling · användarflöde. Den nya publicerade versionen ersätter den
tidigare, som arkiveras.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-05: publishing a
successor archives the previous published version”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "title": "chromium > Requirement lifecycle manual cases > LIFE-05: publishing a successor archives the previous published version",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Den nya publicerade versionen ersätter den tidigare, som arkiveras."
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
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan publicera en kravversion som väntar på granskning.",
      "caseId": "LIFE-21"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Granskaren kan publicera en kravversion som
  väntar på granskning.
  [lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
  ”chromium > Requirement lifecycle manual cases > LIFE-21: requirement in
  review can be published from the UI by a Reviewer”.

**Steg:**

1. Öppna krav i granskning och godkänn publicering.
1. Om kravet har en tidigare publicerad version, öppna historiken efter
   publiceringen.

**Förväntat resultat:**

- Den nya kravversionen blir publicerad och den tidigare
  publicerade kravversionen blir arkiverad i samma publiceringsåtgärd.

**Driftobservation i utvecklingsmiljön:**

- Kontrollera att publiceringen i användargränssnittet ger ett avslutat
  REST-försök med bekräftad skrivning i Grafana.
- Vid ett kontrollerat svarsfel efter publicering, kopiera referensen och
  UTC-tiden från användarens besked. Be behörig support att hitta den
  skyddade posten och kontrollera den publicerade versionen och
  Åtgärdsloggen innan försöket upprepas.
  [Driftövervakning av skrivförsök](../operations/write-observability.md)

<a id="life-06"></a>

### LIFE-06: skapa ny utkastversion från publicerat krav

**Syfte:** Redigera vidare medan läsaren fortfarande har tillgång till
publicerad text.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Använd en egen publicerad kravversion. Använd ett nytt
krav för varje förlopp som ändrar eller avslutar versionen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Ändring av ett publicerat krav skapar en ny
utkastversion.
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

Utveckling · användarflöde. En arkiverad kravversion kan återställas från
gränssnittet.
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

Utveckling · användarflöde. Avbruten arkivering lämnar den publicerade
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

Utveckling · användarflöde. Granskaren kan avbryta och sedan godkänna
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

Utveckling · användarflöde. Granskaren kan lämna bekräftelsen och sedan
avbryta arkiveringen.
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

Utveckling · användarflöde. Rapportmenyn visar alternativen för kravets
status.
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
      "kind": "api",
      "coverage": "partial",
      "purpose": "Historikrapporten kräver åtkomst till den begärda versionen.",
      "caseId": "SPEC-10d"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · API-kontroll. Historikrapporten kräver åtkomst till
  den begärda versionen.
  [authorization-boundaries.spec.ts](../../tests/integration/00-report-pdf/authorization-boundaries.spec.ts)
  ”chromium > SPEC-10d: report PDFs enforce published and history boundaries”.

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

Utveckling · användarflöde. Vid publicering följer paketmedlemskapet den nya
versionen.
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

Utveckling · användarflöde. Det arkiverade kravets tidigare paketmedlemskap
visas.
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

### LIFE-14: Läs granskningsrapport och historik på engelska och svenska

**Syfte:** Kontrollera att samma krav och version visas med rätt språk i de
tre PDF-rapporterna.

**Användare:** `ada.admin` (administratör).

**Förutsättningar:** Använd ett publicerat testkrav med prioritet P3 som får
redigeras. Börja i svensk vy.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Granskningsrapporten, den kombinerade rapporten
och historiken följer det valda språket.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”LIFE-14”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "caseId": "LIFE-14",
    "kind": "overlap",
    "coverage": "full",
    "purpose": "Granskningsrapporten, den kombinerade rapporten och historiken följer det valda språket."
  },
  "reference": "Använd ett publicerat testkrav med prioritet P3 som får redigeras. Börja i svensk vy.",
  "outcomes": [
    "Båda språken visar samma krav-ID och version. Prioriteten ändras från P3 till P4. På engelska står det bland annat ”Metadata Changes”, ”Category” och ”P4 – High”. På svenska står det ”Metadataändringar”, ”Kategori” och ”P4 – Hög”.",
    "Historiken skiljer den publicerade versionen från versionen som granskas. Jämför publicerat, arkiverat och redigerat datum för varje version. Skapat datum visas när de andra datumen saknas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravet och välj **Redigera**. Ändra kravtexten, välj kategorin
   **IT-krav** och prioritet P4. Spara och skicka den nya versionen till
   **Granskning**.
1. Byt språk till engelska. Öppna **Reports** i kravdetaljen och ladda ned
   **Review Report** och **History Report**. Markera samma krav i biblioteket
   och hämta **Combined Review Report**.
1. Öppna filerna. Jämför krav-ID, kategori, prioritet och versionshistorik.
   Byt tillbaka till svenska och hämta **Granskningsrapport**,
   **Historikrapport** och **Kombinerad granskningsrapport** för samma krav.

**Förväntat resultat:**

- Båda språken visar samma krav-ID och version. I båda granskningsrapporterna
  ska samma rad visa fältet Prioritet, P3 under **Tidigare** och P4 under
  **Nytt**. På engelska står det **Priority**, **Previous** och **New**.
  På engelska står det också **Metadata Changes**, **Category** och
  **P4 – High**. På svenska står det **Metadataändringar**, **Kategori**
  och **P4 – Hög**.
- Historiken skiljer den publicerade versionen från versionen som granskas.
  Jämför publicerat, arkiverat och redigerat datum för varje version. Skapat
  datum visas när de andra datumen saknas.

<a id="life-15"></a>

Det engelska rapportprovet som tidigare hette LIFE-15 ingår i
[LIFE-14](#life-14).

<a id="life-22"></a>

### LIFE-22: ta bort arkiverade val från ett krav

**Syfte:** Ta bort ett arkiverat kravpaket och en arkiverad normreferens från
ett befintligt kravutkast.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Skapa ett eget kravutkast med ett tillfälligt kravpaket
och en tillfällig normreferens. Lägg till båda medan de är aktiva. Arkivera
sedan paketet och normreferensen i Kravbiblioteksförvaltning.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Arkiverade val kan tas bort från det sparade
kravet och erbjuds inte vid nästa val.
[form-associations.spec.ts](../../tests/integration/requirements/form-associations.spec.ts)
(`LIFE-22`).

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/form-associations.spec.ts",
    "caseId": "LIFE-22",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Arkiverade val kan tas bort från det sparade kravet och erbjuds inte vid nästa val."
  },
  "reference": "Skapa ett eget kravutkast med ett tillfälligt kravpaket och en tillfällig normreferens. Lägg till båda medan de är aktiva. Arkivera sedan paketet och normreferensen i Kravbiblioteksförvaltning.",
  "outcomes": [
    "Båda valen visas som Arkiverad före borttagningen. De visas inte bland valen efteråt.",
    "Aktiva kravpaket och normreferenser kan fortfarande väljas. Kravutkastet sparas utan de arkiverade valen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravets redigering och välj **Välj kravpaket**. Hitta det arkiverade
   paketet i **Redan valda**. Avmarkera det och välj **Välj**.
2. Öppna paketväljaren igen. Sök efter paketets namn. Rensa sökningen och
   kontrollera att minst ett aktivt paket går att välja. Stäng väljaren med
   **Avbryt**.
3. Upprepa för den arkiverade normreferensen med **Välj normreferenser**.
   Spara kravet och öppna redigeringen igen.
4. Ta bort det tillfälliga kravutkastet och de två testposterna efter provet.

**Förväntat resultat:**

- Båda valen visas som Arkiverad före borttagningen. De visas inte bland valen
  efteråt.
- Aktiva kravpaket och normreferenser kan fortfarande väljas. Kravutkastet
  sparas utan de arkiverade valen.

<a id="life-23"></a>

### LIFE-23: byt ett val när fältet redan har 200 val

**Syfte:** Kontrollera att båda väljarna stoppar ett 201:a val och tillåter
att du byter ett redan valt värde.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Förbered 201 aktiva kravpaket och 201 aktiva
normreferenser med ett gemensamt sökprefix. Öppna ett nytt krav.

**Separat förberedelse:** Använd en lokal testmiljö på `localhost:3000`
med en engångsdatabas. Kör kommandot från repots rot. Det skapar 201 aktiva
poster av varje slag. Sök efter det prefix som skrivs ut. Kommandot behöver
kunna logga in med `ada.admin` enligt [API-anvisningarna](./forberedelser.md).

<!-- markdownlint-disable MD013 -->
```bash
(
  set -eu
  prefix="Valgrans-$(date +%s)"
  for i in $(seq -w 1 201); do
    name="$prefix-$i"
    package=$(printf '{"name":"%s","purposeAndScope":"Test av urvalsgräns"}' \
      "$name")
    norm=$(printf \
      '{"name":"%s","normReferenceId":"%s","type":"Standard","issuer":"PWT","reference":"PWT %s"}' \
      "$name" "$name" "$i")
    DEV_LOGIN_USER=ada.admin scripts/dev-curl.sh /api/requirement-packages \
      --fail --silent --show-error --json "$package" \
      -H 'X-Requested-With: XMLHttpRequest' -H 'Origin: http://localhost:3000' \
      > /dev/null
    DEV_LOGIN_USER=ada.admin scripts/dev-curl.sh /api/norm-references \
      --fail --silent --show-error --json "$norm" \
      -H 'X-Requested-With: XMLHttpRequest' -H 'Origin: http://localhost:3000' \
      > /dev/null
  done
  printf 'Sökprefix: %s\n' "$prefix"
)
```
<!-- markdownlint-enable MD013 -->

Det automatiska webbläsartestet tillhandahåller 201 testposter direkt till
väljaren. Provet gäller urvalet i formuläret och gör ingen sparning i databasen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Väljaren stoppar ett 201:a värde och låter
användaren ta bort ett val för att ge plats åt ett nytt.
[form-associations.spec.ts](../../tests/integration/requirements/form-associations.spec.ts)
(`LIFE-23`).

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/form-associations.spec.ts",
    "caseId": "LIFE-23",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Väljaren stoppar ett 201:a värde och låter användaren ta bort ett val för att ge plats åt ett nytt."
  },
  "reference": "Förbered 201 aktiva kravpaket och 201 aktiva normreferenser med ett gemensamt sökprefix. Öppna ett nytt krav.",
  "outcomes": [
    "Vid 200 val visas gränsen. Det sista värdet är inaktiverat och de redan valda värdena kan avmarkeras.",
    "När du avmarkerar ett värde kan du välja det sista värdet. Antalet blir 200 igen när ersättningen är vald."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Välj **Välj kravpaket**. Sök med prefixet för testposterna och markera de
   första 200 värdena. Se efter att det sista värdet är inaktiverat.
2. Avmarkera det första värdet och markera det sista. Välj **Välj**. Läs
   vägledningen vid kravpaketsfältet.
3. Upprepa i **Välj normreferenser**. De två fälten har var sin gräns.
4. Lämna formuläret utan att spara. Återställ engångsdatabasen efter provet.

**Förväntat resultat:**

- Vid 200 val visas gränsen. Det sista värdet är inaktiverat och de redan
  valda värdena kan avmarkeras.
- När du avmarkerar ett värde kan du välja det sista värdet. Antalet blir 200
  igen när ersättningen är vald.

<a id="life-21"></a>

### LIFE-21: Publicera ett krav från granskning som granskare

**Syfte:** Publicera ett krav från granskning som granskare.

**Användare:** `rita.reviewer`.

**Förutsättningar:** Förbered ett eget krav i status Granskning som
administratör och öppna en separat granskarinloggning.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Granskaren kan publicera en kravversion som väntar
på granskning.
[lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
”chromium > Requirement lifecycle manual cases > LIFE-21: requirement in
review can be published from the UI by a Reviewer”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/lifecycle.spec.ts",
    "caseId": "LIFE-21",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren kan publicera en kravversion som väntar på granskning."
  },
  "reference": "Förbered ett eget krav i status Granskning som administratör och öppna en separat granskarinloggning.",
  "outcomes": [
    "Kravversionens aktuella steg blir Publicerad och statusen finns kvar när du öppnar kravet igen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett krav i status Granskning i granskarens session.
1. Välj **Publicera ↗** och bekräfta. Öppna kravdetaljen igen och läs den
   aktuella statusen.

**Förväntat resultat:**

- Kravversionens aktuella steg blir Publicerad och statusen finns kvar när du
  öppnar kravet igen.

<a id="life-24"></a>

### LIFE-24: Återgå till inloggningen när ett öppet kravformulär förlorar sin session

**Syfte:** Upptäck att du har loggat ut när du fortsätter i en annan flik.

**Användare:** `ada.admin` (administratör).

**Förutsättningar:** Använd två flikar i samma inloggade webbläsarfönster.
Skriv bara tillfällig testtext i utkastet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · användarflöde. Det öppna formuläret visar att
inloggningen gått ut och leder tillbaka till inloggningssidan.
[security.spec.ts](../../tests/integration/authentication/security.spec.ts)
”LIFE-24”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/security.spec.ts",
    "caseId": "LIFE-24",
    "kind": "overlap",
    "coverage": "full",
    "purpose": "Det öppna formuläret visar att inloggningen gått ut och leder tillbaka till inloggningssidan."
  },
  "reference": "Använd två flikar i samma inloggade webbläsarfönster. Skriv bara tillfällig testtext i utkastet.",
  "outcomes": [
    "Dialogen visar ”Autentiseringen har gått ut” och förklarar att du behöver logga in igen. När du fortsätter visas inloggningssidan också i den första fliken."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Nytt krav** i den första fliken och skriv en kravtext. Lämna
   formuläret öppet.
1. Öppna kravbiblioteket i den andra fliken. Öppna kontouppgifterna och välj
   **Logga ut**. Vänta tills inloggningssidan visas.
1. Gå tillbaka till den första fliken och välj en kravtyp. Läs dialogen och
   välj **Autentisera igen**. Om webbläsaren frågar om du vill lämna utkastet,
   bekräfta.

**Förväntat resultat:**

- Dialogen visar ”Autentiseringen har gått ut” och förklarar att du behöver
  logga in igen. När du fortsätter visas inloggningssidan också i den första
  fliken.

<a id="life-25"></a>

### LIFE-25: Läs felreferens och UTC-tid vid sparfel i kravformulären

**Syfte:** Samla in feluppgifter för support när ett kravformulär inte kan
bekräfta sparandet.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Ett kravområde och ett redigerbart krav finns i
testmiljön. Använd tillfällig kravtext.

**Separat förberedelse:** Använd en lokal testproxy för att svara med HTTP 500
på `POST /api/requirements` när du skapar ett krav och på
`PUT /api/requirements/{krav-id}` när du redigerar det befintliga kravet.
Ge försökens JSON-svar varsin `correlationId` och en `timestamp` i UTC.
Sätt `code` till `sql_failure` och `error` till en fiktiv intern feltext.
Låt övriga anrop gå fram och ta bort proxyreglerna efter provet.

**Automatiskt motsvarande test (integration eller webbläsare):**
[create.spec.ts](../../tests/integration/requirements/create.spec.ts),
LIFE-25. Testet styr felsvaren i webbläsaren.
[Databastestet](../../tests/sql-integration/sql-error-references.sqlserver.test.ts)
kontrollerar länken från ett verkligt SQL-fel till den skyddade driftloggen.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "spec": "tests/integration/requirements/create.spec.ts",
    "caseId": "LIFE-25"
  },
  "reference": "Använd ett nytt krav och ett befintligt redigerbart krav. Ersätt endast respektive sparanrop med HTTP 500 och ett kontrollerat SQL-felsvar med känd referens och tid.",
  "outcomes": [
    "Båda formulären visar säker feltext, rätt referens, sql_failure och oförändrad UTC-tid.",
    "Ingen intern feltext visas. Kravtexten finns kvar och sparandet försöks en gång."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Nytt krav**, välj ett kravområde och skriv kravtext. Välj **Spara**.
2. Läs felmeddelandet, referensen, koden och UTC-tiden. Kontrollera
   kravtexten och antalet sparanrop i webbläsarens nätverksflik.
3. Öppna ett befintligt krav och välj **Redigera**. Ändra kravtexten, välj
   **Spara** och gör samma kontroller med det andra försökets referens.

**Förväntat resultat:**

- Båda formulären visar uppmaningen att kontrollera sparat tillstånd,
  den aktuella felreferensen, `sql_failure` och oförändrad UTC-tid.
- Kravtexten finns kvar efter felet. Formuläret skickar ett sparanrop och
  håller den interna feltexten borta från felmeddelandet.

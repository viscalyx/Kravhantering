<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för kravunderlag

Hantera krav, urval, avtal, RFI, rapporter och arbetsytans paneler.
Läs felbesked när ett unikt krav ska lyftas. Kontrollera sparat tillstånd
efter ett fel vid redigering.

Anteckna commit, webbläsare och resultat för varje provad variant.

## Konfigurerade användare

Petra är kravunderlagsansvarig och Signe är medförfattare. Använd Ada för
administrativa inställningar och Rita för granskningsbeslut.
Se [testkonton och roller](./forberedelser.md#konfigurerade-användare).

## Allmän förberedelse

1. Följ [den gemensamma förberedelsen](./forberedelser.md#allmän-förberedelse).
2. Använd Petra i ett kravunderlag som hon ansvarar för om fallet inte anger en
   annan person. Använd ett eget underlag vid avtal, import och borttagning.
3. Efter provet, följ [anvisningarna för återställning](./forberedelser.md#efter-provet).

## Testfall

<a id="spec-01"></a>

### SPEC-01: välj listvy, filtrera och rensa kravunderlag

**Syfte:** Hitta ett kravunderlag med samma sökning i olika listvyer.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget kravunderlag. För listproven behövs minst
två underlag med olika namn.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Kravunderlag kan hittas med namnfiltret och listan
återställs vid rensning.
[list.spec.ts](../../tests/integration/specifications/list.spec.ts)
”chromium > Requirements specifications list filter — desktop (1440×1200) >
SPEC-01: filters the table by specification name, clears the search, and opens
create/edit forms”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/list.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Kravunderlag kan hittas med namnfiltret och listan återställs vid rensning.",
    "caseId": "SPEC-01"
  },
  "reference": "Använd ett eget kravunderlag. För listproven behövs minst två underlag med olika namn.",
  "outcomes": [
    "Vald vy framgår även med hjälpmedel. Sökningen bevaras vid vybyte. Alla vyer visar samma underlag i stigande namnordning enligt valt språk, med kravunderlagskod, ansvarigs namn och HSA-id samt klassningar. Långa HSA-id kan läsas med tangentbord. Endast tillåtna åtgärder erbjuds. Sökningen begränsar listan, visar ett meddelande utan träffar och återställer listan vid rensning. Hjälpen förklarar sökningen. Omladdning öppnar tabellvyn."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/list.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Vyerna behåller sökningen och listan går att läsa med vald fönsterbredd. Testet provar 320, 768, 1440 och 1920 pixlars bredd.",
      "caseId": "SPEC-73"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/list.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En lång identitet kan rullas med tangentbordet och namn och koder går att läsa i varje vy.",
      "caseId": "SPEC-77"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Vyerna behåller sökningen och listan går att
  läsa med vald fönsterbredd. Testet provar 320, 768, 1440 och 1920 pixlars
  bredd.
  [list.spec.ts](../../tests/integration/specifications/list.spec.ts)
  ”chromium > SPEC-73: preserves search and readable geometry across list
  views”.
- Utveckling · användarflöde. En lång identitet kan rullas med tangentbordet
  och namn och koder går att läsa i varje vy.
  [list.spec.ts](../../tests/integration/specifications/list.spec.ts)
  ”chromium > SPEC-77: long identities scroll with the keyboard and long names
  and codes remain readable in each view”.

**Steg:**

1. Öppna `/sv/specifications`.
1. Växla mellan Tabellvy, Tvåradersvy och Kortvy med knapparna bredvid rubriken
   och med tangentbordets piltangenter, Home och End.
1. Filtrera på ett namn, byt vy, prova ett namn utan träffar och rensa
   sökningen i varje vy.
1. Öppna sökfältets hjälp.
1. Öppna ett underlag via namnet och prova tillåtna redigerings- och
   medförfattaråtgärder.
1. Ladda om sidan.

**Förväntat resultat:**

- Vald vy framgår även med hjälpmedel. Sökningen bevaras
  vid vybyte. Alla vyer visar samma underlag i stigande namnordning enligt valt
  språk, med kravunderlagskod, ansvarigs namn och HSA-id samt klassningar.
  Långa HSA-id kan läsas med tangentbord. Endast tillåtna åtgärder erbjuds.
  Sökningen begränsar listan, visar ett meddelande utan träffar och återställer
  listan vid rensning. Hjälpen förklarar sökningen. Omladdning öppnar tabellvyn.

<a id="spec-02"></a>

### SPEC-02: skapa nytt kravunderlag

**Syfte:** Kontrollera vilka uppgifter som behövs för att skapa ett underlag.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget kravunderlag. För listproven behövs minst
två underlag med olika namn.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Skapa-formuläret visar fel vid ogiltig titel eller
beskrivning. Fälten provas vid både skapande och redigering, på svenska och
engelska.
[header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
”chromium > SPEC-02: validates title and description when creating and
editing”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/header-layout.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Skapa-formuläret visar fel vid ogiltig titel eller beskrivning. Fälten provas vid både skapande och redigering, på svenska och engelska.",
    "caseId": "SPEC-02"
  },
  "reference": "Använd ett eget kravunderlag. För listproven behövs minst två underlag med olika namn.",
  "outcomes": [
    "Spara är inaktiverad tills användaren har gjort en normaliserad metadataändring. Skapa-dialogen visar obligatorisk livscykelstatus och ansvarig person innan kravunderlag kan sparas. Titel är obligatorisk och beskrivning valfri. Efter trimning godtas högst 150 respektive 300 tecken; längre värden ger begripliga fältfel."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/list.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Listans åtgärd öppnar formuläret för ett nytt kravunderlag.",
      "caseId": "SPEC-01"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Listans åtgärd öppnar formuläret för ett nytt
  kravunderlag.
  [list.spec.ts](../../tests/integration/specifications/list.spec.ts)
  ”chromium > Requirements specifications list filter — desktop (1440×1200) >
  SPEC-01: filters the table by specification name, clears the search, and
  opens create/edit forms”.

**Steg:**

1. Öppna skapa-dialogen och kontrollera att Spara är inaktiverad.
1. Fyll unikt ID och namn och kontrollera att kravunderlagets livscykelstatus
   och ansvarig person är obligatoriska fält i formuläret.
1. Prova titel med 150 och 151 tecken samt beskrivning med 300 och 301 tecken,
   också med omgivande blanksteg och på båda språken.
1. Prova tom titel och tom beskrivning.

**Förväntat resultat:**

- Spara är inaktiverad tills användaren har gjort en
  normaliserad metadataändring. Skapa-dialogen visar obligatorisk
  livscykelstatus och ansvarig person innan kravunderlag kan sparas. Titel är
  obligatorisk och beskrivning valfri. Efter trimning godtas högst 150 respektive
  300 tecken; längre värden ger begripliga fältfel.

<a id="spec-03"></a>

### SPEC-03: redigera kravunderlag från titelåtgärd

**Syfte:** Öppna redigeringen från rubriken och spara ändrade uppgifter.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget kravunderlag. För listproven behövs minst
två underlag med olika namn.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Titelns åtgärd öppnar dialogen för att ändra
kravunderlaget.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification detail edit action — desktop
(1440×1200) > SPEC-03: opens the specification edit dialog from the title
action”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification detail edit action — desktop (1440×1200) > SPEC-03: opens the specification edit dialog from the title action",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Titelns åtgärd öppnar dialogen för att ändra kravunderlaget."
  },
  "reference": "Använd ett eget kravunderlag. För listproven behövs minst två underlag med olika namn.",
  "outcomes": [
    "Spara aktiveras först efter metadataändringen. X visar bekräftelse innan formulär med osparade ändringar förkastas. HSA-id för ansvarig person visas i formuläret och dialogen ligger kvar vid klick utanför. Sidhuvudet börjar hopfällt med livscykelstatus och avtal. Utfällt visas även beskrivning och samtliga metadata. Textgränserna gäller även redigering. Fliktiteln visar den sparade koden direkt."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Redigeringen avvisar ogiltig titel eller beskrivning. Fälten provas vid både skapande och redigering, på svenska och engelska.",
      "caseId": "SPEC-02"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud. Tre bredder, två teman och båda språken provas. Vid skrivbordsbredderna provas även båda navigationslägena.",
      "caseId": "SPEC-52"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Redigeringen avvisar ogiltig titel eller
  beskrivning. Fälten provas vid både skapande och redigering, på svenska och
  engelska.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-02: validates title and description when creating and
  editing”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud. Tre bredder, två teman och båda språken provas. Vid
  skrivbordsbredderna provas även båda navigationslägena.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-52: reads maximum-length titles and descriptions in
  expanded and collapsed headers”.

**Steg:**

1. Öppna detalj med hopfällt sidhuvud.
1. Fäll ut och in med mus och tangentbord och kontrollera att fokus syns.
1. Kontrollera livscykelstatus och avtal i båda lägena.
1. Använd titelns redigeringsåtgärd i båda lägena och kontrollera att Spara är
   inaktiverad innan ändring.
1. Ändra text, klicka X och avbryt förkastandet.
1. Kontrollera ansvarig persons HSA-id-fält och att klick utanför dialogen inte
   stänger formuläret.
1. Prova samma textgränser som i SPEC-02.
1. Ändra kravunderlagskoden på ett tillfälligt kravunderlag och spara.

**Förväntat resultat:**

- Spara aktiveras först efter metadataändringen. X visar
  bekräftelse innan formulär med osparade ändringar förkastas. HSA-id för
  ansvarig person visas i formuläret och dialogen ligger kvar vid klick utanför.
  Sidhuvudet börjar hopfällt med livscykelstatus och avtal. Utfällt visas även
  beskrivning och samtliga metadata. Textgränserna gäller även redigering.
  Fliktiteln visar den sparade koden direkt.

<a id="spec-04"></a>

### SPEC-04: ta bort kravunderlag med bekräftelse

**Syfte:** Prova både avbruten och bekräftad borttagning av ett tillfälligt
underlag.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget kravunderlag. För listproven behövs minst
två underlag med olika namn.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Avbryt behåller underlaget och bekräftad
borttagning tar bort det från listan.
[list.spec.ts](../../tests/integration/specifications/list.spec.ts)
”chromium > Requirements specifications destructive manual cases > SPEC-04:
cancels and confirms deleting a disposable specification from the list”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/list.spec.ts",
    "title": "chromium > Requirements specifications destructive manual cases > SPEC-04: cancels and confirms deleting a disposable specification from the list",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Avbryt behåller underlaget och bekräftad borttagning tar bort det från listan."
  },
  "reference": "Använd ett eget kravunderlag. För listproven behövs minst två underlag med olika namn.",
  "outcomes": [
    "Avbruten borttagning gör inget; bekräftad borttagning tar bort underlaget. Laddningsindikatorn visas efter en sekund och ersätter listan medan laddningen pågår. Indikatorn och listan visas aldrig samtidigt, och listan återkommer först när indikatorn har försvunnit."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Skapa tillfälligt kravunderlag, välj ta bort, avbryt först och bekräfta
   sedan.
1. Fördröj omladdningen av listan i mer än en sekund.

**Förväntat resultat:**

- Avbruten borttagning gör inget; bekräftad borttagning
  tar bort underlaget. Laddningsindikatorn visas efter en sekund och ersätter
  listan medan laddningen pågår. Indikatorn och listan visas aldrig samtidigt,
  och listan återkommer först när indikatorn har försvunnit.

<a id="spec-05"></a>

### SPEC-05: delade listor scrollar oberoende

**Syfte:** Läs båda kravlistorna och behåll tillgång till panelernas åtgärder.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget kravunderlag. För listproven behövs minst
två underlag med olika namn.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Listorna rullar oberoende och titelraderna ligger
kvar.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification detail edit action — desktop
(1440×1200) > SPEC-05: lets the specification-detail lists scroll
independently while keeping the sticky title bars visible”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification detail edit action — desktop (1440×1200) > SPEC-05: lets the specification-detail lists scroll independently while keeping the sticky title bars visible",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Listorna rullar oberoende och titelraderna ligger kvar."
  },
  "reference": "Använd ett eget kravunderlag. För listproven behövs minst två underlag med olika namn.",
  "outcomes": [
    "Panelerna påverkar inte varandras scrollposition. Flikar, filter och tabellhuvuden är fortsatt tillgängliga när listorna rullas. Sidfotens upphovsrättstext går att läsa. Kravets tre texter går att läsa i ordningen kravtext, acceptanskriterium och verifieringsmetod, före metadata. Områdesinformationen visar beskrivning och kravområdesansvarig; Escape återför fokus till infoikonen."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter. Tre bredder, två teman och båda språken provas. Vid skrivbordsbredderna provas även båda navigationslägena.",
      "caseId": "SPEC-52"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Listorna går att rulla oberoende med titelraderna kvar. Båda navigationslägena och båda temana provas vid 1440 och 1920 pixlars bredd.",
      "caseId": "SPEC-94"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Primärtext och områdesinformation ryms i den delade arbetsytan. Testet provar 1440 och 1920 pixlars bredd.",
      "caseId": "SPEC-104"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter. Tre bredder, två teman och båda språken
  provas. Vid skrivbordsbredderna provas även båda navigationslägena.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-52: reads maximum-length titles and descriptions in
  expanded and collapsed headers”.
- Utveckling · teknisk kontroll. Listorna går att rulla oberoende med
  titelraderna kvar. Båda navigationslägena och båda temana provas vid 1440
  och 1920 pixlars bredd.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-94: keeps compact headers and independent lists readable”.
- Utveckling · användarflöde. Primärtext och områdesinformation ryms i den
  delade arbetsytan. Testet provar 1440 och 1920 pixlars bredd.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > SPEC-104: reads requirement text and area information in the
  split workspace”.

**Steg:**

1. Öppna kravunderlagsdetalj med långa listor och scrolla respektive panel.
1. Scrolla även Avtal och versionshistorik på dator och kontrollera att
   kravlistorna behåller sina scrollpositioner.
1. Öppna ett tillgängligt krav i den delade vyn.
1. Läs kravtext, acceptanskriterium och verifieringsmetod och öppna
   områdesinformationen med mellanslag.
1. Stäng med Escape.
1. Använd även kravpaketsfilter, kolumnval och markeringsåtgärder medan
   respektive lista är rullad.

**Förväntat resultat:**

- Panelerna påverkar inte varandras scrollposition.
  Flikar, filter och tabellhuvuden är fortsatt tillgängliga när listorna rullas.
  Sidfotens upphovsrättstext går att läsa.
  Kravets tre texter går att läsa i ordningen kravtext, acceptanskriterium och
  verifieringsmetod, före metadata. Områdesinformationen visar beskrivning och
  kravområdesansvarig; Escape återför fokus till infoikonen.

<a id="spec-06"></a>

### SPEC-06: lägg till, markera och ta bort krav i kravunderlagsdetalj

**Syfte:** Kontrollera urval, markering och borttagning samt att underlagets
åtgärder inte kräver kravbibliotekets arbetsflödesstatusar.

**Användare:** Kravunderlagsansvarig med rätt att redigera underlaget.

**Förutsättningar:** Ett redigerbart kravunderlag med bibliotekskrav utan
godkänt avsteg. Använd webbläsarens nätverksverktyg eller en lokal proxy för
att ersätta eventuella svar från `/api/requirement-statuses` med HTTP 500. Låt
själva kravdetaljen hämtas normalt.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Ett krav går att lägga till, välja och ta bort i
kravunderlaget.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-06:
adds, selects, and removes a requirement in the specification detail UI”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-06: adds, selects, and removes a requirement in the specification detail UI",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ett krav går att lägga till, välja och ta bort i kravunderlaget."
  },
  "reference": "Ett redigerbart kravunderlag med bibliotekskrav utan godkänt avsteg. Använd webbläsarens nätverksverktyg eller en lokal proxy för att ersätta eventuella svar från `/api/requirement-statuses` med HTTP 500. Låt själva kravdetaljen hämtas normalt.",
  "outcomes": [
    "Endast redigerare kan markera enskilda krav. Markeringen bevaras tills användaren avmarkerar eller åtgärden lyckas. Bekräftelsen skiljer frånkoppling av bibliotekskrav från permanent radering av unika krav, visar alla berörda krav-ID:n och kopplingen tas bort korrekt. Arkiverad kravpaketshistorik gör inte ett krav praktiskt valbart för kravunderlaget. Kravpaketsbanden följer kravbibliotekets interaktion och OR-logik inom paketvalet, medan övriga filter kombineras med AND-logik. Vänster katalog beräknas över hela underlaget från kravens aktuella medlemskap och påverkas inte av paginering eller övriga filter. Katalogfel visas inte som en tom katalog eller med inaktuella paketkontroller, och övrig listfunktion fortsätter fungera. Underlagets åtgärder fungerar även när kravbibliotekets arbetsflödesstatusar inte kan läsas. Avbruten borttagning bevarar kopplingen och markeringen."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Paketfiltret behåller flera val i smal vy.",
      "caseId": "SPEC-80"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Paketväljarnas bredd jämförs med panelerna och motsvarande väljare i kravbiblioteket. Väljarna provas vid 320, 1440 och 1920 pixlar, i ljust och mörkt tema.",
      "caseId": "SPEC-81"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Paketfiltret behåller flera val i smal vy.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-80: keeps multiple package selections and toolbar actions
  usable at narrow widths”.
- Utveckling · teknisk kontroll. Paketväljarnas bredd jämförs med panelerna
  och motsvarande väljare i kravbiblioteket. Väljarna provas vid 320, 1440 och
  1920 pixlar, i ljust och mörkt tema.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-81: uses consistent package choosers in both panels and the
  library”.

**Steg:**

1. Lägg till ett krav och kontrollera att det syns.
1. Kontrollera att underlagets kravlista har individuella markeringsrutor men
   ingen Markera alla.
1. Kontrollera att båda kravlistorna använder det kompakta kravpaketsbandet och
   att vänster och höger paketval är oberoende.
1. Hovra över respektive filter, flytta pekaren till ett paket i väljaren och
   kontrollera att väljaren är kvar.
1. Stäng med Escape och kontrollera att fokus återgår till rätt filterknapp.
1. Välj flera paket och minska fönsterbredden.
1. Paketvalen går fortfarande att läsa och ta bort, och övriga knappar i
   knappraden går att använda.
1. Höger väljare ska visa hela den aktiva katalogen, även paket utan
   tillgängliga träffar.
1. Vänster väljare ska bara visa aktiva paket med aktuellt medlemskap för
   bibliotekskrav någonstans i hela underlaget, även när kravet finns på en
   senare resultatsida.
1. Kontrollera med en katalog på fler än 50 paket att vänster katalog hämtas i
   flera avgränsade API-sidor och att alla paket blir tillgängliga i väljaren,
   samtidigt som kravlistan kan användas under kataloghämtningen.
1. Fördröj katalogsvaret och kontrollera att ingen laddningstext blinkar under
   den första sekunden men att filterraden därefter visar laddningstillståndet.
1. Kontrollera att lokala krav visas utan aktivt paketfilter men inte matchar
   när ett paket väljs.
1. Växla mellan detaljens tabbar och kontrollera att respektive val finns kvar.
1. Filtrera tillgängliga krav med ett arkiverat kravpaket som endast har
   historisk medlemskap och kontrollera att dess arkiverade krav inte kan
   väljas.
1. Lägg till och ta bort bibliotekskrav och kontrollera att vänster katalog och
   inaktuella paketval uppdateras.
1. Lägg till ett krav som döljs av ett annat vänsterfilter och kontrollera att
   filtret finns kvar och att en tydlig återkoppling visas.
1. Ändra filtret så att det tillagda kravet visas och kontrollera att
   återkopplingen inte längre uppger att kravet döljs.
1. Kontrollera även laddning, lyckad tom katalog och katalogfel samt svenska
   och engelska texter och tillgänglighetsattribut.
1. Markera ett bibliotekskrav, kontrollera markeringssammanfattningen och öppna
   borttagningsdialogen.
1. Kontrollera att dialogen visar berört krav-ID och att avbrytning bevarar
   markeringen.
1. Expandera bibliotekskravet och kontrollera att **Ta bort krav** är
   tillgänglig i detaljvyn.
1. Upprepa öppningen av detaljvyn med svarsåsidosättningen aktiv.
1. Kontrollera att **Begär ett avsteg** och **Ta bort krav** går att använda
   och att ingen varning eller återförsöksknapp för arbetsflödesstatusar visas
   i detaljvyn.
1. Öppna **Ta bort krav**, kontrollera krav-ID:t i bekräftelsen och välj
   **Avbryt**.
1. Återställ nätverksverktyget och bekräfta sedan borttagningen via åtgärden
   för markerade krav.

**Förväntat resultat:**

- Endast redigerare kan markera enskilda krav. Markeringen
  bevaras tills användaren avmarkerar eller åtgärden lyckas. Bekräftelsen skiljer
  frånkoppling av bibliotekskrav från permanent radering av unika krav, visar
  alla berörda krav-ID:n och kopplingen tas bort korrekt. Arkiverad
  kravpaketshistorik gör inte ett krav praktiskt valbart för kravunderlaget.
  Kravpaketsbanden följer kravbibliotekets interaktion och OR-logik inom
  paketvalet, medan övriga filter kombineras med AND-logik. Vänster katalog
  beräknas över hela underlaget från kravens aktuella medlemskap och påverkas
  inte av paginering eller övriga filter. Katalogfel visas inte som en tom
  katalog eller med inaktuella paketkontroller, och övrig listfunktion fortsätter
  fungera.
  Underlagets åtgärder fungerar även när kravbibliotekets arbetsflödesstatusar
  inte kan läsas. Avbruten borttagning bevarar kopplingen och markeringen.

<a id="spec-07"></a>

### SPEC-07: skapa, redigera och lyft unikt krav i kravunderlag

**Syfte:** Följ ett lokalt krav när en kopia förs till kravbiblioteket.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett redigerbart underlag med både ett
bibliotekskrav och ett lokalt krav.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Ett unikt krav ger en ny kopia i utkast i
kravbiblioteket.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-07:
graduates a real specification-local requirement as a copy-only draft”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-07: graduates a real specification-local requirement as a copy-only draft",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ett unikt krav ger en ny kopia i utkast i kravbiblioteket."
  },
  "reference": "Öppna ett redigerbart underlag med både ett bibliotekskrav och ett lokalt krav.",
  "outcomes": [
    "Kravet får unikt ID och kopplas till underlaget. Redigering sker i modal och lyftåtgärden är tillgänglig från det kravunderlagslokala kravets inline-detalj. Ett nytt utkast visas i valt kravområde i kravbiblioteket medan det ursprungliga kravunderlagslokala kravet finns kvar oförändrat av lyftet. Den tidigare bindningen före redigeringen behåller sin ursprungliga text i historiken."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Skapa ett nytt krav direkt från kravunderlaget.
1. Ändra kravtexten via Redigera i det unika kravets inline-detalj och
   kontrollera att formuläret öppnas i modal med kravets ID i huvudet.
1. Spara och öppna den aktuella kravradens inline-detalj igen.
1. Öppna därefter åtgärden `Lyft till kravbiblioteket`, välj ett kravområde och
   genomför lyftet.

**Förväntat resultat:**

- Kravet får unikt ID och kopplas till underlaget.
  Redigering sker i modal och lyftåtgärden är tillgänglig från det
  kravunderlagslokala kravets inline-detalj. Ett nytt utkast visas i valt
  kravområde i kravbiblioteket medan det ursprungliga kravunderlagslokala kravet
  finns kvar oförändrat av lyftet. Den tidigare bindningen före redigeringen
  behåller sin ursprungliga text i historiken.

<a id="spec-07a"></a>

### SPEC-07A: försök igen när referensdata saknas för ett unikt krav

**Syfte:** Behåll formulärets innehåll när referensdata läses in på nytt.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd `PWT-SPEC-EDIT-2026`. Kontrollera att
**Behovsreferenser** visar `PWT-MANUAL ursprungligt behov`.

**Separat förberedelse:** Låt en lokal testproxy hålla första
`GET /api/requirement-types` när du öppnar formuläret. Låt första
inläsningen och ett nytt försök misslyckas. Släpp sedan igenom anropen.
Upprepa felregeln när du öppnar redigering av kravet du nyss sparade.
För den andra varianten låter du katalogen vara inläst och stoppar nästa
`GET /api/requirements-specifications/920001/needs-references`.
Ta bort felreglerna efter provet. För utgången session, följ
[LIFE-24](./livscykel.md#life-24).

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Ny och tidigare inläst referensdata kan hämtas
igen medan ändringarna i formuläret finns kvar.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
· SPEC-07A.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "caseId": "SPEC-07A",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ny och tidigare inläst referensdata kan hämtas igen medan ändringarna i formuläret finns kvar."
  },
  "reference": "Använd `PWT-SPEC-EDIT-2026`. Kontrollera att **Behovsreferenser** visar `PWT-MANUAL ursprungligt behov`.",
  "outcomes": [
    "Kravtext, verifierbarhet och verifieringsmetod finns kvar när du skapar och redigerar ett unikt krav. När typerna saknas är Spara spärrad. Efter en lyckad inläsning kan kravet eller ändringen sparas.",
    "Vid misslyckad uppdatering av behovsreferenser visas en varning. Den tidigare inlästa behovsreferensen går att välja och Spara går att använda."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Nytt unikt krav** medan inläsningen av typer väntar. Skriv en
   unik **Kravtext**, slå på **Verifierbar** och ange en verifieringsmetod.
   Kontrollera **Avbryt** och **Spara**.
2. Låt inläsningen misslyckas. Välj **Försök igen** medan felet kvarstår
   och kontrollera fokus. Återställ inläsningen och välj **Försök igen**
   en gång till. Spara och leta upp kravet i listan.
3. Öppna det sparade kravet och välj **Redigera**. Upprepa de två första
   stegen. Ändra kravtexten och verifieringsmetoden medan inläsningen
   väntar. Kontrollera att de ändrade värdena visas när du öppnar
   det sparade kravet igen.
4. Prova en misslyckad uppdatering av redan inlästa behovsreferenser.
   Markera ett krav i **Kravbibliotek** och välj **Lägg till valda (1)**.
   Välj **Avbryt** i dialogen.
5. Öppna **Nytt unikt krav**, välj det tidigare behovet och skriv en
   kravtext. Välj **Försök igen** med felet kvar. Återställ inläsningen och
   försök igen. Kontrollera behovsvalet och texten.
6. Avbryt den sista dialogen och ta bort kravet som du skapade i provet.

**Förväntat resultat:**

- **Avbryt** går att använda när inläsningen väntar. **Spara** är spärrad
  medan typerna saknas, både vid skapande och redigering. Efter ett
  misslyckat nytt försök återgår fokus till **Försök igen**.
- En lyckad inläsning återställer **Spara**. Kravtext, verifierbarhet och
  verifieringsmetod finns kvar och kravet visas i listan efter sparandet.
- En misslyckad uppdatering varnar om att de senast inlästa alternativen
  fortfarande visas. Du kan välja det tidigare behovet och **Spara** är
  tillgänglig efter en ändring. Valet och texten finns kvar när varningen
  försvinner efter nästa lyckade försök.

<a id="spec-07b"></a>

### SPEC-07B: läs felbesked när ett unikt krav ska lyftas

**Syfte:** Läs felreferens och UTC-tid när inläsningen av kravområden eller
själva lyftet misslyckas. Hämta kravområdena på nytt när inläsningen fungerar.

**Användare:** `ada.admin` (administratör).

**Förutsättningar:** Använd testunderlaget `PWT-SPEC-EDIT-2026` och det
unika kravet `KRAV0001`.

**Separat förberedelse:** Använd en lokal testproxy. Svara med HTTP 500 på
GET till
`/api/requirements-specifications/920001/local-requirements/920001/graduation-target-areas`.
För lyftfelet, svara före skrivning med HTTP 500 på POST till
`/api/requirements-specifications/920001/local-requirements/920001/graduate`.
Använd `code: sql_failure`, olika `correlationId` för läsningen och
skrivningen, `timestamp: 2026-12-10T12:00:00.000Z` och en fiktiv
intern feltext i fältet `error` i båda JSON-svaren. Ta bort båda
felreglerna efter provet.

**Automatiskt motsvarande test (integration eller webbläsare):**
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
· SPEC-07B. Playwright ger kontrollerade felsvar i utvecklingsmiljön.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "caseId": "SPEC-07B"
  },
  "reference": "Utvecklingsmiljö och Chromium i skrivbordsbredd. Ett kontrollerat SQL-fel vid inläsning av kravområden följs av lyckad inläsning och ett separat SQL-fel i lyftdialogen.",
  "outcomes": [
    "Felbeskedet vid kravåtgärderna visar en varningsikon, säker svensk feltext, felreferens, sql_failure och UTC-tid. Redigera är tillgänglig medan lyftåtgärden saknas.",
    "När detaljen öppnas på nytt efter att läsfelet hävts försvinner felbeskedet och det går att välja kravområde i lyftdialogen.",
    "Ett misslyckat lyft visar samma slags felbesked i dialogen. Kravområdet förblir valt och dialogen går att stänga med Avbryt."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Aktivera läsfelet och öppna detaljen för `KRAV0001` i kravunderlaget.
   Läs felbeskedet vid åtgärderna för kravet.
2. Ta bort läsfelet. Stäng kravdetaljen och öppna den igen. Välj
   **Lyft till kravbiblioteket** och välj ett **Kravområde**.
3. Aktivera lyftfelet, välj **Lyft** och läs felbeskedet i dialogen.
   Kontrollera valt kravområde och välj **Avbryt**.

**Förväntat resultat:**

- Vid läsfelet visas en varningsikon och en svensk feltext bredvid
  kravåtgärderna. Texten innehåller felreferens, `sql_failure` och rätt
  UTC-tid. Den interna feltexten visas inte. **Redigera** går att
  använda. Lyftåtgärden visas först efter en lyckad inläsning.
- När detaljen öppnas på nytt utan läsfelet försvinner felbeskedet.
  Kravområdena går att välja i lyftdialogen.
- Vid lyftfelet visas varningsikonen, den svenska feltexten, lyftets
  felreferens, `sql_failure` och rätt UTC-tid i dialogen. Den interna
  feltexten visas inte. Valet av kravområde finns kvar. **Avbryt**
  stänger dialogen och kravdetaljen är fortfarande öppen.

<a id="spec-08"></a>

### SPEC-08: uppdatera användningsstatus

**Syfte:** Ändra användningsstatus och kontrollera vilket värde som har
sparats.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett redigerbart underlag med både ett
bibliotekskrav och ett lokalt krav.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Statuskolumnen visar de konfigurerade
användningsstatusarna.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification detail edit action — desktop
(1440×1200) > SPEC-08: shows configured usage statuses in the editable status
column”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification detail edit action — desktop (1440×1200) > SPEC-08: shows configured usage statuses in the editable status column",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Statuskolumnen visar de konfigurerade användningsstatusarna."
  },
  "reference": "Öppna ett redigerbart underlag med både ett bibliotekskrav och ett lokalt krav.",
  "outcomes": [
    "Kolumnen visar de konfigurerade användningsstatusarna som valbara alternativ. `Avviken` kan inte tilldelas före ett godkänt avsteg men kan tilldelas efter godkännandet för båda typerna av krav."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Fältändringar med osäkert utfall kräver kontroll av sparat tillstånd före ett nytt försök. Testet provar både användningsstatus och behovsreferens.",
      "caseId": "SPEC-102"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Fältändringar med osäkert utfall kräver kontroll
  av sparat tillstånd före ett nytt försök. Testet provar både
  användningsstatus och behovsreferens.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > SPEC-102: preserves inline SQL error references until
  saved-state inspection”.

**Steg:**

1. Öppna den redigerbara statuskolumnen för ett krav i kravunderlaget.
1. Försök välja `Avviken` före och efter att ett avsteg har godkänts.
1. Upprepa för ett bibliotekskrav och ett kravunderlagslokalt krav.

**Förväntat resultat:**

- Kolumnen visar de konfigurerade användningsstatusarna
  som valbara alternativ. `Avviken` kan inte tilldelas före ett godkänt avsteg
  men kan tilldelas efter godkännandet för båda typerna av krav.

**Felkontroll:** Låt ett isolerat SQL-fel inträffa vid direkt byte av
användningsstatus i raden. Kontrollera att resultatet visar krav-ID,
säker feltext, referens, `sql_failure` och UTC-tidpunkt. Resultatet är okänt
och kräver kontroll av sparat tillstånd; upprepat byte före kontrollen
skickar ingen ny ändring.

<a id="spec-09"></a>

### SPEC-09: hantera behovsreferenser

**Syfte:** Följ en behovsreferens från tillägg till ändring och borttagning.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett redigerbart underlag med både ett
bibliotekskrav och ett lokalt krav.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Behovsreferenser går att skapa, ändra och ta bort
i detaljfliken.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-09:
creates, edits, and deletes needs references from the detail tab”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-09: creates, edits, and deletes needs references from the detail tab",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Behovsreferenser går att skapa, ändra och ta bort i detaljfliken."
  },
  "reference": "Öppna ett redigerbart underlag med både ett bibliotekskrav och ett lokalt krav.",
  "outcomes": [
    "Referenser sparas och tas bort enligt användarens val. Den expanderade användningslistan visar alla kopplade krav, även krav från senare resultatsidor. Upprepa felkontrollen i SPEC-08 för direkt tilldelning av en behovsreferens i kravraden; krav-ID och SQL-referens ska visas utan automatisk upprepning."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Vid fel visar raden referensen så att användaren kan läsa in sparade uppgifter. Testet provar både användningsstatus och behovsreferens.",
      "caseId": "SPEC-102"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Vid fel visar raden referensen så att användaren
  kan läsa in sparade uppgifter. Testet provar både användningsstatus och
  behovsreferens.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > SPEC-102: preserves inline SQL error references until
  saved-state inspection”.

**Steg:**

1. Lägg till, redigera och ta bort behovsreferens.
1. Expandera en behovsreferens som används av krav på fler än en resultatsida.

**Förväntat resultat:**

- Referenser sparas och tas bort enligt användarens val.
  Den expanderade användningslistan visar alla kopplade krav, även krav från
  senare resultatsidor. Upprepa felkontrollen i SPEC-08 för direkt
  tilldelning av en behovsreferens i kravraden; krav-ID och SQL-referens ska
  visas utan automatisk upprepning.

<a id="spec-10"></a>

### SPEC-10: generera upphandlingsrapport och Anbuds-CSV

**Syfte:** Jämför rapporten och exportalternativen för ett underlag i
upphandling.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett underlag i Upphandling med kända krav och
rapportuppgifter.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Rapporten och CSV-filerna går att generera för
upphandlingsunderlaget.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-10:
generates procurement report and CSV exports for a procurement specification”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-10: generates procurement report and CSV exports for a procurement specification",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Rapporten och CSV-filerna går att generera för upphandlingsunderlaget."
  },
  "reference": "Använd ett underlag i Upphandling med kända krav och rapportuppgifter.",
  "outcomes": [
    "Rapporten genereras för hela kravunderlaget, sorterad på Krav-ID, och innehåller bara Krav-ID, Kravtext, Kvalitetsegenskap med ISO-kapitel och Normreferenser utan rå URI. `Anbuds-CSV` innehåller samma kravfält och en separat Norm-URI-kolumn. Båda CSV-profilerna innehåller alla 205 kravtillämpningar exakt en gång i Krav-ID-ordning. Dialogen visar `Förbereder CSV-export …`, har fokuserad avbrytknapp och använder serverns filnamn. Efter slutförd nedladdning, avbrott och stängt gränsfel återgår fokus till exportmenyn. Ett avbrott laddar inte ned någon delvis fil och gränsfelet visar inte rå servertext."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett kravunderlag med livscykelstatus `Upphandling` och minst 205
   kravtillämpningar.
1. Öppna rapportmenyn och välj `Kravbilaga för upphandling`.
1. Öppna exportmenyn och välj `Anbuds-CSV`.
1. Avbryt sedan en pågående `Full CSV-export` och starta den igen.
1. Verifiera även ett lokaliserat gränsfel.

**Förväntat resultat:**

- Rapporten genereras för hela kravunderlaget, sorterad
  på Krav-ID, och innehåller bara Krav-ID, Kravtext, Kvalitetsegenskap med
  ISO-kapitel och Normreferenser utan rå URI. `Anbuds-CSV` innehåller samma
  kravfält och en separat Norm-URI-kolumn. Båda CSV-profilerna innehåller alla
  205 kravtillämpningar exakt en gång i Krav-ID-ordning. Dialogen visar
  `Förbereder CSV-export …`, har fokuserad avbrytknapp och använder serverns
  filnamn. Efter slutförd nedladdning, avbrott och stängt gränsfel återgår fokus
  till exportmenyn. Ett avbrott laddar inte ned någon delvis fil och gränsfelet
  visar inte rå servertext.

<a id="spec-10b"></a>

### SPEC-10b: hämta genomföranderapport i Införande och Utveckling

**Syfte:** Kontrollera att båda livscykelstatusarna ger samma rapportprofil.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Skapa två tillfälliga kravunderlag. Välj livscykelstatus
**Införande** i det ena och **Utveckling** i det andra. Lägg till de
publicerade bibliotekskraven `PWT-REPORT-A` och `PWT-REPORT-B` i båda.
Skapa behovet **Behov för rapportprovet** i båda underlagen. Lägg sedan till
**Lokalt krav med behov och norm** i båda. Välj **Verksamhetskrav**,
**Icke-funktionellt**, **Tidsbeteende**, **P4 – Hög**, behovet du skapade
och normreferensen **ISO/IEC 27001:2022**. Lämna **Verifierbar** avstängd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Båda underlagen erbjuder Full CSV-export och
genererar en Genomföranderapport där alla kravrader kan stämmas av.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
· SPEC-10b.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "caseId": "SPEC-10b",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Båda underlagen erbjuder Full CSV-export och genererar en Genomföranderapport där alla kravrader kan stämmas av."
  },
  "reference": "Skapa två tillfälliga underlag med status Införande respektive Utveckling. Jämför två bibliotekskrav med tomma referenser och ett lokalt krav med behov och norm i båda underlagen.",
  "outcomes": [
    "Genomföranderapporten visar rätt kravunderlag och livscykelstatus. Alla tre krav visar förväntade värden för version, klassificering, prioritet, verifierbarhet, status och referenser. Full CSV-export finns i menyn."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna underlaget i **Införande**. Välj **Fler åtgärder** och kontrollera
   vilka CSV-alternativ menyn visar.
2. Välj **Genomföranderapport**. Öppna den hämtade PDF-filen och jämför
   kravunderlagskod, livscykelstatus och kravtabell med underlaget.
3. Upprepa i underlaget med status **Utveckling**. Ta bort testunderlagen
   och de hämtade rapporterna.

**Förväntat resultat:**

- **Full CSV-export** visas. **Anbuds-CSV** saknas i båda underlagen.
- PDF-filen visar rubriken **Genomföranderapport**, rätt kravunderlagskod och
  livscykelstatus. Alla tre krav visar rätt kravtext, version **1** och
  användningsstatus **Inkluderad**.
- A och B visas med området **PWT-MANUAL Playwright manual cases**,
  **IT-krav**, **Funktionellt**, **Funktionell lämplighet** med ISO-kapitel
  **3.1**, **P2 – Låg**, **Publicerad** och **Ja** för **Verifierbar**.
  Deras celler för behovsreferens och normreferenser är tomma.
- Det lokala kravet visar **Unikt krav** som kravområde, de val du gjorde
  för kategori, typ, kvalitetsegenskap och prioritet samt **Nej** för
  **Verifierbar**. Behovsreferensen och normen du valde finns på raden.

<a id="spec-10c"></a>

### SPEC-10c: hämta förvaltningsrapport för avsteg och kvarstående arbete

**Syfte:** Jämför avstegssignalen och kvarstående arbete för tre krav.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).
`ada.admin` registrerar avsteget och `rita.reviewer` godkänner det.

**Förutsättningar:** Använd ett eget kravunderlag i **Förvaltning**.

**Separat förberedelse:**

1. Skapa det första lokala kravet. Följ stegen i [DEV-50](./avsteg.md#dev-50)
   för att registrera avsteget och få det godkänt på samma krav.
2. Sätt det första kravets **Användningsstatus** till **Avviken** när
   avsteget är godkänt. Skapa två lokala krav till och sätt deras
   **Användningsstatus** till **Pågående** respektive **Implementerad**.
3. Anteckna alla tre kravens ID:n och vilken status varje krav fick.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. PDF-filen visar avstegssignalen för det avvikna
kravet och rätt värde för rest från införande för alla tre kraven.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
· SPEC-10c.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "caseId": "SPEC-10c",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "PDF-filen visar avstegssignalen för det avvikna kravet och rätt värde för rest från införande för alla tre kraven."
  },
  "reference": "Använd ett eget kravunderlag i Förvaltning. Följ DEV-50 för att få det första kravets avsteg godkänt innan du sätter statusen Avviken. Sätt de två andra kraven till Pågående respektive Implementerad och anteckna alla tre kravens ID:n.",
  "outcomes": [
    "Avviken visar Gällande godkänt avsteg och Ja. Pågående visar Ja i Rest från införande. Implementerad visar Nej."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna det förberedda underlaget. Läs de tre kravens ID:n och
   användningsstatusar i **Krav i underlaget**.
2. Välj **Fler åtgärder** och **Förvaltningsrapport**. Öppna den hämtade
   PDF-filen.
3. Hitta de tre kraven och jämför **Användningsstatus**, **Avstegssignal**
   och **Rest från införande**. Ta sedan bort PDF-filen och testunderlaget.

**Förväntat resultat:**

- Kravet med status **Avviken** visar **Gällande godkänt avsteg** i
  **Avstegssignal** och **Ja** i **Rest från införande**.
- Kravet med status **Pågående** visar **Ja** i **Rest från införande**.
  Kravet med status **Implementerad** visar **Nej**. Avstegssignalen är
  tom för de båda kraven.

<a id="spec-10d"></a>

### SPEC-10d: kravunderlagsrapporter kräver läsbehörighet

**Syfte:** Kontrollera att rapportåtkomsten följer läsrätten till underlaget.

**Användare:** `noah.noroles`, utan tilldelning till underlaget.

**Förutsättningar:** Välj ett underlag som kontot saknar rätt att läsa.

**Kräver mänsklig observation:** Kontrollera som Noah att rapporten och
CSV-exporten för det skyddade underlaget nekas. Det automatiska provet
kontrollerar rapportens svar.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Kontrollera som Noah att rapporten och CSV-exporten för det skyddade underlaget nekas. Det automatiska provet kontrollerar rapportens svar."
  },
  "reference": "Välj ett underlag som kontot saknar rätt att läsa.",
  "outcomes": [
    "Åtkomsten nekas innan rapport- eller exportdata visas."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/00-report-pdf/authorization-boundaries.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Tjänsten nekar rapporten när användaren saknar läsrätt till underlaget.",
      "caseId": "SPEC-10d"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · API-kontroll. Tjänsten nekar rapporten när användaren
  saknar läsrätt till underlaget.
  [authorization-boundaries.spec.ts](../../tests/integration/00-report-pdf/authorization-boundaries.spec.ts)
  ”chromium > SPEC-10d: report PDFs enforce published and history boundaries”.

**Steg:**

1. Försök öppna en kravunderlagsrapport eller CSV-export för ett kravunderlag
   där användaren saknar läsbehörighet.

**Förväntat resultat:**

- Åtkomsten nekas innan rapport- eller exportdata visas.

<a id="spec-10e"></a>

### SPEC-10e: hämta hela tillämpningsspårbarheten för ett filtrerat urval

**Syfte:** Stäm av hela PDF-rapporten mot urvalet över alla sidor.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd `PWT-SPEC-TRACE-200` med de 200 seedade
bibliotekskraven `PWT-TRACE-001` till `PWT-TRACE-200`. Skapa två lokala
krav med **Nytt unikt krav**. Skriv `PWT-MANUAL traceability requirement local.`
som kravtext för det ena och `Lokalt krav utanför filtret` för det andra.
Lämna behovsreferensen tom. Anteckna de två lokala kravens ID:n.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Den hämtade PDF-filen innehåller samtliga 201
matchande krav i vald ordning och sammanfattningen visar rätt antal.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
· SPEC-10e.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "caseId": "SPEC-10e",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Den hämtade PDF-filen innehåller samtliga 201 matchande krav i vald ordning och sammanfattningen visar rätt antal."
  },
  "reference": "Använd `PWT-SPEC-TRACE-200` med de 200 seedade bibliotekskraven `PWT-TRACE-001` till `PWT-TRACE-200`. Skapa två lokala krav med **Nytt unikt krav**. Skriv `PWT-MANUAL traceability requirement local.` som kravtext för det ena och `Lokalt krav utanför filtret` för det andra. Lämna behovsreferensen tom. Anteckna de två lokala kravens ID:n.",
  "outcomes": [
    "PDF-rapporten visar exakt PWT-TRACE-200 till PWT-TRACE-001 i fallande ordning, följt av det matchande lokala kravet.",
    "Sammanfattningen visar 201 kravtillämpningar, 200 bibliotekskrav, ett lokalt krav, 201 saknade behovsreferenser, 201 Inkluderad och noll avsteg i varje beslutsläge."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Krav i underlaget**. Välj **Filtrera efter Kravtext**, skriv
   `PWT-MANUAL traceability requirement` och tryck Enter.
2. Välj fallande sortering med **Sortera efter Krav-ID**. Kontrollera att
   `PWT-TRACE-200` kommer först.
3. Välj **Fler åtgärder** och **Tillämpningsspårbarhet**. Öppna PDF-filen.
4. Läs alla krav-ID:n i rapportens ordning och jämför också vid varje
   sidbrytning. Kontrollera ursprung och användningsstatus på alla rader.
   Jämför sammanfattningens antal med det förberedda urvalet.
5. Ta bort de två tillfälliga lokala kraven och den hämtade PDF-filen.

**Förväntat resultat:**

- Rapporten visar varje matchande krav en gång. Bibliotekskraven visas från
  `PWT-TRACE-200` till `PWT-TRACE-001`, följda av det matchande lokala
  kravet. Det lokala kravet utanför filtret saknas.
- De 200 första raderna visar **Bibliotekskrav**. Den sista visar
  **Kravunderlagslokalt krav**. Alla visar användningsstatus **Inkluderad**.
- Sammanfattningen visar 201 kravtillämpningar, 200 bibliotekskrav, ett
  lokalt krav och 201 saknade behovsreferenser. **Statusfördelning** visar
  201 Inkluderad. **Avsteg per beslutsläge** visar noll Väntande, Godkänd
  och Avslagen.

<a id="spec-11"></a>

### SPEC-11: återställ kolumnvyer för kravunderlag

**Syfte:** Återställ de ordinarie kolumnerna efter ett eget val.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget kravunderlag. För listproven behövs minst
två underlag med olika namn.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Återställning ger kravlistorna deras
standardkolumner.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification detail edit action — desktop
(1440×1200) > SPEC-11: resets column views for specification requirement
lists”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification detail edit action — desktop (1440×1200) > SPEC-11: resets column views for specification requirement lists",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Återställning ger kravlistorna deras standardkolumner."
  },
  "reference": "Använd ett eget kravunderlag. För listproven behövs minst två underlag med olika namn.",
  "outcomes": [
    "Krav-ID, Beskrivning, Kravområde, Behovsreferens och Användningsstatus visas som standard och efter återställning i `Krav i underlaget`. Kravbibliotekets standardkolumner är oförändrade."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett kravunderlag utan sparade kolumnval.
1. Kontrollera att Användningsstatus visas i `Krav i underlaget`.
1. Dölj Kravområde och Användningsstatus via Kolumner och välj sedan Återställ
   standardvy.

**Förväntat resultat:**

- Krav-ID, Beskrivning, Kravområde, Behovsreferens och
  Användningsstatus visas som standard och efter återställning i
  `Krav i underlaget`. Kravbibliotekets standardkolumner är oförändrade.

<a id="spec-12"></a>

### SPEC-12: svara på kravurvalsfrågor

**Syfte:** Följ vilka svar som har sparats och hur långt kravurvalet har
kommit.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget kravunderlag. För listproven behövs minst
två underlag med olika namn.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Ett sparat svar på en kravurvalsfråga uppdaterar
framstegen.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification detail edit action — desktop
(1440×1200) > SPEC-12: answers requirement-selection questions and updates
progress”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification detail edit action — desktop (1440×1200) > SPEC-12: answers requirement-selection questions and updates progress",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ett sparat svar på en kravurvalsfråga uppdaterar framstegen."
  },
  "reference": "Använd ett eget kravunderlag. För listproven behövs minst två underlag med olika namn.",
  "outcomes": [
    "Laddningstexten visas utan en tillfällig svarsräknare. När frågorna har laddats visas svarsräknaren, till exempel `Besvarade: 0/1`. Urvalet sparas och kravlistan uppdateras."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravunderlagets kravurvalsfrågor och välj svar.
1. Panelen sparar valet direkt när svaret markeras.

**Förväntat resultat:**

- Laddningstexten visas utan en tillfällig svarsräknare.
  När frågorna har laddats visas svarsräknaren, till exempel `Besvarade: 0/1`.
  Urvalet sparas och kravlistan uppdateras.

<a id="spec-13"></a>

### SPEC-13: förvalta RFI-fråga och visa dynamisk RFI-lista

**Syfte:** Kontrollera hur förvaltade frågor blir synliga i rätt RFI-lista.

**Användare:** `ada.admin` för förvaltningen av frågorna och `petra.specresp`
för underlaget.

**Förutsättningar:** Förbered ett underlag med RFI-frågor och anteckna vilka
kravområden som ingår.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Reglagen visar vilka krav som ingår i
RFI-omfånget.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification detail edit action — desktop
(1440×1200) > SPEC-13: shows RFI scope switches and the included-only view
filter”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Reglagen visar vilka krav som ingår i RFI-omfånget.",
    "caseId": "SPEC-13"
  },
  "reference": "Förbered ett underlag med RFI-frågor och anteckna vilka kravområden som ingår.",
  "outcomes": [
    "Aktiva RFI-frågor visas dynamiskt grupperade under kravområdet utan att listan först behöver låsas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett kravunderlag och välj fliken `RFI-frågelista`.
1. Kontrollera att seedade RFI-frågor visas grupperade per kravområde
   tillsammans med scope- och exportkontroller.

**Förväntat resultat:**

- Aktiva RFI-frågor visas dynamiskt grupperade under
  kravområdet utan att listan först behöver låsas.

<a id="spec-14"></a>

### SPEC-14: lås RFI-urvalet och exportera sparad relevansbedömning

**Syfte:** Följ urvalet från en ändrad RFI-frågelista till de hämtade filerna.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Skapa ett tillfälligt kravunderlag. Använd ett underlag
där `PWM-RFI001` och `PWM-RFI002` visas i **RFI-frågelista**.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Filtrering och låsning bevarar urvalet. En sparad
relevansbedömning finns kvar efter omladdning och visas både i CSV och PDF.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
· SPEC-14.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "caseId": "SPEC-14",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Filtrering och låsning bevarar urvalet. En sparad relevansbedömning finns kvar efter omladdning och visas både i CSV och PDF."
  },
  "reference": "Skapa ett tillfälligt kravunderlag. Använd ett underlag där `PWM-RFI001` och `PWM-RFI002` visas i **RFI-frågelista**.",
  "outcomes": [
    "PWM-RFI002 döljs av visningsfiltret. Låsning och omladdning bevarar urvalet. PWM-RFI001 visas med Relevant och sin motivering i båda filerna."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **RFI-frågelista** och slå av reglaget för `PWM-RFI002`. Välj
   **Visa endast de som ingår i RFI** och kontrollera vilka frågor som visas.
2. Slå på **Låst**. Välj **Relevant** för `PWM-RFI001`, skriv
   `Kontroll av RFI-urvalet` i **Relevansmotivering** och välj
   **Spara bedömning**. Lämna dokumenthänvisning och dokumentlänk tomma.
3. Ladda om sidan. Kontrollera låsningen, reglaget för `PWM-RFI002`
   och bedömningen av `PWM-RFI001`. Slå på visningsfiltret igen.
4. Välj **CSV** och **PDF**. Öppna båda filerna och hitta `PWM-RFI001`.
   Ta sedan bort filerna och testunderlaget.

**Förväntat resultat:**

- `PWM-RFI002` visas när filtret är avstängt och döljs när det är på.
  `PWM-RFI001` visas i båda lägena.
- Efter omladdning är listan låst och `PWM-RFI002` är fortfarande
  utanför urvalet. **Relevant** och motiveringen finns kvar på `PWM-RFI001`.
- Både CSV- och PDF-filen anger **Relevant** och
  **Kontroll av RFI-urvalet** för `PWM-RFI001`.

Prova bedömningshistorik över flera frågeversioner separat i
[SPEC-15](#spec-15).

<a id="spec-15"></a>

### SPEC-15: lås upp RFI-lista och hantera ändrad frågeversion

**Syfte:** Bevara svarshistoriken när en upplåst lista får en ny frågeversion.

**Användare:** `ada.admin` för förvaltningen av frågorna och `petra.specresp`
för underlaget.

**Förutsättningar:** Använd ett eget testunderlag som `petra.specresp` ansvarar
för och har rätt att ändra.

**Separat förberedelse:**

1. Logga in som `ada.admin`. Öppna **RFI-frågor** i
   **Kravbiblioteksförvaltning**. Välj **Ny RFI-fråga**, välj ett
   kravområde och skriv `Vilka driftavtal finns?` i **Frågetext**.
   Välj **Spara RFI-fråga**. Skapa en andra fråga i samma område med texten
   `Vilka kontaktvägar finns?`. Anteckna frågornas koder.
2. Logga in som `petra.specresp`. Öppna **RFI-frågelista** i testunderlaget.
   Kontrollera att båda frågorna ingår och slå på **Låst**.
3. Välj **Inte relevant** för den första frågan. Ange
   `Driften omfattas av befintligt avtal` i **Relevansmotivering**,
   `Driftavtal 2026-14, avsnitt 3` i **Dokumenthänvisning** och
   `https://example.org/agreement` i **Dokumentlänk**.
   Välj **Spara bedömning**.
4. Välj **Relevant** för den andra frågan och välj **Spara bedömning**.
   Ladda om. Kontrollera att listan fortfarande är låst och att båda
   bedömningarna finns kvar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Ändrad version kan bekräftas och tidigare
uppgifter finns i historiken.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-15:
saves RFI evidence and confirms a changed version with preserved history”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ändrad version kan bekräftas och tidigare uppgifter finns i historiken.",
    "caseId": "SPEC-15"
  },
  "reference": "Använd ett eget testunderlag. Lås RFI-listan med två aktiva frågor och spara bedömningar på båda. Ändra sedan den ena frågan i frågebanken medan listan är låst.",
  "outcomes": [
    "Den ändrade frågan kräver ny bekräftelse när den nyare versionen låses in. Den ursprungliga bedömningen finns kvar i historiken. Den andra frågans bedömning finns kvar."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som `ada.admin` och öppna **RFI-frågor**. Redigera den första
   frågan och lägg till ordet `uppdaterad` i frågetexten. Spara och
   kontrollera att frågan fått en ny version.
2. Logga in som `petra.specresp` och öppna den låsta **RFI-frågelista**.
   Kontrollera den första frågans version och sparade bedömning.
3. Slå av **Låst** och kontrollera att den uppdaterade frågetexten visas.
   Slå på **Låst** igen. Kontrollera att den första frågan behöver en ny
   bekräftelse och att dess dokumentlänk går att öppna.
4. Hämta **CSV** och **PDF**. Jämför den första frågans nuvarande bedömningsläge
   med avsnittet **Bedömningshistorik** i filerna.
5. Välj **Bekräfta bedömning för denna version**. Läs bedömningen och öppna
   dokumentlänken i **Bedömningshistorik**.
6. Välj **Relevant**, töm de tre frivilliga fälten och välj
   **Spara bedömning**. Ladda om. Kontrollera aktuell bedömning och
   historik för båda frågorna.
7. Ta bort testunderlaget och de hämtade filerna. Logga in som `ada.admin`
   och arkivera testfrågorna i **RFI-frågor**.

**Förväntat resultat:**

- Den låsta listan visar den ursprungliga frågeversionen och dess sparade
  bedömning tills du låser in den nya versionen.
- Den nya versionen behöver en ny bekräftelse. Den tidigare bedömningen
  och dokumentlänken finns kvar som stöd. CSV och PDF skiljer den väntande
  bekräftelsen från den ursprungliga bedömningen i historiken.
- Efter bekräftelsen har den nya versionen en egen bedömning. Efter
  omladdning visas **Relevant** och de tre frivilliga fälten är tomma.
  Den ursprungliga bedömningen finns kvar i historiken. Den andra frågans
  bedömning och historik finns kvar.

<a id="spec-16"></a>

### SPEC-16: skapa och hantera RFI-frågeförslag

**Syfte:** Lämna ett förslag från rätt fråga eller kravområde.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Förbered ett underlag med RFI-frågor och anteckna vilka
kravområden som ingår.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Förslag på RFI-frågor och kravområden kan skapas
från RFI-listan.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-16:
creates RFI question and area suggestions from the RFI list”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-16: creates RFI question and area suggestions from the RFI list",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Förslag på RFI-frågor och kravområden kan skapas från RFI-listan."
  },
  "reference": "Förbered ett underlag med RFI-frågor och anteckna vilka kravområden som ingår.",
  "outcomes": [
    "Förslagsåtgärderna är kontextbundna. Skapamodalen visar att förslaget skickas till kravområdesansvariga för berört kravområde. Efter skickat förslag visas en bekräftelse och förslagsräknaren uppdateras."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravunderlaget `PWT-RFI-WORKFLOW-2026` och fliken `RFI-frågelista`.
1. Öppna förslagsåtgärden för en RFI-fråga, kontrollera mottagarraden i modalen
   och skicka ett förslag.
1. Öppna även förslagsåtgärden för ett kravområde och kontrollera att modalen
   anger att förslaget gäller kravområdet utan specifik RFI-fråga.

**Förväntat resultat:**

- Förslagsåtgärderna är kontextbundna. Skapamodalen visar
  att förslaget skickas till kravområdesansvariga för berört kravområde. Efter
  skickat förslag visas en bekräftelse och förslagsräknaren uppdateras.

<a id="spec-16a"></a>

### SPEC-16a: visa och ta bort RFI-frågeförslag från kravunderlaget

**Syfte:** Läs och ta bort ett RFI-förslag från det berörda underlaget.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Förbered ett underlag med RFI-frågor och anteckna vilka
kravområden som ingår.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Ett förslag kan granskas och tas bort från
underlagets RFI-lista.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-16a:
views and deletes RFI suggestions from the specification RFI list”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-16a: views and deletes RFI suggestions from the specification RFI list",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ett förslag kan granskas och tas bort från underlagets RFI-lista."
  },
  "reference": "Förbered ett underlag med RFI-frågor och anteckna vilka kravområden som ingår.",
  "outcomes": [
    "Räknaren visar alla RFI-frågeförslag som skrivits från det aktuella kravunderlaget för den frågan eller det kravområdet. Modalen visar förslagstexten. Bara förslag som inte är i granskning och inte har resolution kan tas bort. Efter borttagning uppdateras modalen och räknaren. Om en annan användare hinner begära granskning innan borttagningen slutförs visas ett lokaliserat konfliktmeddelande, förslagen läses in på nytt och borttagningsknappen försvinner."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. I kravunderlaget `PWT-RFI-WORKFLOW-2026`, öppna förslagsräknaren på en
   RFI-fråga och i en kravområdesrubrik.
1. Kontrollera seedade förslag med öppet, i granskning och hanterat/avfärdat
   läge.
1. Ta bort ett öppet förslag från modalen.

**Förväntat resultat:**

- Räknaren visar alla RFI-frågeförslag som skrivits från
  det aktuella kravunderlaget för den frågan eller det kravområdet. Modalen visar
  förslagstexten. Bara förslag som inte är i granskning och inte har resolution
  kan tas bort. Efter borttagning uppdateras modalen och räknaren. Om en annan
  användare hinner begära granskning innan borttagningen slutförs visas ett
  lokaliserat konfliktmeddelande, förslagen läses in på nytt och
  borttagningsknappen försvinner.

<a id="spec-16b"></a>

### SPEC-16b: neka RFI-frågeförslag när uppdrag i kravområdet saknas

**Syfte:** Kontrollera att kravunderlagsbehörighet ensam inte räcker för ett
förslag som gäller ett kravområde.

**Användare:** `petra.specresp` och `ada.admin` i separata webbläsarsessioner.

**Förutsättningar:** Använd `PWT-RFI-WORKFLOW-2026` och kravområdet
`PWT-MANUAL Playwright manual cases`. Petra är ansvarig för underlaget
och saknar författaruppdrag i kravområdet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Applikationen nekar Petras förslag, behåller
texten i dialogen och lämnar förslagslistan oförändrad.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
· SPEC-16b.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "caseId": "SPEC-16b",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Applikationen nekar Petras förslag, behåller texten i dialogen och lämnar förslagslistan oförändrad."
  },
  "reference": "Använd `PWT-RFI-WORKFLOW-2026` och kravområdet `PWT-MANUAL Playwright manual cases`. Petra är ansvarig för underlaget och saknar författaruppdrag i kravområdet.",
  "outcomes": [
    "Petra får meddelandet Forbidden. Texten ligger kvar. Förslaget finns inte i listan när Ada läser den i en separat session."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna underlagets **RFI-frågelista** som Petra. Leta upp kravområdets
   rubrik.
2. Välj **Skicka RFI-frågeförslag för kravområdet** vid rubriken. Skriv en
   unik text i **Förslag** och välj **Skicka RFI-frågeförslag**.
3. Läs meddelandet och kontrollera att texten finns kvar. Välj **Avbryt**.
   Kontrollera om det går att öppna områdets tidigare förslag.
4. Öppna samma underlag som Ada. Välj förslagsknappen vid samma kravområde
   och leta efter **PWT-MANUAL öppet områdesförslag.** och den unika texten.

**Förväntat resultat:**

- Dialogen visar **Forbidden**. Petras text finns kvar i formuläret tills
  hon stänger det.
- Petra har ingen knapp för att läsa områdets förslag. Ada ser det
  befintliga områdesförslaget. Den unika texten saknas i listan.

<a id="spec-16c"></a>

### SPEC-16c: behandla RFI-frågeförslag i kravbiblioteksförvaltning

**Syfte:** Följ ett RFI-förslag genom granskning och beslut i förvaltningen.

**Användare:** `ada.admin` för förvaltningen av frågorna och `petra.specresp`
för underlaget.

**Förutsättningar:** Förbered ett underlag med RFI-frågor och anteckna vilka
kravområden som ingår.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Ett RFI-förslag kan granskas och avslutas från
förvaltningsvyn.
[navigation.spec.ts](../../tests/integration/stewardship/navigation.spec.ts)
”chromium > Stewardship navigation memory > SPEC-16c: processes RFI suggestion
review and resolution from stewardship”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/stewardship/navigation.spec.ts",
    "title": "chromium > Stewardship navigation memory > SPEC-16c: processes RFI suggestion review and resolution from stewardship",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ett RFI-förslag kan granskas och avslutas från förvaltningsvyn."
  },
  "reference": "Förbered ett underlag med RFI-frågor och anteckna vilka kravområden som ingår.",
  "outcomes": [
    "Obehandlade förslag visas på den nivå de gäller: kravområdesrubrik för områdesförslag och RFI-frågerad för frågespecifika förslag. Antalet obehandlade förslag visas. När alla förslag på nivån är behandlade visas ingen räknare för obehandlade förslag. Modalen visar `Nya`, `I granskning` och `Behandlade`, inklusive kravunderlagskälla och skapande person. Saknad beslutsmotivering visas som ett tillgängligt felmeddelande inne i dialogen, där tangentbordsfokus stannar. Ett förslag kan inte beslutas före granskning och kan bara beslutas en gång."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna Kravbiblioteksförvaltning och fliken `RFI-frågor`.
1. Kontrollera seedade RFI-frågeförslag på rubriker för kravområde och
   RFI-frågerader.
1. Klicka på ett obehandlat förslag.
1. Kontrollera att ett nytt förslag bara kan skickas till granskning.
1. Begär granskning och försök markera förslaget som hanterat utan
   beslutsmotivering.
1. Kontrollera felmeddelandet i den öppna dialogen.
1. Fyll därefter i beslutsmotivering och markera förslaget som hanterat.
1. Upprepa flödet för ett områdesförslag.

**Förväntat resultat:**

- Obehandlade förslag visas på den nivå de gäller:
  kravområdesrubrik för områdesförslag och RFI-frågerad för frågespecifika
  förslag. Antalet obehandlade förslag visas. När alla förslag på nivån är
  behandlade visas ingen räknare för obehandlade förslag. Modalen visar `Nya`,
  `I granskning` och `Behandlade`, inklusive kravunderlagskälla och skapande
  person. Saknad beslutsmotivering visas som ett tillgängligt felmeddelande
  inne i dialogen, där tangentbordsfokus stannar. Ett förslag kan inte beslutas
  före granskning och kan bara beslutas en
  gång.

<a id="spec-16d"></a>

### SPEC-16d: läs och använd RFI-frågornas sammanfattningar

**Syfte:** Läs RFI-frågornas sammanfattningar och hitta rätt fråga i
skrivbordsvyn.

**Användare:** `ada.admin`.

**Förutsättningar:** Förbered aktiva och arkiverade RFI-frågor i
Kravbiblioteksförvaltning. Anteckna deras frågekoder, kravområden och
versioner. Prova ljust och mörkt tema med navigeringen både utfälld och
infälld vid 1440 och 1920 pixlars bredd.

För lång text i smala fönster, följ [SPEC-114](#spec-114). För uppläsning
vid statusändring, följ [SPEC-115](#spec-115).

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Sammanfattningarna är läsbara och sökning,
filtrering och tangentbord fungerar i båda skrivbordsvyerna.
[rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
”chromium > SPEC-16d: reads RFI summaries and metadata in both desktop
layouts”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Sammanfattningarna är läsbara och sökning, filtrering och tangentbord fungerar i båda skrivbordsvyerna.",
    "caseId": "SPEC-16d"
  },
  "reference": "Kravbiblioteksförvaltning med aktiva och arkiverade frågor. Prova ljust och mörkt tema med båda navigationslägena vid 1440 och 1920 pixlar.",
  "outcomes": [
    "Hela texten och all metadata går att läsa. Aktiva frågor visar en grön Aktiv-bricka med checkikon. Arkiverade frågor visar Arkiverad med arkivikon och korrekt version. Tangentbordsfokus syns och detaljer kan öppnas med mus och tangentbord. Frågan förblir hopfälld när redigeringen öppnas. Sökning och statusfilter visar rätt frågor i befintlig visningsordning."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **RFI-frågor** i förvaltningen. Läs frågetext, frågekod, kravområde,
   version och status för aktiva och arkiverade frågor i de förberedda vyerna.
2. Tabba till en fråga och öppna och stäng detaljerna med Enter.
3. Öppna redigering på en hopfälld fråga och stäng dialogen.
4. Sök på frågekod och växla mellan aktiva och arkiverade frågor med
   statusfiltret. Kontrollera att sökfältet och alla tre filter är åtkomliga.

**Förväntat resultat:**

- Hela texten och all metadata går att läsa. Aktiva frågor visar en grön
  **Aktiv**-bricka med checkikon. Arkiverade frågor visar **Arkiverad** med
  arkivikon och korrekt version.
- Tangentbordsfokus syns och detaljerna går att öppna med mus och tangentbord.
  Frågan förblir hopfälld när redigeringen öppnas.
- Sökning och statusfilter visar rätt frågor i befintlig visningsordning.

<a id="spec-17"></a>

### SPEC-17: importera unika krav till kravunderlag

**Syfte:** Granska och importera förslag som lokala krav i rätt underlag.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Förbered testmiljön för AI-assisterat författande. Använd
testdata och den körprofil som åtgärden kräver. Anteckna profilen före
ändringar.

För att hämta och granska AI-anropsmallen och referensdatafilen, följ
[SPEC-106](#spec-106).

**Kräver mänsklig observation:** Använd skärmläsaren. Lyssna efter fel och
statusändringar under importen av lokala krav.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "screen-reader",
    "observation": "Använd skärmläsaren. Lyssna efter fel och statusändringar under importen av lokala krav."
  },
  "reference": "Förbered testmiljön för AI-assisterat författande. Använd testdata och den körprofil som åtgärden kräver. Anteckna profilen före ändringar.",
  "outcomes": [
    "Importen kräver kravunderlagsbehörighet men inget kravområde. Rader skapas som kravunderlagslokala krav i aktuellt kravunderlag. Dialogrubriken visar `Importera lokala krav för {kravunderlag}`. Verifierbara lokala krav utan verifieringsmetod blockeras tills värdet anges. Krav, föreslagna normreferenser och föreslagna behovsreferenser visas i separata flikar. Oupplöst `needsReferenceKey` blockerar raden tills förslaget är skapat eller länkat och raden får ett konkret `needsReferenceId`. Kravpaket visas inte som val för kravunderlagslokala krav, och importerade `requirementPackageIds` eller `requirementPackageNames` visas som diskret information om att kravpaketen inte används. Execute-anropet skickar `specificationId`, löst behovsreferens-ID, normreferens-ID och verifieringsmetod. Skärmläsare meddelar dynamiska importfel som felmeddelanden och icke-brådskande varningar samt CSV-kvittot som status utan att användaren flyttar fokus; en senare förhandsgranskning eller import meddelar bara det senaste resultatet. Både direkt lokal import och överlämning från AI-assisterat författande öppnar importgranskningen vid behov för aktuellt kravunderlag. Mottagarnamn och `specificationId` ändras inte. Vanlig stängning återför fokus till den stabila kontrollen `Fler åtgärder`, medan AI-till-import-överlämning flyttar fokus direkt mellan dialogerna. Lyckad import uppdaterar aktuellt kravunderlag."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/ai-assisted-authoring-import-review.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Förslagen förs över till granskning för import av lokala krav.",
      "caseId": "SPEC-43"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "title": "chromium > Requirements specification deterministic manual cases > SPEC-17: imports reviewed JSON as specification-local requirements",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskade JSON-rader går att importera som lokala krav."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Förslagen förs över till granskning för import
  av lokala krav.
  [ai-assisted-authoring-import-review.spec.ts](../../tests/integration/requirements/ai-assisted-authoring-import-review.spec.ts)
  ”chromium > SPEC-43: AI-assisted authoring hands kravunderlag candidates to
  local import review”.
- Utveckling · användarflöde. Granskade JSON-rader går att importera som
  lokala krav.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > Requirements specification deterministic manual cases > SPEC-17:
  imports reviewed JSON as specification-local requirements”.

**Steg:**

1. Logga in som `petra.specresp`, öppna ett kravunderlag där användaren är
   ansvarig, välj `Fler åtgärder` och sedan `Importera unika krav`.
1. Klistra in giltig `requirement-import.v4` -JSON med kravtext, föreslagen
   normreferens, `proposedNeedsReferences` med radens `needsReferenceKey` och
   fält för kravpaket som ska ignoreras för kravunderlagslokala krav.
1. Ändra kravtexten.
1. Öppna filvalet med tangentbordet och välj en JSON-fil större än 8 MiB.
1. Kontrollera att storleksfelet meddelas, att fokus är kvar på filvalet och
   att den redigerade texten finns kvar.
1. Förhandsgranska den.
1. Lös behovsreferensen i fliken `Föreslagna behovsreferenser` genom att skapa
   eller länka behovsreferensen.
1. Testa även en rad med `verifiable: true` utan verifieringsmetod och fyll
   sedan i metoden innan import.
1. Ladda ner valda kandidater innan import och kontrollera att filen innehåller
   aktuell verifieringsmetod, löst behovsreferens-ID och normreferensens
   verksamhets-ID.
1. Välj **Importera valda**. Lyssna efter resultatet och kontrollera att
   raden har importerats när du återgår till kravunderlaget.

**Förväntat resultat:**

- Importen kräver kravunderlagsbehörighet men inget
  kravområde. Rader skapas som kravunderlagslokala krav i aktuellt kravunderlag.
  Dialogrubriken visar `Importera lokala krav för {kravunderlag}`.
  Nedladdningen av valda kandidater behåller granskningen och filen följer
  importschemat.
  Verifierbara lokala krav utan verifieringsmetod blockeras tills värdet anges.
  Krav, föreslagna normreferenser och föreslagna behovsreferenser visas i
  separata flikar. Oupplöst `needsReferenceKey` blockerar raden tills förslaget
  är skapat eller länkat och raden får ett konkret `needsReferenceId`. Kravpaket
  visas inte som val för kravunderlagslokala krav, och importerade
  `requirementPackageIds` eller `requirementPackageNames` visas som diskret
  information om att kravpaketen inte används. Execute-anropet skickar
  `specificationId`, löst behovsreferens-ID, normreferens-ID och verifieringsmetod.
  Skärmläsare meddelar dynamiska importfel som felmeddelanden och
  icke-brådskande varningar samt CSV-kvittot som status utan att användaren
  flyttar fokus; en senare förhandsgranskning eller import meddelar bara det
  senaste resultatet.
  Både direkt lokal import och överlämning från AI-assisterat författande öppnar
  importgranskningen vid behov för aktuellt kravunderlag. Mottagarnamn och
  `specificationId` ändras inte. Vanlig stängning återför fokus till den stabila
  kontrollen `Fler åtgärder`, medan AI-till-import-överlämning flyttar fokus
  direkt mellan dialogerna. Lyckad import uppdaterar aktuellt kravunderlag.

<a id="spec-18"></a>

### SPEC-18: sortera krav i kravunderlaget

**Syfte:** Jämför hela listans ordning vid stigande och fallande sortering.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett redigerbart underlag med både ett
bibliotekskrav och ett lokalt krav.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Hela listan med kravtillämpningar sorteras i båda
riktningarna.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-18:
sorts the complete specification item list in both directions”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-18: sorts the complete specification item list in both directions",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Hela listan med kravtillämpningar sorteras i båda riktningarna."
  },
  "reference": "Öppna ett redigerbart underlag med både ett bibliotekskrav och ett lokalt krav.",
  "outcomes": [
    "Hela listan sorteras först stigande och sedan fallande efter kravtexten; det är inte bara kolumnrubrikens sorteringsindikator som ändras."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett kravunderlag med flera krav och klicka på kolumnrubriken Kravtext
   två gånger.

**Förväntat resultat:**

- Hela listan sorteras först stigande och sedan fallande
  efter kravtexten; det är inte bara kolumnrubrikens sorteringsindikator som
  ändras.

<a id="spec-19"></a>

### SPEC-19: bläddra och återhämta kravlistan i kravunderlaget

**Syfte:** Fortsätt läsa nästa sida och återhämta listan efter ett fel.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett redigerbart underlag med både ett
bibliotekskrav och ett lokalt krav.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Begränsade sidor kan hämtas och listan återhämtar
sig efter fel.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-19:
pages and recovers the bounded specification item list”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-19: pages and recovers the bounded specification item list",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Begränsade sidor kan hämtas och listan återhämtar sig efter fel."
  },
  "reference": "Öppna ett redigerbart underlag med både ett bibliotekskrav och ett lokalt krav.",
  "outcomes": [
    "Vyn visar inget meddelande om en tom lista eller någon statusrad medan en ny sortering eller filtrering läses in. Meddelandet om en tom lista visas först efter ett bekräftat tomt serversvar och feltext visas vid inläsningsfel. Nästa sida läses in automatiskt nära listans slut utan en manuell fortsättningsknapp. Fortsättning lägger till unika krav i serverordning. Markeringen finns kvar när fler krav läses in och räknas som dold om den inte finns på en senare första sida. En misslyckad omstart behåller rader, fråga och markering, visar en varning med `Försök igen` och återför fokus dit efter ett misslyckat nytt försök. En lyckad omstart ersätter raderna, annonseras utan automatisk fokusflytt och behåller markeringen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett kravunderlag med fler krav än första sidan.
1. Ändra sortering eller filter och kontrollera att den första serversidan
   ersätter den tidigare frågan.
1. Markera ett krav och rulla till listans slut så att nästa sida läses in
   automatiskt.
1. Fortsätt med en utgången fortsättningsmarkör.
1. Prova både en misslyckad omstart och en lyckad omstart från första sidan.

**Förväntat resultat:**

- Vyn visar inget meddelande om en tom lista eller någon
  statusrad medan en ny sortering eller filtrering läses in. Meddelandet om en tom
  lista visas först efter ett bekräftat tomt serversvar och feltext visas vid
  inläsningsfel. Nästa sida läses in automatiskt nära listans slut utan en manuell
  fortsättningsknapp. Fortsättning lägger till unika krav i serverordning.
  Markeringen finns kvar när fler krav läses in och räknas som dold om den inte
  finns på en senare första sida. En misslyckad omstart behåller rader, fråga och
  markering, visar en varning med `Försök igen` och återför fokus dit efter ett
  misslyckat nytt försök. En lyckad omstart ersätter raderna, annonseras utan
  automatisk fokusflytt och behåller markeringen.

<a id="spec-20"></a>

### SPEC-20: begränsa gemensam åtgärd för markerade krav

**Syfte:** Se vilka gemensamma åtgärder som går att använda vid stora urval.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett redigerbart underlag med både ett
bibliotekskrav och ett lokalt krav.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Vid fler än 200 markerade krav begränsas
gemensamma åtgärder.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-20:
limits shared actions for more than 200 selected items”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-20: limits shared actions for more than 200 selected items",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Vid fler än 200 markerade krav begränsas gemensamma åtgärder."
  },
  "reference": "Öppna ett redigerbart underlag med både ett bibliotekskrav och ett lokalt krav.",
  "outcomes": [
    "Vid 200 markerade krav är de fyra gemensamma åtgärderna aktiverade. Vid 201 är samma åtgärder inaktiverade. Ett meddelande anger totalt 201 markerade, att 1 inte är inläst, gränsen 200 och att exakt 1 krav måste avmarkeras. Ingen markering tas bort automatiskt. Åtgärden för att avmarkera de krav som inte visas är aktiverad och kravets enskilda detaljåtgärder påverkas inte. Efter avmarkeringen återstår 200 markerade krav, meddelandet försvinner och de fyra gemensamma åtgärderna aktiveras igen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Markera 200 krav i `Krav i underlaget` och kontrollera de fyra gemensamma
   åtgärderna för att tilldela behovsreferens, rensa behovsreferenslänkar,
   begära avsteg och ta bort markerade krav.
1. Markera ett krav till.
1. Filtrera listan så att ett av de 201 markerade kraven inte visas.
1. Öppna ett visat kravs detalj och kontrollera dess enskilda åtgärder.
1. Välj sedan `Avmarkera de som inte visas (1)`.

**Förväntat resultat:**

- Vid 200 markerade krav är de fyra gemensamma åtgärderna
  aktiverade. Vid 201 är samma åtgärder inaktiverade. Ett meddelande anger totalt
  201 markerade, att 1 inte är inläst, gränsen 200 och att exakt 1 krav måste
  avmarkeras. Ingen markering tas bort automatiskt. Åtgärden för att avmarkera de
  krav som inte visas är aktiverad och kravets enskilda detaljåtgärder påverkas
  inte. Efter avmarkeringen återstår 200 markerade krav, meddelandet försvinner
  och de fyra gemensamma åtgärderna aktiveras igen.

<a id="spec-21"></a>

### SPEC-21: avsikt förhämtar båda typerna av kravdetalj

**Syfte:** Följ förhämtningen för bibliotekskrav och lokala krav var för sig.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett redigerbart underlag med både ett
bibliotekskrav och ett lokalt krav.

**Kräver mänsklig observation:** Flytta kravet mellan listorna och öppna
detaljen igen. Läs av antalet kravunderlag och kontrollera att ändringen syns
direkt.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Flytta kravet mellan listorna och öppna detaljen igen. Läs av antalet kravunderlag och kontrollera att ändringen syns direkt."
  },
  "reference": "Öppna ett redigerbart underlag med både ett bibliotekskrav och ett lokalt krav.",
  "outcomes": [
    "Vänster och höger lista följer samma avsiktspolicy. Klick efter hovring eller fokus återanvänder det pågående anropet från förhämtningen. Direktklick startar en vanlig detaljförfrågan om inget svar redan finns och orsakar inte ett fördröjt duplicerat anrop. Ett krav som läggs till eller tas bort byter lista och läses om efter ändringen; det återanvänder inte detaljdata med ett inaktuellt antal kravunderlag. Det gäller även när detaljen öppnas automatiskt genom den bevarade expanderingen; ingen extra stängning och öppning ska behövas."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "title": "chromium > Requirements specification deterministic manual cases > SPEC-21: intent prefetch reuses one main request in both requirement lists",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Förhämtningen återanvänder ett enda huvudanrop i båda kravlistorna."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · teknisk kontroll. Förhämtningen återanvänder ett enda
  huvudanrop i båda kravlistorna.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > Requirements specification deterministic manual cases > SPEC-21:
  intent prefetch reuses one main request in both requirement lists”.

**Steg:**

1. Öppna ett kravunderlag som innehåller ett bibliotekskrav och ett
   kravunderlagslokalt krav.
1. Ställ in webbläsarens nätverksverktyg så att nästa motsvarande
   detaljförfrågan hålls kvar.
1. Hovra längre än 150 ms, invänta den hållna förfrågan och klicka medan den
   fortfarande pågår.
1. Kontrollera antalet samtidiga förfrågningar innan den hållna förfrågan
   släpps.
1. Upprepa med fokus i vänster lista för båda typerna samt i höger lista för
   ett bibliotekskrav.
1. Prova sedan direktklick utan att hålla förfrågan.
1. Lägg till bibliotekskravet från höger lista, öppna detaljen i vänster lista,
   ta bort det och öppna detaljen igen i höger lista.
1. Upprepa med detaljen fortsatt expanderad i höger lista när kravet återkommer
   efter borttagningen.

**Förväntat resultat:**

- Vänster och höger lista följer samma avsiktspolicy.
  Klick efter hovring eller fokus återanvänder det pågående anropet från
  förhämtningen. Direktklick startar en vanlig detaljförfrågan om inget svar redan
  finns och orsakar inte ett fördröjt duplicerat anrop. Ett krav som läggs till
  eller tas bort byter lista och läses om efter ändringen; det återanvänder inte
  detaljdata med ett inaktuellt antal kravunderlag.
  Det gäller även när detaljen öppnas automatiskt genom den bevarade
  expanderingen; ingen extra stängning och öppning ska behövas.

<a id="spec-22"></a>

### SPEC-22: bekräfta hela kravunderlaget och välj avtal

**Syfte:** Bekräfta ett helt avtal och hitta dess innehåll i avtalsväljaren.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget underlag med ett bibliotekskrav och ett
lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja
aktuell version från historik.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Avtalsväljaren går att använda med tangentbordet i
smal vy. Svenska och engelska provas vid cirka 320 pixlars bredd.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-22: keyboard agreement selection and localized duplicate
validation at 320px”.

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
    "purpose": "Avtalsväljaren går att använda med tangentbordet i smal vy. Svenska och engelska provas vid cirka 320 pixlars bredd.",
    "caseId": "SPEC-22"
  },
  "reference": "Använd ett eget underlag med ett bibliotekskrav och ett lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja aktuell version från historik.",
  "outcomes": [
    "Hela kravuppsättningen låses direkt vid bekräftelse, även när avtalet är kommande. Rutan visar referens, datum och status. Valet styr den vanliga kravlistan och dess filtrering. Uppföljning är tillgänglig i det aktuella avtalet. Gruppen **Tidigare avtal** visas bara när det finns tidigare avtal att välja. Registreringsuppgifter ligger i dialogen och kan fällas ut. **Stäng** stänger bara dialogen och återför fokus till öppningsknappen; avtalet behåller sina uppgifter och sin status. Det gäller även läsare utan beslutsbehörighet. Kravets **Historik** visas när det finns en faktisk ändring i kravets avtalsserie, även om ändringen hör till ett senare avtal än det visade. **Jämför med föregående avtal** visas bara när det valda avtalet har ett föregående avtal, även vid visning av äldre avtal."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Det valda avtalet styr innehållet i kravlistan.",
      "caseId": "SPEC-28"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ett första kommande avtal går att välja före ikraftträdandet.",
      "caseId": "SPEC-25"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Det valda avtalet styr innehållet i kravlistan.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-28: edit the complete agreement in the requirement list and
  retain historical content and output”.
- Utveckling · användarflöde. Ett första kommande avtal går att välja före
  ikraftträdandet.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-25: correct and cancel the first upcoming agreement, then
  resume independent working content”.

**Steg:**

1. Skapa ett kravunderlag med ett bibliotekskrav och ett lokalt krav som
   kravunderlagsansvarig.
1. Fäll ut sidhuvudet och öppna pennan vid **Inget** i rutan **Avtal** om
   **Styrningsobjektstyp**.
1. Ange avtalsreferens och avtalsdatum, lämna beskrivningen tom och bekräfta.
1. Prova även ett första avtal med framtida datum.
1. Öppna dialogens registreringsuppgifter och byt mellan tillgängliga avtal.
1. Kontrollera avtalsväljaren både utan historik och när tidigare avtal finns.
1. Använd tangentbordet för att nå avtalsåtgärderna i **Avtalsuppgifter**, även
   när registreringsuppgifterna är utfällda.
1. Välj **Stäng** i knappraden och öppna **Avtalsuppgifter** igen.
1. Öppna också ett kravs detaljvy, först med bara ett avtal och sedan med flera
   avtal och det första avtalet valt.

**Förväntat resultat:**

- Hela kravuppsättningen låses direkt vid bekräftelse,
  även när avtalet är kommande. Rutan visar referens, datum och status. Valet styr
  den vanliga kravlistan och dess filtrering. Uppföljning är tillgänglig i det
  aktuella avtalet. Gruppen **Tidigare avtal** visas bara när det finns tidigare
  avtal att välja. Registreringsuppgifter ligger i dialogen och kan fällas ut.
  **Stäng** stänger bara dialogen och återför fokus till öppningsknappen; avtalet
  behåller sina uppgifter och sin status. Det gäller även läsare utan
  beslutsbehörighet. Kravets **Historik** visas när det finns en faktisk
  ändring i
  kravets avtalsserie, även om ändringen hör till ett senare avtal än det visade.
  **Jämför med föregående avtal** visas bara
  när det valda avtalet har ett föregående avtal, även vid visning av äldre avtal.

<a id="spec-23"></a>

### SPEC-23: ändra krav i ett nytt avtalsutkast

**Syfte:** Jämför avtalsutkastets ändringar med ett tidigare avtal.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget underlag med ett bibliotekskrav och ett
lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja
aktuell version från historik.

**Kräver mänsklig observation:** Kontrollera med skärmläsaren att bakgrunden
är otillgänglig medan jämförelsedialogen är öppen. Testet av gränssnittet kan
inte höra uppläsningen.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "screen-reader",
    "observation": "Kontrollera med skärmläsaren att bakgrunden är otillgänglig medan jämförelsedialogen är öppen. Testet av gränssnittet kan inte höra uppläsningen."
  },
  "reference": "Använd ett eget underlag med ett bibliotekskrav och ett lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja aktuell version från historik.",
  "outcomes": [
    "Biblioteksredigering skapar ett nytt lokalt Krav-ID med ursprungligt Krav-ID och version som referens. Ångring återställer den tidigare bibliotekskopplingen. Rader visar **Avtalsändring** och avtalsdatum; borttagna utkastkrav visar **Borttaget** och kan återställas. Ändrade krav börjar som **Inkluderad** vid ikraftträdandet. Tidigare avtal behåller sitt innehåll och sin uppföljning. Biblioteksuppdatering behåller bibliotekets Krav-ID och sparar exakt den jämförda publicerade versionen. Utan en nyare publicerad version visas inte uppdateringsknappen. Före första avtalet är biblioteksuppdatering tillåten, medan manuell biblioteksredigering förutsätter ett senare avtalsutkast. **Historik** visar en sammanfattning per ändrat avtal, med senaste avtalsdatum först. Oförändrade krav och helt ångrade utkaständringar ger inga poster. Historiken är dold om hela serien är oförändrad; första avtalets ursprungliga krav utgör utgångspunkten. En separat tilläggning efter en borttagning som trätt i kraft börjar en ny historik. Avstegshistoriken visar varje äldre ärende en gång och bevarar **Senare händelser**, även när kravets ändringshistorik är dold."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ändrat innehåll syns i jämförelsen med det äldre avtalet.",
      "caseId": "SPEC-26"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De svenska åtgärdsnamnen ryms centrerade med plats kvar för kravet.",
      "caseId": "SPEC-44"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ändringar i avtalsutkastet kan granskas före bekräftelse.",
      "caseId": "SPEC-28"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-23: compare and adopt a newer library version before the first agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En nyare biblioteksversion går att jämföra och välja före det första avtalet."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Ändrat innehåll syns i jämförelsen med det äldre
  avtalet.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-26: show compact future and cancelled changes while viewing
  an earlier agreement”.
- Utveckling · teknisk kontroll. De svenska åtgärdsnamnen ryms centrerade med
  plats kvar för kravet.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-44: center wrapped Swedish action labels and keep room for
  requirement content”.
- Utveckling · användarflöde. Ändringar i avtalsutkastet kan granskas före
  bekräftelse.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-28: edit the complete agreement in the requirement list and
  retain historical content and output”.
- Utveckling · användarflöde. En nyare biblioteksversion går att jämföra och
  välja före det första avtalet.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-23: compare and adopt a newer library version before the
  first agreement”.

**Steg:**

1. Skapa ett nytt avtal från det aktuella avtalet.
1. Redigera ett bibliotekskrav med **Redigera krav**.
1. Kontrollera meddelandet om lokal identitet och ändra text,
   acceptanskriterier, klassificering och verifieringsuppgifter i den
   fullständiga editorn.
1. Spara och ångra sedan ändringen.
1. Gör en ny ändring, lägg till ett lokalt krav och ta bort ett annat krav.
1. Ange dagens datum för avtalet och bekräfta.
1. Kontrollera direkt att avtalet är aktuellt och visar den ändrade kravtexten.
1. Välj sedan det tidigare avtalet.
1. Jämför också en nyare publicerad biblioteksversion och använd **Uppdatera
   från kravbiblioteket** i åtgärdskolumnen till höger.
1. Där finns även **Ångra ändring** när ändringen kan ångras.
1. Kontrollera att åtgärdernas fullständiga namn är läsbara även när texten
   radbryts, på både svenska och engelska samt i mobilvy.
1. Öppna **Jämför med föregående avtal** för detaljerade skillnader.
1. Öppna jämförelsen med Enter, kontrollera omedelbart fokus på rubriken och gå
   runt med Tab och Skift+Tab.
1. Bakgrunden ska inte gå att nå med tangentbord eller skärmläsare.
1. Stäng med Escape och kontrollera att fokus återgår till jämförelseknappen
   även om historiken fortfarande hämtas.
1. Fäll ut **Historik** och kontrollera korta ändringsposter, avtalsreferens,
   avtalsdatum, status och vilket avtal ändringen jämförs med.
1. Välj ett äldre avtal och kontrollera att även senare ändringar visas, med
   **Visar avtal** som markering för det visade avtalet.
1. Prova ett oförändrat krav och ett krav där hela utkaständringen ångras.
1. Kontrollera **Avstegshistorik** för ett avsteg som hör till en tidigare,
   ångrad version av kravet.

**Förväntat resultat:**

- Biblioteksredigering skapar ett nytt lokalt Krav-ID med
  ursprungligt Krav-ID och version som referens. Ångring återställer den tidigare
  bibliotekskopplingen. Rader visar **Avtalsändring** och avtalsdatum; borttagna
  utkastkrav visar **Borttaget** och kan återställas. Ändrade krav börjar som
  **Inkluderad** vid ikraftträdandet. Tidigare avtal behåller sitt innehåll och
  sin uppföljning. Biblioteksuppdatering behåller bibliotekets Krav-ID och sparar
  exakt den jämförda publicerade versionen. Utan en nyare publicerad version visas
  inte uppdateringsknappen. Före första avtalet är biblioteksuppdatering tillåten,
  medan manuell biblioteksredigering förutsätter ett senare avtalsutkast.
  **Historik** visar en sammanfattning per ändrat avtal, med senaste avtalsdatum
  först. Oförändrade krav och helt ångrade utkaständringar ger inga poster.
  Historiken är dold om hela serien är oförändrad; första avtalets ursprungliga
  krav utgör utgångspunkten. En separat tilläggning efter en borttagning som trätt
  i kraft börjar en ny historik. Avstegshistoriken visar varje äldre ärende en
  gång och bevarar **Senare händelser**, även när kravets ändringshistorik är dold.

<a id="spec-24"></a>

### SPEC-24: ansvarig beslutar och avsteg följer exakt innehåll

**Syfte:** Följ vem som får besluta och vilket innehåll ett avsteg gäller.

**Användare:** `petra.specresp` (ansvarig), `signe.speccoauthor`
(medförfattare) och `rita.reviewer` (granskare).

**Förutsättningar:** Använd ett eget underlag med ett bibliotekskrav och ett
lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja
aktuell version från historik.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Medförfattaren kan förbereda avtalet och avbryta
väntande ärenden. Den ansvarige bekräftar avtalet.
[12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
”chromium > SPEC-24: co-authors prepare whole agreements and cancel pending
cases while the assigned responsible person confirms”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Medförfattaren kan förbereda avtalet och avbryta väntande ärenden. Den ansvarige bekräftar avtalet.",
    "caseId": "SPEC-24"
  },
  "reference": "Använd ett eget underlag med ett bibliotekskrav och ett lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja aktuell version från historik.",
  "outcomes": [
    "Oförändrat innehåll delar ärende med aktuellt avtal. Obeslutade avsteg måste avbrytas uttryckligen. Godkänt ärvt avsteg gäller tills ersättningsavtalet börjar gälla; ursprungligt beslut och separat avslut bevaras. Ångring upphäver planen och behåller godkännandet. Författare kan förbereda, men endast tilldelad ansvarig fattar avtalsbeslut och godkänner avstegsavslut. Endast Reviewer fattar granskningsbeslut. Otilldelad användare nekas åtkomst."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Testpersonen kan inte registrera det första avtalet.",
      "caseId": "AUTHZ-15"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Testpersonen kan inte registrera det första avtalet.",
      "caseId": "AUTHZ-16"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Testpersonen kan inte registrera det första avtalet.",
      "caseId": "AUTHZ-17"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Testpersonen kan inte registrera det första avtalet.",
      "caseId": "AUTHZ-18"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Äldre avtalsinnehåll kan inspekteras samtidigt som senare ändringar visas.",
      "caseId": "SPEC-26"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Även ett planerat framtida avslut kräver medgivande för att ta bort godkänt innehåll.",
      "caseId": "SPEC-48"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Testpersonen kan inte registrera det första
  avtalet.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-15: specificationCoauthor cannot register the first
  agreement”.
- Utveckling · användarflöde. Testpersonen kan inte registrera det första
  avtalet.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-16: reviewer cannot register the first agreement”.
- Utveckling · användarflöde. Testpersonen kan inte registrera det första
  avtalet.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-17: adminOnly cannot register the first agreement”.
- Utveckling · användarflöde. Testpersonen kan inte registrera det första
  avtalet.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-18: noRoles cannot register the first agreement”.
- Utveckling · användarflöde. Äldre avtalsinnehåll kan inspekteras samtidigt
  som senare ändringar visas.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-26: show compact future and cancelled changes while viewing
  an earlier agreement”.
- Utveckling · användarflöde. Även ett planerat framtida avslut kräver
  medgivande för att ta bort godkänt innehåll.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-48: future ending still requires consent to remove approved
  content”.

**Steg:**

1. Skapa och granska avsteg mot oförändrat respektive nytt innehåll i ett
   avtalsutkast.
1. Prova att ändra ett krav med ett obeslutat avsteg.
1. Avbryt ärendet med skäl och ändra kravet.
1. Redigera också motiveringen i ett avstegsutkast och återta en
   granskningsbegäran.
1. Prova sedan ett ärvt godkänt avsteg: spara en ändring med ansvarigs
   uttryckliga godkännande av planerat avslut.
1. Kontrollera att ett framtida avslut fortfarande kräver ansvarigs
   godkännande.
1. Ångra ändringen och upprepa den inför ikraftträdande.
1. Kontrollera som medförfattare, ansvarig, Reviewer, enbart Admin och
   otilldelad användare; följ även AUTHZ-04 och AUTHZ-05.

**Förväntat resultat:**

- Oförändrat innehåll delar ärende med aktuellt avtal.
  Obeslutade avsteg måste avbrytas uttryckligen. Godkänt ärvt avsteg gäller tills
  ersättningsavtalet börjar gälla; ursprungligt beslut och separat avslut bevaras.
  Ångring upphäver planen och behåller godkännandet. Författare kan förbereda,
  men endast tilldelad ansvarig fattar avtalsbeslut och godkänner avstegsavslut.
  Endast Reviewer fattar granskningsbeslut. Otilldelad användare nekas åtkomst.

Prova även ett avsteg som tillkommer i aktuellt avtal efter att kravet ändrats
i utkastet. Bekräftelsen ska blockera ett obeslutat ärende och kräva ansvarigs
uttryckliga godkännande av planerat avslut för ett nytt godkänt avsteg. Skapa
ett avsteg direkt från kravraden i ett kommande avtal. En begäran eller ett
beslut från en tidigare avtalsvy ska avvisas även om samma innehåll finns kvar
i aktuellt avtal.

Fäll in sidhuvudet. Endast avtalsdatum och status visas efter etiketten Avtal.
Öppna väljaren med pilen och välj ett tidigare avtal med tangentbordet.
Kontrollera att fokus återgår till pilen, att valt avtal bevaras när sidhuvudet
fälls ut och att fullständiga avtalsuppgifter och tillåtna åtgärder går att nå.
Utan avtal är Inget en text utan pil i hopfällt läge.

<a id="spec-25"></a>

### SPEC-25: rätta referens och datum

**Syfte:** Kontrollera följderna av rättelser av redan registrerade
avtalsuppgifter.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget underlag med ett bibliotekskrav och ett
lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja
aktuell version från historik.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Uppgifterna för det kommande avtalet går att
rätta.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-25: correct and cancel the first upcoming agreement, then
resume independent working content”.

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
    "purpose": "Uppgifterna för det kommande avtalet går att rätta.",
    "caseId": "SPEC-25"
  },
  "reference": "Använd ett eget underlag med ett bibliotekskrav och ett lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja aktuell version från historik.",
  "outcomes": [
    "Referens och datum är obligatoriska och konflikter avvisas. Rättelser registrerar aktör, tid och gamla/nya värden utan skälfråga. Dagens datum kräver uttrycklig bekräftelse av omedelbart ikraftträdande. Passerat utkastdatum måste rättas; det ändras inte automatiskt. Datum efter ikraftträdande är låst. Nytt framtida datum flyttar även planerade avstegsavslut."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dubbletter avvisas med meddelande på valt språk. Svenska och engelska provas vid cirka 320 pixlars bredd.",
      "caseId": "SPEC-22"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Dubbletter avvisas med meddelande på valt språk.
  Svenska och engelska provas vid cirka 320 pixlars bredd.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-22: keyboard agreement selection and localized duplicate
  validation at 320px”.

**Steg:**

1. Prova tom och redan använd referens samt ett redan använt avtalsdatum.
1. Rätta en referens och kontrollera ändringshistoriken.
1. Flytta ett kommande avtal till dagens datum och avbryt först bekräftelsen;
   upprepa och bekräfta.
1. Prova ett utkast vars datum har passerat samt datumrättelse för ett aktuellt
   avtal.

**Förväntat resultat:**

- Referens och datum är obligatoriska och konflikter
  avvisas. Rättelser registrerar aktör, tid och gamla/nya värden utan skälfråga.
  Dagens datum kräver uttrycklig bekräftelse av omedelbart ikraftträdande. Passerat
  utkastdatum måste rättas; det ändras inte automatiskt. Datum efter ikraftträdande
  är låst. Nytt framtida datum flyttar även planerade avstegsavslut.

<a id="spec-26"></a>

### SPEC-26: ta bort utkast och avbryt kommande avtal

**Syfte:** Följ vad som bevaras när ett utkast tas bort eller ett kommande
avtal avbryts.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget underlag med ett bibliotekskrav och ett
lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja
aktuell version från historik.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Avbrutna kommande avtal finns kvar i historiken.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-26: show compact future and cancelled changes while viewing
an earlier agreement”.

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
    "purpose": "Avbrutna kommande avtal finns kvar i historiken.",
    "caseId": "SPEC-26"
  },
  "reference": "Använd ett eget underlag med ett bibliotekskrav och ett lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja aktuell version från historik.",
  "outcomes": [
    "Utkastet och dess egna ändringar och avsteg försvinner; delade aktuella ärenden bevaras. Kravändringar i ett avbrutet avtal markeras **Avbrutet — trädde aldrig i kraft**. Ersättningens ändring jämförs med dess verkliga föregående avtal, inte med det avbrutna avtalet. Kommande avtal bevaras som **Avbrutet** med fryst innehåll och egen historik. Dess egna obeslutade avsteg avbryts och planer för aktuella avsteg upphävs. Ersättningen utgår från aktuellt avtal. Efter avbrott av första framtida avtalet visas **Inget** med självständigt redigerbara krav; historiken påverkas inte av fortsatt arbete. Avbruten referens förblir upptagen, medan dess datum kan återanvändas."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter avbrutet kommande avtal kan användaren fortsätta med fristående arbetsinnehåll.",
      "caseId": "SPEC-25"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ett väntande utkast kan tas bort.",
      "caseId": "SPEC-27"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Efter avbrutet kommande avtal kan användaren
  fortsätta med fristående arbetsinnehåll.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-25: correct and cancel the first upcoming agreement, then
  resume independent working content”.
- Utveckling · användarflöde. Ett väntande utkast kan tas bort.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-27: discard a pending draft, record agreement end and
  prepare an extension in the same specification”.

**Steg:**

1. Ta bort ett utkast som har egna avsteg och delar ett aktuellt ärende.
1. Avbryt därefter ett bekräftat kommande avtal med skäl.
1. Skapa en ersättning.
1. Upprepa avbrottet för det första framtida avtalet utan aktuellt avtal.
1. Kontrollera kravets **Historik** från ett äldre avtal efter att en
   ersättning har skapats för ett avbrutet kommande avtal.

**Förväntat resultat:**

- Utkastet och dess egna ändringar och avsteg försvinner;
  delade aktuella ärenden bevaras. Kravändringar i ett avbrutet avtal markeras
  **Avbrutet — trädde aldrig i kraft**. Ersättningens ändring jämförs med dess
  verkliga föregående avtal, inte med det avbrutna avtalet.
  Kommande avtal bevaras som **Avbrutet** med
  fryst innehåll och egen historik. Dess egna obeslutade avsteg avbryts och planer
  för aktuella avsteg upphävs. Ersättningen utgår från aktuellt avtal. Efter
  avbrott av första framtida avtalet visas **Inget** med självständigt redigerbara
  krav; historiken påverkas inte av fortsatt arbete. Avbruten referens förblir
  upptagen, medan dess datum kan återanvändas.

<a id="spec-27"></a>

### SPEC-27: upphört avtal och kort förlängning

**Syfte:** Avsluta och förläng ett avtal med bevarad historik.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget underlag med ett bibliotekskrav och ett
lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja
aktuell version från historik.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Avtalets upphörande registreras och en förlängning
förbereds i samma underlag.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-27: discard a pending draft, record agreement end and prepare
an extension in the same specification”.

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
    "purpose": "Avtalets upphörande registreras och en förlängning förbereds i samma underlag.",
    "caseId": "SPEC-27"
  },
  "reference": "Använd ett eget underlag med ett bibliotekskrav och ett lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja aktuell version från historik.",
  "outcomes": [
    "Väntande avtal blockerar avslut tills det hanterats. Slutdatum och registreringstid visas separat. Uppföljningen fryses, obeslutade avsteg avbryts och endast gällande godkännanden får separata avslut vid registreringen. Utgångna godkännanden ingår inte i förhandsvisningen av berörda avsteg; deras historiska kopplingar bevaras. Förlängningen fortsätter samma kravunderlag. Verifierade resultat följer med, medan tidigare **Avviken** börjar som **Inkluderad** och kräver nytt godkänt avsteg. Tidigare avtal och eventuellt mellanrum bevaras."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Registrera att aktuellt avtal upphört med slutdatum och skäl.
1. Prova först med ett väntande avtal och hantera det uttryckligen.
1. Skapa sedan ett nytt avtal från det senast upphörda avtalet och bekräfta.
1. Kontrollera tidigare verifierade och avvikna krav samt historiska rapporter.

**Förväntat resultat:**

- Väntande avtal blockerar avslut tills det hanterats.
  Slutdatum och registreringstid visas separat. Uppföljningen fryses, obeslutade
  avsteg avbryts och endast gällande godkännanden får separata avslut vid
  registreringen. Utgångna godkännanden ingår inte i förhandsvisningen av
  berörda avsteg; deras historiska kopplingar bevaras.
  Förlängningen fortsätter samma kravunderlag. Verifierade resultat följer med,
  medan tidigare **Avviken** börjar som **Inkluderad** och kräver nytt godkänt
  avsteg. Tidigare avtal och eventuellt mellanrum bevaras.

<a id="spec-28"></a>

### SPEC-28: rapportera valt avtal och bevara historik

**Syfte:** Kontrollera att rapporter och exporter använder innehållet i valt
avtal.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget underlag med ett bibliotekskrav och ett
lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja
aktuell version från historik.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Historiska rapporter och exporter avser valt
avtal.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-28: edit the complete agreement in the requirement list and
retain historical content and output”.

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
    "purpose": "Historiska rapporter och exporter avser valt avtal.",
    "caseId": "SPEC-28"
  },
  "reference": "Använd ett eget underlag med ett bibliotekskrav och ett lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja aktuell version från historik.",
  "outcomes": [
    "Varje utdata anger valt avtals referens, avtalsdatum och status samt använder dess krav och uppföljning. Utkast, kommande och avbrutet identifieras tydligt. Tidigare resultat påverkas inte av senare uppföljning; senare avstegshändelser visas separat. Behörighet och befintliga exportformat gäller även för historiska sammanhang. Tidigare, avslutade och avbrutna avtal visar upphörd tillåtelse utan att ange aktuellt behov av uppföljning."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Exportera och skapa rapport för aktuellt avtal, utkast, kommande, tidigare
   och avbrutet avtal med samma listfilter.
1. Ändra aktuell uppföljning och öppna en tidigare rapport igen.
1. Granska aktuella och senare avstegshändelser.
1. Kontrollera ett avslutat godkännande på ett krav som inte är Verifierat.

**Förväntat resultat:**

- Varje utdata anger valt avtals referens, avtalsdatum och
  status samt använder dess krav och uppföljning. Utkast, kommande och avbrutet
  identifieras tydligt. Tidigare resultat påverkas inte av senare uppföljning;
  senare avstegshändelser visas separat. Behörighet och befintliga exportformat
  gäller även för historiska sammanhang.
  Tidigare, avslutade och avbrutna avtal visar upphörd tillåtelse utan att ange
  aktuellt behov av uppföljning.

<a id="spec-29"></a>

### SPEC-29: ta bara bort krav med användningsstatus Inkluderad

**Syfte:** Avgör vilka markerade krav som får tas bort från underlaget.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget underlag med ett bibliotekskrav och ett
lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja
aktuell version från historik.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Bara krav med rätt användningsstatus kan tas bort.
Vid blandat urval förklaras begränsningen. Svenska och engelska provas före
det första avtalet och i avtalsutkast.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-29: restricts removal to included items and explains mixed
selections”.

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
    "purpose": "Bara krav med rätt användningsstatus kan tas bort. Vid blandat urval förklaras begränsningen. Svenska och engelska provas före det första avtalet och i avtalsutkast.",
    "caseId": "SPEC-29"
  },
  "reference": "Använd ett eget underlag med ett bibliotekskrav och ett lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja aktuell version från historik.",
  "outcomes": [
    "Endast Inkluderad tillåter borttagning för båda typerna. Ett blandat urval spärrar hela åtgärden; inget krav hoppas tyst över. Förklaringen anger det faktiska hindret, visas vid fokus och hovring och kan läsas utan klick. Knappens titel för markerade krav anger samma hinder; när borttagning tillåts visar titeln åtgärden och antalet markerade krav på valt språk. Enter på spärrad åtgärd gör ingen ändring. Servern kontrollerar aktuellt tillstånd; ett avvisat anrop ändrar varken innehåll, medlemskap eller avstegshistorik. Behörighet, avtalslåsning och avstegsbeslut gäller även med Inkluderad. Borttagningen kvarstår efter omladdning; bibliotekskravet finns kvar i kravbiblioteket. Ett borttaget utkastkrav markeras som Borttaget."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Lägg till ett bibliotekskrav och ett lokalt krav i samma kravunderlag.
1. Prova enskild borttagning och markerade krav med **Inkluderad**.
1. Upprepa med **Pågående**, **Implementerad**, **Verifierad**, **Avviken** med
   godkänt avsteg samt **Ej tillämpbar**.
1. Markera också ett blandat urval med olika statusar.
1. Prova utan avtal och i ett redigerbart avtalsutkast.
1. Växla mellan svenska och engelska och nå den inaktiverade åtgärden med Tab.
1. Läs förklaringen med hjälpmedel och prova Enter.
1. Ändra status i en annan session före borttagning.
1. Återställ till Inkluderad, ta bort kraven och ladda om sidan.
1. Prova även väntande avsteg, godkänt avsteg utan rätt att godkänna avslut,
   läsbehörighet utan skrivbehörighet samt ett bekräftat avtal.

**Förväntat resultat:**

- Endast Inkluderad tillåter borttagning för båda typerna.
  Ett blandat urval spärrar hela åtgärden; inget krav hoppas tyst över.
  Förklaringen anger det faktiska hindret, visas vid fokus och hovring och kan
  läsas utan klick. Knappens titel för markerade krav anger samma hinder; när
  borttagning tillåts visar titeln åtgärden och antalet markerade krav på valt språk.
  Enter på spärrad åtgärd gör ingen ändring. Servern kontrollerar
  aktuellt tillstånd; ett avvisat anrop ändrar varken innehåll, medlemskap eller
  avstegshistorik. Behörighet, avtalslåsning och avstegsbeslut gäller även med
  Inkluderad. Borttagningen kvarstår efter omladdning; bibliotekskravet finns
  kvar i kravbiblioteket. Ett borttaget utkastkrav markeras som Borttaget.

<a id="spec-30"></a>

### SPEC-30: fäll ihop paneler med tangentbord

**Syfte:** Växla paneler och nå deras kontroller med tangentbordet.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett kravunderlag där båda panelerna har innehåll.
Anteckna panelernas ursprungliga läge och bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Tangentbordet växlar panelläge och knapparna anger
åtgärden på valt språk. Tangentbordet provas på svenska och engelska.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-30: uses keyboard controls to switch panels at different
widths”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Tangentbordet växlar panelläge och knapparna anger åtgärden på valt språk. Tangentbordet provas på svenska och engelska.",
    "caseId": "SPEC-30"
  },
  "reference": "Öppna ett kravunderlag där båda panelerna har innehåll. Anteckna panelernas ursprungliga läge och bredd.",
  "outcomes": [
    "Minst en panel är alltid öppen. Öppningsknappen visar panelens grundnamn och eventuell aktiv sekundär tabb. RFI använder tillägget `RFI`. Rätt tabb återkommer vid öppning. Knapparna fungerar med Enter och blanksteg, fokus förblir synligt och hjälpmedel får öppet eller hopfällt tillstånd. Fönsterändring bevarar vald layout och aktiv tabb. Flikarnas åtgärder går att nå med tangentbord under flikarna. Hela RFI-läget och förklaringen visas vid tangentbordsfokus eller hovring, även när texten är för lång för raden. Texten förblir öppen när pekaren flyttas till förklaringen. Escape stänger förklaringen och behåller fokus. Även i låst läge med smal panel går texten att läsa och exportknapparna att använda utan att text och knappar täcker varandra. Åtgärder för grupper och enskilda rader finns kvar vid respektive innehåll."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Texten om låst RFI-läge och åtgärderna ryms i smal panel.",
      "caseId": "SPEC-78"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Förklaringen till RFI-läget går att läsa med tangentbordet.",
      "caseId": "SPEC-79"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Verktygsradens åtgärder är åtkomliga i smal panel.",
      "caseId": "SPEC-80"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Panelernas kontroller ryms i det valda navigationsläget. Båda navigationslägena och båda temana provas vid 1440 och 1920 pixlars bredd.",
      "caseId": "SPEC-94"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Texten om låst RFI-läge och åtgärderna ryms i
  smal panel.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-78: reads the locked RFI mode without overlapping actions
  in a narrow panel”.
- Utveckling · användarflöde. Förklaringen till RFI-läget går att läsa med
  tangentbordet.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-79: reads the full RFI mode explanation with the keyboard”.
- Utveckling · användarflöde. Verktygsradens åtgärder är åtkomliga i smal
  panel.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-80: keeps multiple package selections and toolbar actions
  usable at narrow widths”.
- Utveckling · teknisk kontroll. Panelernas kontroller ryms i det valda
  navigationsläget. Båda navigationslägena och båda temana provas vid 1440 och
  1920 pixlars bredd.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-94: keeps compact headers and independent lists readable”.

**Steg:**

1. Öppna ett kravunderlag med krav och kontrollera att dess namn går att läsa
   ovanför panelerna.
1. Öppna Kravbibliotek med tangentbord.
1. Använd panelknappen före tabbarna för att fälla ihop höger panel och sedan
   den enda öppna vänsterpanelen.
1. Upprepa åt andra hållet och öppna sedan båda.
1. Prova Behovsreferenser, RFI-frågelista och Kravurvalsfrågor som aktiva
   tabbar.
1. Fäll ihop och öppna varje panel.
1. Ändra fönsterbredd medan en panel är hopfälld.
1. Upprepa på engelska.
1. Använd knappraden under Behovsreferenser för att öppna Ny behovsreferens.
1. I RFI-frågelistan, tabba till lägesförklaringen och läs hela texten.
1. Stäng förklaringen med Escape och fortsätt med Tab till filterknappen.
1. Kontrollera att fokus på RFI-fliken behålls när listan laddas färdigt.
1. Kontrollera även CSV, PDF och låsning i samma knapprad.

**Förväntat resultat:**

- Minst en panel är alltid öppen. Öppningsknappen visar
  panelens grundnamn och eventuell aktiv sekundär tabb. RFI använder tillägget
  `RFI`. Rätt tabb återkommer vid öppning. Knapparna fungerar med Enter och
  blanksteg, fokus förblir synligt och hjälpmedel får öppet eller hopfällt
  tillstånd. Fönsterändring bevarar vald layout och aktiv tabb.
  Flikarnas åtgärder går att nå med tangentbord under flikarna.
  Hela RFI-läget och förklaringen visas vid tangentbordsfokus eller hovring,
  även när texten är för lång för raden. Texten förblir öppen när pekaren
  flyttas till förklaringen. Escape stänger förklaringen och behåller fokus.
  Även i låst läge med smal panel går texten att läsa och exportknapparna
  att använda utan att text och knappar täcker varandra.
  Åtgärder för grupper och enskilda rader finns kvar vid respektive innehåll.

<a id="spec-31"></a>

### SPEC-31: kom ihåg senaste kravunderlagets layout

**Syfte:** Behåll den senaste panelvyn när användaren återvänder till
underlaget.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett kravunderlag där båda panelerna har innehåll.
Anteckna panelernas ursprungliga läge och bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Senaste panelläget finns kvar efter omladdning och
besök på annan sida.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-31: keeps only the latest specification layout across reloads
and other pages”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "title": "chromium > SPEC-31: keeps only the latest specification layout across reloads and other pages",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Senaste panelläget finns kvar efter omladdning och besök på annan sida."
  },
  "reference": "Öppna ett kravunderlag där båda panelerna har innehåll. Anteckna panelernas ursprungliga läge och bredd.",
  "outcomes": [
    "A börjar med endast vänster panel. Omladdning och återbesök via listan återställer det manuella valet. B börjar med båda panelerna. Återkomsten från B använder A:s grundlayout och standardfördelningen 60/40 mellan panelerna. Omladdning och återbesök via listan bevarar även vald breddfördelning. Otillgänglig eller ogiltig lagring hindrar inte hopfällning och öppning. Bibliotekskrav och kravunderlagslokala krav räknas båda som innehåll."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Panelläget går att ändra när webbläsarlagringen är otillgänglig.",
      "caseId": "SPEC-91"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En ogiltig sparad inställning ger standardläget för innehållet.",
      "caseId": "SPEC-92"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Panelläget går att ändra när webbläsarlagringen
  är otillgänglig.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-91: unavailable browser storage still permits panel
  transitions”.
- Utveckling · användarflöde. En ogiltig sparad inställning ger standardläget
  för innehållet.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-92: invalid saved layout falls back to the content
  default”.

**Steg:**

1. Öppna underlag A med krav utan sparad layout.
1. Öppna båda panelerna och ändra deras bredder.
1. Välj endast höger panel och ladda om.
1. Besök kravunderlagslistan och återvänd till A.
1. Öppna ett tomt underlag B och återvänd därefter till A.
1. Prova även med blockerad webbläsarlagring och med en ogiltig sparad layout.

**Förväntat resultat:**

- A börjar med endast vänster panel. Omladdning och
  återbesök via listan återställer det manuella valet. B börjar med båda
  panelerna. Återkomsten från B använder A:s grundlayout och standardfördelningen
  60/40 mellan panelerna.
  Omladdning och återbesök via listan bevarar även vald breddfördelning.
  Otillgänglig eller
  ogiltig lagring hindrar inte hopfällning och öppning. Bibliotekskrav och
  kravunderlagslokala krav räknas båda som innehåll.

<a id="spec-32"></a>

### SPEC-32: bevara panelens arbete under sidbesöket

**Syfte:** Fortsätt på samma ställe efter att en panel dolts eller ändrat
storlek.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett kravunderlag där båda panelerna har innehåll.
Anteckna panelernas ursprungliga läge och bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Markering, osparat filter och rullningsläge finns
kvar när paneler döljs och ändrar bredd.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-32: preserves selection, unsaved filters and scroll while
hiding and resizing panels”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "title": "chromium > SPEC-32: preserves selection, unsaved filters and scroll while hiding and resizing panels",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Markering, osparat filter och rullningsläge finns kvar när paneler döljs och ändrar bredd."
  },
  "reference": "Öppna ett kravunderlag där båda panelerna har innehåll. Anteckna panelernas ursprungliga läge och bredd.",
  "outcomes": [
    "Markeringar, filter, sortering, expanderade rader, inmatning och scrollposition finns kvar. Inga krav läggs till eller tas bort och ingen redigering sparas av hopfällningen. Nollträffar ändrar inte layout."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Utfällt krav och inmatad frågetext finns kvar i arbetsytan.",
      "caseId": "SPEC-93"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Utfällt krav och inmatad frågetext finns kvar i
  arbetsytan.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-93: keeps an expanded requirement and component-owned
  question input”.

**Steg:**

1. Öppna Kravbibliotek, markera ett krav och ange ett krav-ID-filter.
1. Scrolla i listan och dra avdelaren för att ändra panelbredderna.
1. Fäll ihop panelen, ändra fönsterbredd åt båda hållen och öppna panelen igen.
1. Prova också sortering, expanderade rader och pågående inmatning på en
   sekundär tabb.
1. Sök efter något som inte ger träffar.

**Förväntat resultat:**

- Markeringar, filter, sortering, expanderade rader,
  inmatning och scrollposition finns kvar. Inga krav läggs till eller tas bort
  och ingen redigering sparas av hopfällningen. Nollträffar ändrar inte layout.

<a id="spec-33"></a>

### SPEC-33: ändra panelbredder med pekare

**Syfte:** Anpassa arbetsytan genom att dra panelgränsen.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett kravunderlag där båda panelerna har innehåll.
Anteckna panelernas ursprungliga läge och bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Båda panelerna följer dragningen med bibehållet
mellanrum och oförändrade tabellkolumner.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-33: resizes both panels live without changing their gap or
table columns”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "title": "chromium > SPEC-33: resizes both panels live without changing their gap or table columns",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Båda panelerna följer dragningen med bibehållet mellanrum och oförändrade tabellkolumner."
  },
  "reference": "Öppna ett kravunderlag där båda panelerna har innehåll. Anteckna panelernas ursprungliga läge och bredd.",
  "outcomes": [
    "Panelerna ändrar bredd under dragningen och behåller sitt innehåll. Dubbelklick återställer förvalda panelproportioner."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna båda panelerna i ett kravunderlag på en bred skärm.
1. Dra avdelaren mellan panelerna åt båda hållen.
1. Dubbelklicka på avdelaren.

**Förväntat resultat:**

- Panelerna ändrar bredd under dragningen och behåller
  sitt innehåll. Dubbelklick återställer förvalda panelproportioner.

<a id="spec-34"></a>

### SPEC-34: ändra och bevara panelbredder med tangentbord

**Syfte:** Ställ in panelernas bredd med tangentbordet och läs sedan in vyn
igen.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett kravunderlag där båda panelerna har innehåll.
Anteckna panelernas ursprungliga läge och bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Panelbredden kan styras med tangentbordet och
består efter omladdning och flikbyte.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-34: keyboard resizing survives reloads, tabs, collapse and
responsive widths”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "title": "chromium > SPEC-34: keyboard resizing survives reloads, tabs, collapse and responsive widths",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Panelbredden kan styras med tangentbordet och består efter omladdning och flikbyte."
  },
  "reference": "Öppna ett kravunderlag där båda panelerna har innehåll. Anteckna panelernas ursprungliga läge och bredd.",
  "outcomes": [
    "Piltangenterna ändrar bredd, med större steg med Shift. Valet bevaras vid omladdning, tabbbyte och hopfällning. Smala fönster visar staplade paneler utan avdelare; breda fönster återställer valt läge. Enter återställer förvalda panelproportioner. Piltangenter fäller inte ihop paneler."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna båda panelerna och fokusera avdelaren med Tab.
1. Använd vänster- och högerpil, även tillsammans med Shift.
1. Ladda om, byt tabb, fäll ihop och öppna en panel och ändra fönsterbredd.
1. Tryck Enter på avdelaren.

**Förväntat resultat:**

- Piltangenterna ändrar bredd, med större steg med
  Shift. Valet bevaras vid omladdning, tabbbyte och hopfällning. Smala fönster
  visar staplade paneler utan avdelare; breda fönster återställer valt läge.
  Enter återställer förvalda panelproportioner. Piltangenter fäller inte ihop paneler.

<a id="spec-35"></a>

### SPEC-35: förhandsvisa och avbryt hopfällning vid dragning

**Syfte:** Se vilken panel som kommer att stängas innan dragningen slutförs.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett kravunderlag där båda panelerna har innehåll.
Anteckna panelernas ursprungliga läge och bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Dragning visar vilken panel som ska stängas och
kan avbrytas eller fullföljas. Samma dragprov upprepas för vänster och höger
panel.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-35: previews, cancels and completes drag-to-collapse for both
panels”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Dragning visar vilken panel som ska stängas och kan avbrytas eller fullföljas. Samma dragprov upprepas för vänster och höger panel.",
    "caseId": "SPEC-35"
  },
  "reference": "Öppna ett kravunderlag där båda panelerna har innehåll. Anteckna panelernas ursprungliga läge och bredd.",
  "outcomes": [
    "Panelen förblir öppen tills pekaren släpps i läget för hopfällning. Texten förklarar vad fortsatt dragning eller släpp gör. Återdragning avbryter förhandsvisningen och Escape återställer bredderna från dragningens start. Efter hopfällning har öppningsknappen fokus. När panelen öppnas återkommer bredderna från före dragningen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna båda panelerna och ändra deras bredder.
1. Dra en panel så smal att uppmaningen att fortsätta dra visas.
1. Fortsätt tills panelen tonas ned.
1. Dra tillbaka och prova Escape.
1. Dra sedan tills panelen tonas ned igen och släpp.
1. Öppna panelen med tangentbord.
1. Upprepa för den andra panelen.

**Förväntat resultat:**

- Panelen förblir öppen tills pekaren släpps i läget
  för hopfällning. Texten förklarar vad fortsatt dragning eller släpp gör.
  Återdragning avbryter förhandsvisningen och Escape återställer bredderna
  från dragningens start. Efter hopfällning har öppningsknappen fokus. När
  panelen öppnas återkommer bredderna från före dragningen.

<a id="spec-36"></a>

### SPEC-36: bevara breddval vid avbrutna gester och fönsterändringar

**Syfte:** Behåll vald bredd när fönstret ändras eller dragningen avbryts.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett kravunderlag där båda panelerna har innehåll.
Anteckna panelernas ursprungliga läge och bredd.

**Kräver mänsklig observation:** Prova dragningen med pekskärm och penna.
Anteckna om panelen följer handen och om avbruten dragning återställer läget.
De automatiska testerna skickar pekhändelser.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "physical-input",
    "observation": "Prova dragningen med pekskärm och penna. Anteckna om panelen följer handen och om avbruten dragning återställer läget. De automatiska testerna skickar pekhändelser."
  },
  "reference": "Öppna ett kravunderlag där båda panelerna har innehåll. Anteckna panelernas ursprungliga läge och bredd.",
  "outcomes": [
    "Smalare fönster begränsar bredderna utan att skriva över valet eller fälla ihop paneler. Mer utrymme återställer valet. Avbrutna dragningar återställer föregående bredder. Om stapling döljer den fokuserade avdelaren flyttas fokus till vänster panels hopfällningsknapp. Slutförda gester med touch och penna ändrar bredderna på samma sätt som med mus."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-36: clamps narrow workspaces without losing the preferred ratio and cancels interrupted drags",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Fördelningen begränsas i smal vy men det tidigare valet finns kvar. Avbruten dragning återställs."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dragning med pekskärm eller penna ändrar bredden. Avbruten pekhändelse återställer läget.",
      "caseId": "SPEC-87"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Fördelningen begränsas i smal vy men det
  tidigare valet finns kvar. Avbruten dragning återställs.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-36: clamps narrow workspaces without losing the preferred
  ratio and cancels interrupted drags”.
- Utveckling · användarflöde. Dragning med pekskärm eller penna ändrar
  bredden. Avbruten pekhändelse återställer läget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-87: resizes panels with touch or pen and cancels lost
  gestures”.

**Steg:**

1. Ändra panelernas bredder och gör fönstret smalare och sedan bredare.
1. Starta en dragning och gör fönstret så smalt att panelerna staplas.
1. Prova även dragning med touch eller penna på en bred skärm och avbryt en
   gest.
1. Gör därefter en fullständig dragning med samma inmatningssätt.

**Förväntat resultat:**

- Smalare fönster begränsar bredderna utan att skriva
  över valet eller fälla ihop paneler. Mer utrymme återställer valet.
  Avbrutna dragningar återställer föregående bredder. Om stapling döljer den
  fokuserade avdelaren flyttas fokus till vänster panels hopfällningsknapp.
  Slutförda gester med
  touch och penna ändrar bredderna på samma sätt som med mus.

<a id="spec-37"></a>

### SPEC-37: granska behovsreferenser igen efter konflikt

**Syfte:** Skydda värdena som granskats före en gemensam tilldelning.

**Användare:** `ada.admin` i två separata webbläsarsessioner.

**Förutsättningar:** Ett redigerbart kravunderlag med tre inkluderade krav
utan avsteg och två behovsreferenser. Markera alla tre i första sessionen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. En konflikt om behovsreferensen kräver en ny
granskning.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-37:
rejects needs-reference conflicts until renewed review”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-37: rejects needs-reference conflicts until renewed review",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "En konflikt om behovsreferensen kräver en ny granskning."
  },
  "reference": "Ett redigerbart kravunderlag med tre inkluderade krav utan avsteg och två behovsreferenser. Markera alla tre i första sessionen.",
  "outcomes": [
    "Konflikten kräver ny granskning. Ingen del av tilldelningen sparas.",
    "Upprepad bekräftelse i samma dialog skickar inte en ny tilldelning.",
    "Efter ny granskning sparas hela urvalet. Bekräftade krav-ID:n visas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Tilldela behovsreferens** och välj den andra referensen.
2. Ändra ett av kravens behovsreferens i den andra sessionen.
3. Bekräfta tilldelningen i första sessionen och försök bekräfta en gång till.
4. Stäng dialogen, öppna den igen, granska aktuellt urval och bekräfta.

**Förväntat resultat:**

- Konflikten kräver ny granskning. Ingen del av tilldelningen sparas.
- Upprepad bekräftelse i samma dialog skickar inte en ny tilldelning.
- Efter ny granskning sparas hela urvalet. Bekräftade krav-ID:n visas.

<a id="spec-38"></a>

### SPEC-38: behåll blandade avstegsresultat när vyn inte kan uppdateras

**Syfte:** Skilja sparade, avvisade och osäkra avstegsansökningar.

**Användare:** `ada.admin`.

**Förutsättningar:** Tre inkluderade krav utan avsteg i ett redigerbart
kravunderlag. Använd webbläsarens nätverksverktyg eller en testproxy för att
avvisa den andra avstegsbegäran med 409, svara med ett SQL-fel för den tredje
och blockera efterföljande läsning av kravlistan. Playwright simulerar dessa
fel.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Blandade utfall för avstegen finns kvar även om
uppdateringen misslyckas.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-38:
retains mixed deviation results when refresh fails”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-38: retains mixed deviation results when refresh fails",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Blandade utfall för avstegen finns kvar även om uppdateringen misslyckas."
  },
  "reference": "Tre inkluderade krav utan avsteg i ett redigerbart kravunderlag. Använd webbläsarens nätverksverktyg eller en testproxy för att avvisa den andra avstegsbegäran med 409, svara med ett SQL-fel för den tredje och blockera efterföljande läsning av kravlistan. Playwright simulerar dessa fel.",
  "outcomes": [
    "Resultatet identifierar sparat, inte sparat och okänt resultat med krav-ID.",
    "SQL-felets säkra meddelande, referens, kod och UTC-tidpunkt finns kvar vid det osäkra kravets ID även när listans uppdatering misslyckas.",
    "Endast det avvisade kravet är fortfarande markerat. Sparade avsteg upprepas inte när tillståndet läses in.",
    "Texten skiljer ett misslyckat sparande från en misslyckad uppdatering av vyn och kräver kontroll av sparat tillstånd för osäkra resultat."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Markera tre krav och begär avsteg med en gemensam motivering.
2. Kontrollera resultatet när listans uppdatering misslyckas.
3. Släpp blockeringen och välj **Läs in sparat tillstånd**.
4. Öppna det osäkra kravets detalj och kontrollera dess avsteg innan du
   överväger att markera det och upprepa åtgärden.

**Förväntat resultat:**

- Resultatet identifierar sparat, inte sparat och okänt resultat med krav-ID.
- SQL-felets säkra meddelande, referens, kod och UTC-tidpunkt finns kvar vid
  det osäkra kravets ID även när listans uppdatering misslyckas.
- Endast det avvisade kravet är fortfarande markerat. Sparade avsteg upprepas
  inte när tillståndet läses in.
- Texten skiljer ett misslyckat sparande från en misslyckad uppdatering av
  vyn och kräver kontroll av sparat tillstånd för osäkra resultat.

<a id="spec-39"></a>

### SPEC-39: behåll lyckade avsteg när vyn inte kan uppdateras

**Syfte:** Visa bekräftade sparningar även när efterföljande läsning fallerar.

**Användare:** `ada.admin`.

**Förutsättningar:** Tre inkluderade krav utan avsteg. Blockera listans
läsning efter att avstegsbegärandena har lyckats, enligt SPEC-38.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Alla lyckade avsteg visas även om uppdateringen
efteråt misslyckas.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-39:
retains all successful deviation results when refresh fails”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-39: retains all successful deviation results when refresh fails",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Alla lyckade avsteg visas även om uppdateringen efteråt misslyckas."
  },
  "reference": "Tre inkluderade krav utan avsteg. Blockera listans läsning efter att avstegsbegärandena har lyckats, enligt SPEC-38.",
  "outcomes": [
    "Alla tre krav-ID:n visas som sparade och är avmarkerade.",
    "Vyns uppdateringsfel ändrar inte de bekräftade sparresultaten.",
    "Inläsningen skapar inga ytterligare avsteg."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Markera kraven och begär avsteg med gemensam motivering.
2. Kontrollera resultatet när listans uppdatering misslyckas.
3. Släpp blockeringen och läs in sparat tillstånd.

**Förväntat resultat:**

- Alla tre krav-ID:n visas som sparade och är avmarkerade.
- Vyns uppdateringsfel ändrar inte de bekräftade sparresultaten.
- Inläsningen skapar inga ytterligare avsteg.

<a id="spec-40"></a>

### SPEC-40: avvisa hela borttagningen vid konflikt

**Syfte:** Behålla hela urvalet när en gemensam borttagning avvisas.

**Användare:** `ada.admin` i två separata webbläsarsessioner.

**Förutsättningar:** Tre inkluderade krav i ett redigerbart kravunderlag.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Nekad massborttagning lämnar hela urvalet kvar
utan delvis lyckat resultat.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-40:
reports atomic removal rejection without partial success”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-40: reports atomic removal rejection without partial success",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Nekad massborttagning lämnar hela urvalet kvar utan delvis lyckat resultat."
  },
  "reference": "Tre inkluderade krav i ett redigerbart kravunderlag.",
  "outcomes": [
    "Alla tre krav finns kvar. Resultatet visar hela urvalet som inte sparat.",
    "Inga krav rapporteras som borttagna; urvalet behålls för ny granskning."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Markera kraven och öppna bekräftelsen för **Ta bort valda**.
2. Ändra ett kravs användningsstatus i andra sessionen så att borttagning
   inte längre tillåts. Bekräfta i första sessionen.
3. Kontrollera resultatraden och läs in kravunderlaget igen.

**Förväntat resultat:**

- Alla tre krav finns kvar. Resultatet visar hela urvalet som inte sparat.
- Inga krav rapporteras som borttagna; urvalet behålls för ny granskning.

<a id="spec-41"></a>

### SPEC-41: kontrollera sparad behovsreferens efter förlorat svar

**Syfte:** Kontrollera om ett lokalt krav fick sin behovsreferens när
webbläsaren inte fick svar på sparandet.

**Användare:** `petra.specresp` med ett eget redigerbart kravunderlag.

**Förutsättningar:** Använd ett lokalt krav och skapa en behovsreferens som
kravet ännu inte har. Anteckna vilket avtal eller vilket arbetsinnehåll som
visas i avtalsväljaren.

**Separat förberedelse:** Lägg en regel i den lokala testproxyn för nästa
`PATCH /api/requirements-specifications/{specificationId}/items`. Låt
begäran nå servern. När proxyn får ett lyckat svar, bryt förbindelsen till
webbläsaren utan att leverera svaret. Släpp igenom nya läsanrop. Ta bort
regeln efter provet.

För samma felläge när du registrerar ett avsteg, följ [SPEC-46](#spec-46).

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Efter tappat svar visar ny inläsning den sparade
behovsreferensen på det lokala kravet.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-41: inspect committed local needs reference after lost bulk
response”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > SPEC-41: inspect committed local needs reference after lost bulk response",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Efter tappat svar visar ny inläsning den sparade behovsreferensen på det lokala kravet."
  },
  "reference": "Tilldela en behovsreferens till ett lokalt krav. Testproxyn bryter svaret efter att servern har bekräftat sparandet.",
  "outcomes": [
    "Resultatet av sparandet anger Okänt resultat för det markerade kravet.",
    "Inläsningen behåller valet i avtalsväljaren och stänger den öppna detaljen. När detaljen öppnas igen visas den sparade behovsreferensen. Ingen ny ändring skickas av inläsningen.",
    "Om inläsningen misslyckas krävs fortfarande kontroll av sparat tillstånd."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna detaljen för det lokala kravet och markera kravet i listan.
2. Välj **Tilldela behovsreferens**, välj den förberedda referensen och
   bekräfta.
3. Läs **Resultat av sparandet** och välj **Läs in sparat tillstånd**.
   Kontrollera att detaljen stängs. Öppna den igen och läs behovsreferensen.
4. Upprepa med en annan behovsreferens. Låt proxyn stoppa den första
   inläsningen av kravlistan efter att du valt **Läs in sparat tillstånd**.
   Kontrollera resultatet och släpp sedan igenom nästa inläsning.

**Förväntat resultat:**

- **Resultat av sparandet** visar **Okänt resultat** för det markerade kravet.
- Efter lyckad inläsning finns valet i avtalsväljaren kvar. Den öppna detaljen
  stängs, och när du öppnar den igen visas den sparade behovsreferensen.
  Nätverksloggen visar ett sparanrop för tilldelningen.
- Efter misslyckad inläsning finns uppmaningen att kontrollera det sparade
  tillståndet kvar. Nästa lyckade inläsning visar den sparade referensen.

<a id="spec-42"></a>

### SPEC-42: byt språk med två öppna flikar

**Syfte:** Följ båda flikarnas språk, aktuella post och filter genom två
språkbyten.

**Användare:** `ada.admin` i två flikar i samma webbläsare.

**Förutsättningar:** Öppna två flikar i samma webbläsarprofil. Använd kravet
INT0001 och underlaget med ID 920007.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Båda flikarna byter till engelska och tillbaka
till svenska. Öppet krav, vald flik, områdesfilter och adressernas parametrar
och fragment finns kvar.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-42:
language changes preserve each tab’s workspace”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-42: language changes preserve each tab’s workspace",
    "kind": "overlap",
    "coverage": "full",
    "purpose": "Båda flikarna byter till engelska och tillbaka till svenska. Öppet krav, vald flik, områdesfilter och adressernas parametrar och fragment finns kvar."
  },
  "reference": "Öppna två flikar i samma webbläsarprofil. Använd kravet INT0001 och underlaget med ID 920007. Växla från svenska till engelska och tillbaka. Kontrollera att detaljen i första fliken och områdesfiltret i den andra finns kvar.",
  "outcomes": [
    "Båda flikarna följer språkvalet. I kravbiblioteket är `INT0001` utfällt och `?tab=library#detail` finns kvar. Kravunderlaget visar fliken för behovsreferenser med samma områdesparameter och fragment. I webbläsarens nätverkspanel innehåller anropet för underlagets krav (`items`) filtret `areaIds=920001` på båda språken. Under **Krav i underlaget** visas områdesfiltret `PWT-MANUAL Playwright manual cases`."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna `/sv/requirements?selected=INT0001&tab=library#detail` i första
   fliken. Vänta tills kravet visas utfällt och `selected` försvinner.
2. Öppna `/sv/specifications/920007?areaId=920001&leftTab=needs-references#workspace`
   i den andra fliken. Öppna webbläsarens nätverkspanel där, slå på
   bevarad logg och ladda om fliken.
3. Välj **Byt språk** i kravunderlaget. Kontrollera språk, adresser och
   öppet innehåll i båda flikarna. Leta upp anropet till
   `/api/requirements-specifications/920007/items` i loggen och läs
   parametrarna `locale` och `areaIds`.
4. Välj **Switch language** i kravunderlaget och upprepa kontrollerna.
   Öppna sedan **Krav i underlaget** och läs det aktiva områdesfiltret.

**Förväntat resultat:**

- Båda flikarna byter till engelska och därefter till svenska. I
  kravbiblioteket förblir `INT0001` utfällt och `?tab=library#detail` finns
  kvar. Kravunderlaget behåller områdesparametern och `#workspace`, och
  **Needs references** respektive **Behovsreferenser** förblir vald flik.
- Anropet för underlagets krav innehåller `areaIds=920001` på båda språken.
  `locale` byter till `en` och sedan tillbaka till `sv`. Under
  **Krav i underlaget** visas områdesfiltret `PWT-MANUAL Playwright manual cases`.

<a id="spec-44"></a>

### SPEC-44: Läs avtalsåtgärder även när knapptexterna radbryts

**Syfte:** Läs avtalsåtgärder även när knapptexterna radbryts.

**Användare:** `petra.specresp`.

**Förutsättningar:** Skapa ett tillfälligt underlag där Petra är ansvarig.
Lägg till ett lokalt krav, registrera ett första avtal och skapa ett nytt
avtalsutkast med kravet kvar. Använd svenska i applikationen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Jämförelseknappen öppnar det tidigare innehållet.
Testet mäter också radbrytning och plats för åtgärderna.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-44: center wrapped Swedish action labels and keep room for
requirement content”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "caseId": "SPEC-44",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Jämförelseknappen öppnar det tidigare innehållet. Testet mäter också radbrytning och plats för åtgärderna."
  },
  "reference": "Skapa ett tillfälligt underlag där Petra är ansvarig. Lägg till ett lokalt krav, registrera ett första avtal och skapa ett nytt avtalsutkast med kravet kvar. Använd svenska i applikationen.",
  "outcomes": [
    "Hela knapptexterna och deras symboler går att läsa i båda bredderna utan att knapparna täcker kravets innehåll. Jämförelsen visar kravet som det såg ut i det föregående avtalet."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna underlaget, välj Fäll ut sidhuvud och välj avtalsutkastet med Välj
   avtal.
1. Fäll ut kravet och läs knapptexterna under Åtgärder för kravet i en vanlig
   skrivbordsvy och i ett cirka 375 pixlar brett fönster.
1. Välj Jämför med föregående avtal. Läs det tidigare kravets innehåll och
   stäng dialogen med Stäng.

**Förväntat resultat:**

- Hela knapptexterna och deras symboler går att läsa i båda bredderna utan att
  knapparna täcker kravets innehåll. Jämförelsen visar kravet som det såg ut i
  det föregående avtalet.

<a id="spec-46"></a>

### SPEC-46: Kontrollera avsteg när svaret kommer bort efter sparandet

**Syfte:** Kontrollera om ett avsteg redan finns när webbläsaren inte fick
svar på registreringen.

**Användare:** `petra.specresp`.

**Förutsättningar:** Använd ett tillfälligt underlag där Petra är ansvarig.
Lägg till ett bibliotekskrav och ett lokalt krav utan pågående avsteg.
Anteckna vilket avtal eller vilket arbetsinnehåll som visas i avtalsväljaren.

**Separat förberedelse:** Lägg en regel i den lokala testproxyn för nästa
`POST /api/specification-item-deviations/{itemRef}`. Låt begäran nå servern.
När proxyn får ett lyckat svar, bryt förbindelsen till webbläsaren utan att
leverera svaret. Släpp igenom nya läsanrop. Ta bort regeln efter varje variant.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Efter tappat svar visar ny inläsning den sparade
avstegsmotiveringen. Både bibliotekskrav och kravunderlagslokala krav provas.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-46: inspects committed deviations after lost bulk responses”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "caseId": "SPEC-46",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Efter tappat svar visar ny inläsning den sparade avstegsmotiveringen. Både bibliotekskrav och kravunderlagslokala krav provas."
  },
  "reference": "Prova med ett bibliotekskrav och ett lokalt krav. Testproxyn bryter svaret efter att servern har bekräftat registreringen.",
  "outcomes": [
    "Det avbrutna svaret ger ett okänt resultat. Inläsningen behåller valet i avtalsväljaren och stänger den öppna detaljen. När detaljen öppnas igen visas exakt ett avsteg med den angivna motiveringen. Ingen extra registrering sker när det sparade tillståndet läses."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna bibliotekskravets detalj och markera kravet i listan. Välj
   **Begär avsteg för valda (1)**, ange en unik motivering och välj
   **Registrera avsteg**.
2. Läs **Resultat av sparandet** och välj **Läs in sparat tillstånd**.
   Kontrollera att detaljen stängs. Öppna den igen och leta efter
   motiveringen i avstegslistan.
3. Upprepa med det lokala kravet och en annan motivering. Ta bort proxyregeln
   och följ den [gemensamma återställningen](./forberedelser.md#efter-provet).

**Förväntat resultat:**

- **Resultat av sparandet** visar **Okänt resultat** för det markerade kravet.
- Efter inläsningen finns valet i avtalsväljaren kvar. Den öppna detaljen
  stängs. När du öppnar den igen visas exakt ett avsteg med den angivna
  motiveringen. Nätverksloggen visar ett anrop för att registrera avsteget.

<a id="spec-48"></a>

### SPEC-48: Begär bekräftelse när borttagning påverkar ett gällande avsteg

**Syfte:** Begär bekräftelse när borttagning påverkar ett gällande avsteg.

**Användare:** `petra.specresp`.

**Förutsättningar:** Skapa ett lokalt krav i ett tillfälligt underlag där
Petra är ansvarig. Låt Rita godkänna ett avsteg för kravet. Registrera ett
avtal och skapa ett kommande avtalsutkast. Förbered ett redan registrerat men
ännu inte inträtt avslut för avsteget, exempelvis med kontrollerad testdata.
Prova i engelsk vy.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Även ett planerat framtida avslut kräver
medgivande för att ta bort godkänt innehåll.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-48: future ending still requires consent to remove approved
content”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "caseId": "SPEC-48",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Även ett planerat framtida avslut kräver medgivande för att ta bort godkänt innehåll."
  },
  "reference": "Skapa ett lokalt krav i ett tillfälligt underlag där Petra är ansvarig. Låt Rita godkänna ett avsteg för kravet. Registrera ett avtal och skapa ett kommande avtalsutkast. Förbered ett redan registrerat men ännu inte inträtt avslut för avsteget, exempelvis med kontrollerad testdata. Prova i engelsk vy.",
  "outcomes": [
    "Även med ett planerat avslut måste ansvarig bekräfta borttagningen. Bekräftelsen identifierar rätt krav och erbjuder Save and plan ending. Cancel stänger bekräftelsen och lämnar kravet kvar."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna det kommande avtalsutkastet och fäll ut det lokala kravet.
1. Välj Remove requirement och läs bekräftelsen för just kravet.
1. Kontrollera att Save and plan ending går att välja. Välj sedan Cancel och
   kontrollera att kravet ligger kvar.

**Förväntat resultat:**

- Även med ett planerat avslut måste ansvarig bekräfta borttagningen.
  Bekräftelsen identifierar rätt krav och erbjuder Save and plan ending.
  Cancel stänger bekräftelsen och lämnar kravet kvar.

<a id="spec-52"></a>

### SPEC-52: Läs maximal titel och beskrivning i kravunderlagets sidhuvud

**Syfte:** Läs maximal titel och beskrivning i kravunderlagets sidhuvud.

**Användare:** `ada.admin`.

**Förutsättningar:** Skapa tillfälligt ett kravunderlag med 150 tecken i
namnet och 300 tecken i beskrivningen. Kopiera texten till en anteckning som
du kan jämföra med. Upprepa på svenska och engelska i ljust och mörkt tema,
vid cirka 320, 1440 och 1920 pixlars bredd. Prova även med navigationen öppen
vid skrivbordsbredderna.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Användaren kan växla sidhuvudets läge och läsa den
sparade titeln och beskrivningen. Testet kontrollerar även att texterna ryms.
Tre bredder, två teman och båda språken provas. Vid skrivbordsbredderna provas
även båda navigationslägena.
[header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
”chromium > SPEC-52: reads maximum-length titles and descriptions in expanded
and collapsed headers”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/header-layout.spec.ts",
    "caseId": "SPEC-52",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Användaren kan växla sidhuvudets läge och läsa den sparade titeln och beskrivningen. Testet kontrollerar även att texterna ryms. Tre bredder, två teman och båda språken provas. Vid skrivbordsbredderna provas även båda navigationslägena."
  },
  "reference": "Skapa tillfälligt ett kravunderlag med 150 tecken i namnet och 300 tecken i beskrivningen. Kopiera texten till en anteckning som du kan jämföra med. Upprepa på svenska och engelska i ljust och mörkt tema, vid cirka 320, 1440 och 1920 pixlars bredd. Prova även med navigationen öppen vid skrivbordsbredderna.",
  "outcomes": [
    "Titeln och statusen går att läsa i det hopfällda sidhuvudet. Efter uppfällning visas hela namnet och beskrivningen utan överlappning eller avklippt text."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna underlaget. Läs namn och livscykelstatus med sidhuvudet hopfällt.
1. Välj Fäll ut sidhuvud och jämför den synliga titeln och beskrivningen med
   anteckningen.
1. Fäll ihop sidhuvudet och kontrollera att du kan fortsätta använda
   kravlistorna. Upprepa i nästa variant och ta bort testunderlaget när provet
   är klart.

**Förväntat resultat:**

- Titeln och statusen går att läsa i det hopfällda sidhuvudet. Efter
  uppfällning visas hela namnet och beskrivningen utan överlappning eller
  avklippt text.

<a id="spec-73"></a>

### SPEC-73: Behåll sökningen när listans vy och bredd ändras

**Syfte:** Behåll sökningen när listans vy och bredd ändras.

**Användare:** `ada.admin`.

**Förutsättningar:** Öppna den seedade kravunderlagslistan. Välj en sökterm
som ger minst ett känt kravunderlag. Prova ljust och mörkt tema vid cirka 320,
768, 1440 och 1920 pixlars bredd. Prova även expanderad navigation vid
skrivbordsbredderna.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Vyerna behåller sökningen och listan går att läsa
med vald fönsterbredd. Testet provar 320, 768, 1440 och 1920 pixlars bredd.
[list.spec.ts](../../tests/integration/specifications/list.spec.ts)
”chromium > SPEC-73: preserves search and readable geometry across list
views”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/list.spec.ts",
    "caseId": "SPEC-73",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Vyerna behåller sökningen och listan går att läsa med vald fönsterbredd. Testet provar 320, 768, 1440 och 1920 pixlars bredd."
  },
  "reference": "Öppna den seedade kravunderlagslistan. Välj en sökterm som ger minst ett känt kravunderlag. Prova ljust och mörkt tema vid cirka 320, 768, 1440 och 1920 pixlars bredd. Prova även expanderad navigation vid skrivbordsbredderna.",
  "outcomes": [
    "Söktermen och träffarna finns kvar när listans vy eller fönstrets bredd ändras. Namn, kod och status går att läsa i varje vy och kontrollerna förblir åtkomliga."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Sök på kravunderlagets namn och anteckna vilka träffar som visas.
1. Växla mellan Tabellvy, Tvåradersvy och Kortvy. Leta efter namnet, koden och
   statusen i varje vy.
1. Låt sökningen vara kvar. Ändra fönsterbredden från cirka 768 till
   1440 pixlar eller åt andra hållet. Kontrollera sökfältet och träffarna
   innan du byter vy igen. Återställ sedan tidigare vy, tema och bredd.

**Förväntat resultat:**

- Söktermen och träffarna finns kvar när du byter vy eller ändrar bredd.
  Namn, kod och status går att läsa i varje vy. Du kan fortfarande använda
  kontrollerna.

<a id="spec-77"></a>

### SPEC-77: Läs långa kravunderlagsnamn, koder och HSA-id

**Syfte:** Läs långa kravunderlagsnamn, koder och HSA-id.

**Användare:** `ada.admin`.

**Förutsättningar:** Skapa ett tillfälligt underlag med ett långt namn och en
lång kod och tilldela en testperson med ett långt HSA-id som ansvarig. Ha även
ett befintligt underlag med kort namn och kod att jämföra med.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. En lång identitet kan rullas med tangentbordet och
namn och koder går att läsa i varje vy.
[list.spec.ts](../../tests/integration/specifications/list.spec.ts)
”chromium > SPEC-77: long identities scroll with the keyboard and long names
and codes remain readable in each view”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/list.spec.ts",
    "caseId": "SPEC-77",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "En lång identitet kan rullas med tangentbordet och namn och koder går att läsa i varje vy."
  },
  "reference": "Skapa ett tillfälligt underlag med ett långt namn och en lång kod och tilldela en testperson med ett långt HSA-id som ansvarig. Ha även ett befintligt underlag med kort namn och kod att jämföra med.",
  "outcomes": [
    "Hela det långa namnet och hela koden går att läsa. Fokus når HSA-id, och högerpilen gör att hela värdet går att läsa. Korta namn och koder visas tillsammans på samma rad där de ryms."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravunderlagslistan i ett cirka 320 pixlar brett fönster. Sök efter
   testunderlagets namn. Välj Tabellvy och navigera med Tab från underlagets
   namn till den ansvariges HSA-id.
1. Använd högerpilen tills slutet av HSA-id syns. Kontrollera också
   underlagets namn och kod. Upprepa i Tvåradersvy och Kortvy.
1. Bredda fönstret och kontrollera hur korta namn och koder visas i respektive
   vy. Ta bort det tillfälliga underlaget när provet är klart.

**Förväntat resultat:**

- Hela det långa namnet och hela koden går att läsa. Fokus når HSA-id, och
  högerpilen gör att hela värdet går att läsa. Korta namn och koder visas
  tillsammans på samma rad där de ryms.

<a id="spec-78"></a>

### SPEC-78: Läs låst RFI-läge i en smal panel

**Syfte:** Läs låst RFI-läge i en smal panel.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett testunderlag med en låst RFI-frågelista där
tidpunkten för låsningen är känd. Öppna kravunderlag och kravbibliotek sida
vid sida i engelsk vy.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Texten om låst RFI-läge och åtgärderna ryms i smal
panel.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-78: reads the locked RFI mode without overlapping actions in
a narrow panel”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "caseId": "SPEC-78",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Texten om låst RFI-läge och åtgärderna ryms i smal panel."
  },
  "reference": "Använd ett testunderlag med en låst RFI-frågelista där tidpunkten för låsningen är känd. Öppna kravunderlag och kravbibliotek sida vid sida i engelsk vy.",
  "outcomes": [
    "Åtgärden och förklaringsknappen täcker inte varandra. Förklaringen visar att listan är låst för export och relevansbedömning samt när den låstes."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Använd Resize specification panels för att göra kravunderlagets panel
   smalare. Öppna RFI question list.
1. Kontrollera att Show only RFI questions included in RFI går att nå och
   ligger bredvid markeringen för låst läge.
1. Tryck Tab från fliken till förklaringsknappen och läs texten som visas.
   Återställ panelbredden.

**Förväntat resultat:**

- Åtgärden och förklaringsknappen täcker inte varandra. Förklaringen visar att
  listan är låst för export och relevansbedömning samt när den låstes.

<a id="spec-79"></a>

### SPEC-79: Läs hela förklaringen till RFI-läget med tangentbord

**Syfte:** Läs hela förklaringen till RFI-läget med tangentbord.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett testunderlag där RFI-frågelistan inte är låst.
Ställ vid behov in tillfälligt långsam anslutning så att laddningen går att
observera.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Förklaringen till RFI-läget går att läsa med
tangentbordet.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-79: reads the full RFI mode explanation with the keyboard”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "caseId": "SPEC-79",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Förklaringen till RFI-läget går att läsa med tangentbordet."
  },
  "reference": "Använd ett testunderlag där RFI-frågelistan inte är låst. Ställ vid behov in tillfälligt långsam anslutning så att laddningen går att observera.",
  "outcomes": [
    "Fokus ligger kvar på fliken under laddningen. Förklaringen visar att listan följer aktiva frågor tills den låses. Escape stänger förklaringen med fokus kvar på knappen. Nästa Tab går till Visa endast de som ingår i RFI."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna RFI-frågelista med tangentbordet och håll fokus på fliken tills
   listan har laddats.
1. Tryck Tab och läs förklaringen till Förbered. Stäng förklaringen med Escape
   och tryck Tab igen.
1. Flytta pekaren över förklaringsknappen och därefter över den förklaring som
   visas. Tryck Escape och återställ nätverket.

**Förväntat resultat:**

- Fokus ligger kvar på fliken under laddningen. Förklaringen visar att listan
  följer aktiva frågor tills den låses. Escape stänger förklaringen med fokus
  kvar på knappen. Nästa Tab går till Visa endast de som ingår i RFI.

<a id="spec-80"></a>

### SPEC-80: Använd flera kravpaketsfilter även i smal vy

**Syfte:** Använd flera kravpaketsfilter även i smal vy.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett underlag som visar tillgängliga krav från
minst tre kravpaket och har en åtkomlig RFI-frågelista.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Paketfiltret behåller flera val i smal vy.
Verktygsradens åtgärder är åtkomliga i smal panel.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-80: keeps multiple package selections and toolbar actions
usable at narrow widths”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "caseId": "SPEC-80",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Paketfiltret behåller flera val i smal vy. Verktygsradens åtgärder är åtkomliga i smal panel."
  },
  "reference": "Använd ett underlag som visar tillgängliga krav från minst tre kravpaket och har en åtkomlig RFI-frågelista.",
  "outcomes": [
    "Alla tre filter går att läsa och använda utan att täcka rubriken. Efter rensning visas Inget kravpaketsfilter aktivt. Båda exportlänkarna går att nå i den smala vyn."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna Kravbibliotek i kravunderlaget. Öppna Filtrera kravpaket, välj tre
   paket och stäng väljaren med Escape.
1. Kontrollera att filtren och tabellrubriken går att använda vid cirka 1440,
   375 och 320 pixlars bredd. Välj Rensa alla kravpaket.
1. Öppna RFI-frågelista i den smala vyn och hitta CSV och PDF.

**Förväntat resultat:**

- Alla tre filter går att läsa och använda utan att täcka rubriken. Efter
  rensning visas Inget kravpaketsfilter aktivt. Båda exportlänkarna går att nå
  i den smala vyn.

<a id="spec-81"></a>

### SPEC-81: Välj kravpaket i båda panelerna och i kravbiblioteket

**Syfte:** Välj kravpaket i båda panelerna och i kravbiblioteket.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett tillfälligt kravunderlag med bibliotekskrav
från mer än ett kravpaket. Prova i båda teman vid cirka 320, 1440 och 1920
pixlars bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Väljaren öppnas i båda panelerna och går att
stänga med Escape. Fokus återgår till filterknappen. Testet jämför också
väljarnas utseende och bredd. Väljarna provas vid 320, 1440 och 1920 pixlar, i
ljust och mörkt tema.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-81: uses consistent package choosers in both panels and the
library”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "caseId": "SPEC-81",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Väljaren öppnas i båda panelerna och går att stänga med Escape. Fokus återgår till filterknappen. Testet jämför också väljarnas utseende och bredd. Väljarna provas vid 320, 1440 och 1920 pixlar, i ljust och mörkt tema."
  },
  "reference": "Använd ett tillfälligt kravunderlag med bibliotekskrav från mer än ett kravpaket. Prova i båda teman vid cirka 320, 1440 och 1920 pixlars bredd.",
  "outcomes": [
    "Väljaren är läsbar och användbar i båda panelerna och på kravbibliotekets sida. Panelerna kan filtreras var för sig och alternativens namn och kontroller ryms i väljaren."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna Filtrera kravpaket i Krav i underlaget och välj ett paket.
   Kontrollera att resultatet hör till paketet.
1. Upprepa i Kravbibliotekets panel. Jämför hur alternativen visas och går att
   välja med motsvarande väljare på kravbibliotekets egen sida.
1. Stäng väljaren med Escape och öppna den igen. Kontrollera att den
   fortfarande går att använda i den smalaste vyn. Rensa de tillfälliga
   filtren.

**Förväntat resultat:**

- Väljaren är läsbar och användbar i båda panelerna och på kravbibliotekets
  sida. Panelerna kan filtreras var för sig och alternativens namn och
  kontroller ryms i väljaren.

<a id="spec-87"></a>

### SPEC-87: Ändra panelbredd med pekskärm och penna

**Syfte:** Ändra panelbredd med pekskärm och penna.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett testunderlag där båda panelerna är öppna och
en enhet som kan provas separat med pekskärm och penna.

**Kräver mänsklig observation:** Dra med en riktig pekskärm och en penna.
Avbryt vardera gesten och kontrollera vad som händer. Det automatiska
scenariot simulerar inmatningen.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "physical-input",
    "observation": "Dra med en riktig pekskärm och en penna. Avbryt vardera gesten och kontrollera vad som händer. Det automatiska scenariot simulerar inmatningen."
  },
  "reference": "Använd ett testunderlag där båda panelerna är öppna och en enhet som kan provas separat med pekskärm och penna.",
  "outcomes": [
    "Ett avslutat drag ändrar bredden. En avbruten gest återställer bredden från före draget. Kontrollerna går att använda efter båda typerna av drag."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "caseId": "SPEC-87",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dragning med pekskärm eller penna ändrar bredden. Avbruten pekhändelse återställer läget."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Dragning med pekskärm eller penna ändrar
  bredden. Avbruten pekhändelse återställer läget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-87: resizes panels with touch or pen and cancels lost
  gestures”.

**Steg:**

1. Dra handtaget mellan panelerna med ett finger och kontrollera att panelerna
   följer rörelsen. Avbryt pekgesten innan du släpper handtaget.
1. Dra handtaget igen och släpp det i det nya läget. Jämför bredden med den du
   såg före draget.
1. Upprepa med penna. Återställ sedan panelbredderna till tidigare värden.

**Förväntat resultat:**

- Ett avslutat drag ändrar bredden. En avbruten gest återställer bredden från
  före draget. Kontrollerna går att använda efter båda typerna av drag.

<a id="spec-91"></a>

### SPEC-91: Ändra paneler när webbläsarlagringen är otillgänglig

**Syfte:** Ändra paneler när webbläsarlagringen är otillgänglig.

**Användare:** `ada.admin`.

**Förutsättningar:** Logga in i en tillfällig webbläsarprofil. Blockera
webbplatsens lokala lagring med webbläsaren eller ett testverktyg utan att ta
bort inloggningscookien. Använd ett underlag där kravbiblioteket är hopfällt
från början.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Panelläget går att ändra när webbläsarlagringen är
otillgänglig.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-91: unavailable browser storage still permits panel
transitions”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "caseId": "SPEC-91",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Panelläget går att ändra när webbläsarlagringen är otillgänglig."
  },
  "reference": "Logga in i en tillfällig webbläsarprofil. Blockera webbplatsens lokala lagring med webbläsaren eller ett testverktyg utan att ta bort inloggningscookien. Använd ett underlag där kravbiblioteket är hopfällt från början.",
  "outcomes": [
    "Applikationen öppnar de båda panelerna trots att lokal lagring inte går att läsa. Bredden går att ändra med tangentbordet under besöket."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravunderlaget. Aktivera Öppna Kravbibliotek och kontrollera att båda
   panelerna går att fälla ihop.
1. Flytta fokus till Ändra panelbredder och tryck Skift+högerpil.
1. Slå på den lokala lagringen igen eller stäng den tillfälliga profilen.

**Förväntat resultat:**

- Applikationen öppnar de båda panelerna trots att lokal lagring inte går att
  läsa. Bredden går att ändra med tangentbordet under besöket.

<a id="spec-92"></a>

### SPEC-92: Öppna kravunderlag efter en skadad sparad layout

**Syfte:** Öppna kravunderlag efter en skadad sparad layout.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd en tillfällig profil. Spara först en ändrad
panellayout. Öppna sidans lokala lagring i webbläsarens utvecklarverktyg och
ändra värdet för nyckeln specification-panel-layout-v1 till den ofullständiga
texten {invalid. Stäng den tillfälliga profilen efter provet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. En ogiltig sparad inställning ger standardläget
för innehållet.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-92: invalid saved layout falls back to the content default”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "caseId": "SPEC-92",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "En ogiltig sparad inställning ger standardläget för innehållet."
  },
  "reference": "Använd en tillfällig profil. Spara först en ändrad panellayout. Öppna sidans lokala lagring i webbläsarens utvecklarverktyg och ändra värdet för nyckeln specification-panel-layout-v1 till den ofullständiga texten {invalid. Stäng den tillfälliga profilen efter provet.",
  "outcomes": [
    "Kravunderlaget öppnas med standardlayouten trots den felaktiga sparningen. Det går fortfarande att öppna och fälla ihop panelerna."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Ladda om kravunderlaget och kontrollera vilka paneler som visas från
   början.
1. Välj Öppna Kravbibliotek. Fäll ihop och öppna en panel igen.

**Förväntat resultat:**

- Kravunderlaget öppnas med standardlayouten trots den felaktiga sparningen.
  Det går fortfarande att öppna och fälla ihop panelerna.

<a id="spec-93"></a>

### SPEC-93: Behåll en öppen kravrad och osparad frågesökning

**Syfte:** Behåll en öppen kravrad och osparad frågesökning.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett kravunderlag med ett tillämpat krav och minst
en kravurvalsfråga som går att hitta med en sökterm.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Utfällt krav och inmatad frågetext finns kvar i
arbetsytan.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-93: keeps an expanded requirement and component-owned
question input”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "caseId": "SPEC-93",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Utfällt krav och inmatad frågetext finns kvar i arbetsytan."
  },
  "reference": "Använd ett kravunderlag med ett tillämpat krav och minst en kravurvalsfråga som går att hitta med en sökterm.",
  "outcomes": [
    "Kravraden är fortfarande öppen när vänster panel åter visas. Den osparade söktermen finns kvar när frågepanelen öppnas igen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Fäll ut en kravrad i Krav i underlaget och läs rubriken Kravtext. Fäll ihop
   panelen och öppna den igen.
1. Öppna Kravurvalsfrågor i panelen Kravbibliotek. Skriv en sökterm i Sök
   fråga eller svar utan att lämna fliken.
1. Fäll ihop panelen Kravbibliotek – Kravurvalsfrågor och öppna den igen.
   Kontrollera sökfältet och rensa det efter provet.

**Förväntat resultat:**

- Kravraden är fortfarande öppen när vänster panel åter visas. Den osparade
  söktermen finns kvar när frågepanelen öppnas igen.

<a id="spec-94"></a>

### SPEC-94: Läs och rulla kraven i två öppna paneler

**Syfte:** Läs och rulla kraven i två öppna paneler.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett kravunderlag med tillräckligt många rader för
att båda panelerna ska gå att rulla. Prova ljust och mörkt tema, hopfälld och
expanderad navigation samt cirka 1440 och 1920 pixlars bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Listorna går att rulla oberoende med titelraderna
kvar. Panelernas kontroller ryms i det valda navigationsläget. Båda
navigationslägena och båda temana provas vid 1440 och 1920 pixlars bredd.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-94: keeps compact headers and independent lists readable”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "caseId": "SPEC-94",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Listorna går att rulla oberoende med titelraderna kvar. Panelernas kontroller ryms i det valda navigationsläget. Båda navigationslägena och båda temana provas vid 1440 och 1920 pixlars bredd."
  },
  "reference": "Använd ett kravunderlag med tillräckligt många rader för att båda panelerna ska gå att rulla. Prova ljust och mörkt tema, hopfälld och expanderad navigation samt cirka 1440 och 1920 pixlars bredd.",
  "outcomes": [
    "Båda listorna är läsbara utan att sidans innehåll spiller ut i sidled. Vybyte och rullning i en panel flyttar inte den andra. Flikar, filter och tabellhuvud ligger kvar nära listan."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna båda panelerna. Läs rubriker, flikar och de första raderna i vardera
   panelen.
1. Byt listvy i ena panelen och kontrollera att den andra panelens flikar
   ligger kvar.
1. Rulla vardera listan separat och kontrollera att dess flikar, filter och
   tabellrubrik fortfarande går att nå. Återställ vy och navigation.

**Förväntat resultat:**

- Båda listorna är läsbara utan att sidans innehåll spiller ut i sidled.
  Vybyte och rullning i en panel flyttar inte den andra. Flikar, filter och
  tabellhuvud ligger kvar nära listan.

<a id="spec-102"></a>

### SPEC-102: Behåll felreferensen vid ett osäkert sparresultat på kravraden

**Syfte:** Behåll felreferensen vid ett osäkert sparresultat på kravraden.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett tillfälligt underlag med ett bibliotekskrav
och valbara användningsstatusar och behovsreferenser. Förbered ett testverktyg
som svarar med ett SQL-fel, en känd felreferens och en tidpunkt vid skrivning
av kravet. Låt läsanrop gå fram.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Fältändringar med osäkert utfall kräver kontroll
av sparat tillstånd före ett nytt försök. Vid fel visar raden referensen så
att användaren kan läsa in sparade uppgifter. Testet provar både
användningsstatus och behovsreferens.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > SPEC-102: preserves inline SQL error references until saved-state
inspection”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "caseId": "SPEC-102",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Fältändringar med osäkert utfall kräver kontroll av sparat tillstånd före ett nytt försök. Vid fel visar raden referensen så att användaren kan läsa in sparade uppgifter. Testet provar både användningsstatus och behovsreferens."
  },
  "reference": "Använd ett tillfälligt underlag med ett bibliotekskrav och valbara användningsstatusar och behovsreferenser. Förbered ett testverktyg som svarar med ett SQL-fel, en känd felreferens och en tidpunkt vid skrivning av kravet. Låt läsanrop gå fram.",
  "outcomes": [
    "Båda fälten visar ett okänt sparresultat med felkod, referens och tidpunkt. Samma val gör inget nytt skrivförsök innan testaren har fått möjlighet att läsa in sparat tillstånd."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Visa kolumnen Användningsstatus. Välj en annan status på kravraden och läs
   Resultat av sparandet.
1. Välj samma status igen innan du läser in sparat tillstånd. Kontrollera
   antalet skrivförsök i nätverkspanelen och att Läs in sparat tillstånd går
   att välja.
1. Upprepa i kolumnen Behovsreferens. Ta bort felregeln och återställ
   testkravet.

**Förväntat resultat:**

- Båda fälten visar ett okänt sparresultat med felkod, referens och tidpunkt.
  Samma val gör inget nytt skrivförsök innan testaren har fått möjlighet att
  läsa in sparat tillstånd.

<a id="spec-104"></a>

### SPEC-104: Läs kravtext och information om kravområdet i vyn med två paneler

**Syfte:** Läs kravtext och information om kravområdet i vyn med två paneler.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett kravunderlag där bibliotekskravet ANV0002 är
tillgängligt, eller välj ett annat krav med text, acceptanskriterium,
verifieringsmetod och kravområdesansvarig. Prova vid cirka 1440 och 1920 pixlars
bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Primärtext och områdesinformation ryms i den
delade arbetsytan. Testet provar 1440 och 1920 pixlars bredd.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > SPEC-104: reads requirement text and area information in the split
workspace”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "caseId": "SPEC-104",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Primärtext och områdesinformation ryms i den delade arbetsytan. Testet provar 1440 och 1920 pixlars bredd."
  },
  "reference": "Använd ett kravunderlag där bibliotekskravet ANV0002 är tillgängligt, eller välj ett annat krav med text, acceptanskriterium, verifieringsmetod och kravområdesansvarig. Prova vid cirka 1440 och 1920 pixlars bredd.",
  "outcomes": [
    "Kravtext, Acceptanskriterium och Verifieringsmetod står i den ordningen och går att läsa i panelen. Informationen visar den kravområdesansvariga. Escape lägger tillbaka fokus på informationsknappen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravunderlaget och fäll ut kravet från Kravbibliotekets panel. Läs de
   första rubrikerna och kontrollera att all text går att läsa.
1. Gå till Information om kravområdet med tangentbordet och tryck mellanslag.
1. Läs uppgifterna i området som öppnas. Tryck Escape och kontrollera var
   fokus hamnar.

**Förväntat resultat:**

- Kravtext, Acceptanskriterium och Verifieringsmetod står i den ordningen och
  går att läsa i panelen. Informationen visar den kravområdesansvariga. Escape
  lägger tillbaka fokus på informationsknappen.

<a id="spec-106"></a>

### SPEC-106: Hämta AI-anropsmall och referensdata för unika krav

**Syfte:** Hämta rätt mall och aktuella referensdata för det öppna
kravunderlaget.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett kravunderlag där det går att importera unika
krav. Anteckna underlagets namn och ID.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. AI-anropsmallen och referensdatafilen går att
hämta för underlaget.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases > SPEC-106:
downloads the AI request template and reference data file for the
kravunderlag”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "caseId": "SPEC-106",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "AI-anropsmallen och referensdatafilen går att hämta för underlaget."
  },
  "reference": "Använd ett kravunderlag där det går att importera unika krav. Anteckna underlagets namn och ID.",
  "outcomes": [
    "Filnamnen under knapparna motsvarar de hämtade filerna. Mallen har markörraderna, schema och importinstruktioner för behovsreferenser. Referensdatafilen anger kravunderlagets namn och ID samt dess behovsreferenser."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Fler åtgärder** och välj **Importera unika krav**. Fäll ut
   **Låt en extern AI ta fram krav**.
2. Hämta **AI-anropsmall** och **Referensdatafil**. Jämför filnamnen med dem
   som visas under knapparna. Öppna båda filerna i en textredigerare.
3. Läs mallens första och sista rad samt avsnittet om behovsreferenser.
   Jämför referensdatafilens `destination` med uppgifterna från
   kravunderlaget. Sök efter underlagets behovsreferenser i `referenceData`.
4. Läs förklaringen om när du behöver hämta en ny referensdatafil. Ta bort
   de hämtade testfilerna efter provet.

**Förväntat resultat:**

- Filnamnen under knapparna och i hämtningarna är
  `kravimport-ai-anropsmall-kravunderlag.md` och
  `kravimport-referensdata-kravunderlag-{id}.json`. Filnamnet för
  referensdata innehåller det aktuella kravunderlagets ID.
- Mallen börjar och slutar med markörraderna. Den anger
  `requirements_specification` som destinationstyp och beskriver hur
  behovsreferenser används. Referensdata finns i den separata filen.
- Referensdatafilen består av minifierad JSON. Den innehåller
  `destination.kind` med värdet `requirements_specification`,
  kravunderlagets namn och ID samt `referenceData.needsReferences`.
  Playwright kontrollerar även att filen saknar BOM.
- Instruktionen säger att filen speglar kravunderlaget just nu och att en ny
  fil behövs när normreferenser, kravpaket eller behovsreferenser har ändrats.

<a id="spec-114"></a>

### SPEC-114: Läs en lång RFI-fråga i smala fönster

**Syfte:** Läs en lång RFI-fråga i smala fönster.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd RFI-förvaltningen med en fråga vars text är
tillräckligt lång för att radbrytas i ett smalt fönster. Anteckna dess
frågekod och status.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Lång RFI-text radbryts och metadata visas under
varandra i smal vy.
[rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
”chromium > SPEC-114: long RFI text wraps and metadata stacks on narrow
screens”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
    "caseId": "SPEC-114",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Lång RFI-text radbryts och metadata visas under varandra i smal vy."
  },
  "reference": "Använd RFI-förvaltningen med en fråga vars text är tillräckligt lång för att radbrytas i ett smalt fönster.",
  "outcomes": [
    "Hela frågetexten radbryts utan att klippas. Koden och statusen går att läsa och placeras under frågan när utrymmet kräver det. Frågan går att fälla ut och ihop i alla bredder. I smal vy ger sökning och statusfilter rätt resultat."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna frågans lista i Kravbiblioteksförvaltning. Leta upp den långa frågan
   och läs text, frågekod och status.
2. Ändra fönsterbredden till cirka 768 och sedan 320 pixlar. Fäll ut frågan i
   varje vy och läs allt innehåll.
3. Sök på frågekoden. Kontrollera att frågan visas när statusfiltret matchar
   dess status. Kontrollera att du kommer åt de övriga filtren.
4. Återställ fönsterbredden och fäll ihop frågan.

**Förväntat resultat:**

- Hela frågetexten radbryts utan att klippas. Koden och statusen går att läsa
  och placeras under frågan när utrymmet kräver det. Frågan går att fälla ut
  och ihop i alla bredder.
- Sökfältet och filtren är tillgängliga även i smal vy. Frågan visas när
  sökningen och statusfiltret matchar.

<a id="spec-115"></a>

### SPEC-115: Följ status när en RFI-fråga arkiveras och återaktiveras

**Syfte:** Följ status när en RFI-fråga arkiveras och återaktiveras.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd en tillfällig aktiv RFI-fråga i
Kravbiblioteksförvaltning. Låt listan visa både aktiva och arkiverade frågor.
Slå på en skärmläsare.

**Kräver mänsklig observation:** Använd en skärmläsare och lyssna när den
hopfällda frågan arkiveras och återaktiveras. Anteckna om Arkiverad respektive
Aktiv läses upp utan att du flyttar fokus.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "screen-reader",
    "observation": "Använd en skärmläsare och lyssna när den hopfällda frågan arkiveras och återaktiveras. Anteckna om Arkiverad respektive Aktiv läses upp utan att du flyttar fokus."
  },
  "reference": "Använd en tillfällig aktiv RFI-fråga i Kravbiblioteksförvaltning. Låt listan visa både aktiva och arkiverade frågor. Slå på en skärmläsare.",
  "outcomes": [
    "Samma rad ändrar status från Aktiv till Arkiverad och sedan tillbaka till Aktiv. Raden förblir hopfälld och samma statusyta uppdateras efter varje åtgärd."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "caseId": "SPEC-115",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Arkivering och återaktivering uppdaterar den tillgängliga statustexten utan att frågeraden fälls ut."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Arkivering och återaktivering uppdaterar den
  tillgängliga statustexten utan att frågeraden fälls ut.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-115: keeps the RFI status live region mounted through
  archive and reactivation”.

**Steg:**

1. Läs frågans status i den hopfällda raden. Välj Arkivera på raden och
   bekräfta.
1. Kontrollera statusen i samma rad utan att öppna den. Välj Återaktivera och
   kontrollera statusen igen.
1. Anteckna vilken status skärmläsaren läste upp. Återställ eller ta bort den
   tillfälliga frågan.

**Förväntat resultat:**

- Samma rad ändrar status från Aktiv till Arkiverad och sedan tillbaka till
  Aktiv. Raden förblir hopfälld och samma statusyta uppdateras efter varje
  åtgärd.

<a id="spec-43"></a>

### SPEC-43: Förhandsgranska AI-kandidater som lokala krav

**Syfte:** Förhandsgranska AI-kandidater som lokala krav.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett lokalt testunderlag och en tillgänglig
AI-testprofil med ett kontrollerat kandidatsvar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Förslagen förs över till granskning för import av
lokala krav.
[ai-assisted-authoring-import-review.spec.ts](../../tests/integration/requirements/ai-assisted-authoring-import-review.spec.ts)
”chromium > SPEC-43: AI-assisted authoring hands kravunderlag candidates to
local import review”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/requirements/ai-assisted-authoring-import-review.spec.ts",
    "caseId": "SPEC-43",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Förslagen förs över till granskning för import av lokala krav."
  },
  "reference": "Använd ett lokalt testunderlag och en tillgänglig AI-testprofil med ett kontrollerat kandidatsvar.",
  "outcomes": [
    "Importdialogen för samma underlag öppnas och får fokus. Kandidatens text är redan inläst och behöver inte klistras in som JSON."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna ett redigerbart kravunderlag och välj **Fler åtgärder**, sedan
   **AI-assisterat författande**.
1. Beskriv ett testbehov och välj **Skapa kravkandidater**. Vänta tills en
   kandidat visas.
1. Välj **Förhandsgranska krav i import** och läs kandidaten i dialogen för
   lokala krav.

**Förväntat resultat:**

- Importdialogen för samma underlag öppnas och får fokus. Kandidatens text är
  redan inläst och behöver inte klistras in som JSON.

<a id="spec-116"></a>

### SPEC-116: Läs felreferensen och kontrollera vad som sparades

**Syfte:** Kontrollera det sparade namnet när redigeringen visar ett fel.

**Användare:** `ada.admin` med ett tillfälligt kravunderlag.

**Förutsättningar:** Använd en utvecklingsmiljö. Förbered en regel i
testverktyget som först låter ändringen sparas och sedan ersätter svaret till
webbläsaren med HTTP 500 och följande JSON. Låt läsanrop gå fram.

```json
{
  "code": "write_failure",
  "correlationId": "save-manual-reference",
  "timestamp": "2026-12-10T12:00:00.000Z"
}
```

**Automatiskt motsvarande test (integration eller webbläsare):**
[list.spec.ts](../../tests/integration/specifications/list.spec.ts), SPEC-116.
Appen sparar ändringen, varefter webbläsartestet ersätter svaret med ett
kontrollerat fel. Det skyddade diagnostikflödet provas separat mot SQL Server.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/list.spec.ts",
    "caseId": "SPEC-116"
  },
  "reference": "Tillfälligt kravunderlag. Servern sparar ändringen. Testverktyget ersätter det lyckade svaret med ett fel med känd referens och UTC-tid.",
  "outcomes": [
    "Redigeringen visar råd, referens och UTC-tid. Efter att redigeringen stängts och sidan laddats om visar listan det sparade namnet."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Hitta det tillfälliga kravunderlaget i listan och välj **Redigera**.
2. Ändra namnet och välj **Spara**.
3. Läs felmeddelandet och anteckna referensen och tidpunkten.
4. Stäng dialogen, bekräfta att det öppna formuläret kan stängas och ladda om
   listan. Sök efter det ändrade namnet.
5. Ta bort felregeln och det tillfälliga kravunderlaget.

**Förväntat resultat:**

- Formuläret visar felreferensen, UTC-tiden och råd om att kontrollera sparat
  tillstånd före ett nytt försök.
- Listan visar det nya namnet efter omladdningen.

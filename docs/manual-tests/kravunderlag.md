<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för kravunderlag

Hantera krav, urval, avtal, RFI, rapporter och arbetsytans paneler.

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

Utveckling · del av användarflödet. Vyerna behåller sökningen och listan går
att läsa med vald fönsterbredd.
[list.spec.ts](../../tests/integration/specifications/list.spec.ts)
”chromium > SPEC-01: list views preserve search and readable geometry at
320px”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/list.spec.ts",
    "title": "chromium > SPEC-01: list views preserve search and readable geometry at 320px",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Vyerna behåller sökningen och listan går att läsa med vald fönsterbredd."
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
      "title": "chromium > SPEC-01: list views preserve search and readable geometry at 768px",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Vyerna behåller sökningen och listan går att läsa med vald fönsterbredd."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/list.spec.ts",
      "title": "chromium > SPEC-01: list views preserve search and readable geometry at 1440px",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Vyerna behåller sökningen och listan går att läsa med vald fönsterbredd."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/list.spec.ts",
      "title": "chromium > SPEC-01: list views preserve search and readable geometry at 1920px",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Vyerna behåller sökningen och listan går att läsa med vald fönsterbredd."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/list.spec.ts",
      "title": "chromium > SPEC-01: long identities scroll with the keyboard and long names and codes remain readable in each view",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En lång identitet kan rullas med tangentbordet och namn och koder går att läsa i varje vy."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/list.spec.ts",
      "title": "chromium > Requirements specifications list filter — desktop (1440×1200) > SPEC-01/SPEC-02: filters the table by specification name, clears the search, and opens create/edit forms",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravunderlag kan hittas med namnfiltret och listan återställs vid rensning."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Vyerna behåller sökningen och listan går att läsa
  med vald fönsterbredd.
  [list.spec.ts](../../tests/integration/specifications/list.spec.ts)
  ”chromium > SPEC-01: list views preserve search and readable geometry at
  768px”.
- Utveckling · användarflöde. Vyerna behåller sökningen och listan går att läsa
  med vald fönsterbredd.
  [list.spec.ts](../../tests/integration/specifications/list.spec.ts)
  ”chromium > SPEC-01: list views preserve search and readable geometry at
  1440px”.
- Utveckling · användarflöde. Vyerna behåller sökningen och listan går att läsa
  med vald fönsterbredd.
  [list.spec.ts](../../tests/integration/specifications/list.spec.ts)
  ”chromium > SPEC-01: list views preserve search and readable geometry at
  1920px”.
- Utveckling · användarflöde. En lång identitet kan rullas med tangentbordet och
  namn och koder går att läsa i varje vy.
  [list.spec.ts](../../tests/integration/specifications/list.spec.ts)
  ”chromium > SPEC-01: long identities scroll with the keyboard and long names
  and codes remain readable in each view”.
- Utveckling · användarflöde. Kravunderlag kan hittas med namnfiltret och listan
  återställs vid rensning.
  [list.spec.ts](../../tests/integration/specifications/list.spec.ts)
  ”chromium > Requirements specifications list filter — desktop (1440×1200) >
  SPEC-01/SPEC-02: filters the table by specification name, clears the search,
  and opens create/edit forms”.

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

Utveckling · del av användarflödet. Skapa-formuläret visar fel vid ogiltig
titel eller beskrivning.
[header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
”chromium > SPEC-02/SPEC-03: validates title and description when creating and
editing in sv”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/header-layout.spec.ts",
    "title": "chromium > SPEC-02/SPEC-03: validates title and description when creating and editing in sv",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Skapa-formuläret visar fel vid ogiltig titel eller beskrivning."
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
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-02/SPEC-03: validates title and description when creating and editing in en",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Skapa-formuläret visar fel vid ogiltig titel eller beskrivning."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/list.spec.ts",
      "title": "chromium > Requirements specifications list filter — desktop (1440×1200) > SPEC-01/SPEC-02: filters the table by specification name, clears the search, and opens create/edit forms",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Listans åtgärd öppnar formuläret för ett nytt kravunderlag."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Skapa-formuläret visar fel vid ogiltig titel eller
  beskrivning.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-02/SPEC-03: validates title and description when creating and
  editing in en”.
- Utveckling · användarflöde. Listans åtgärd öppnar formuläret för ett nytt
  kravunderlag.
  [list.spec.ts](../../tests/integration/specifications/list.spec.ts)
  ”chromium > Requirements specifications list filter — desktop (1440×1200) >
  SPEC-01/SPEC-02: filters the table by specification name, clears the search,
  and opens create/edit forms”.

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

Utveckling · del av användarflödet. Titelns åtgärd öppnar dialogen för att
ändra kravunderlaget.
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
      "title": "chromium > SPEC-02/SPEC-03: validates title and description when creating and editing in sv",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Redigeringen avvisar ogiltig titel eller beskrivning."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 320, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 320, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation true, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation true, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation true, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation true, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-02/SPEC-03: validates title and description when creating and editing in en",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Redigeringen avvisar ogiltig titel eller beskrivning."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 320, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 320, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation true, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation true, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation true, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation true, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Sparad lång titel och beskrivning ryms i detaljens sidhuvud."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Redigeringen avvisar ogiltig titel eller
  beskrivning.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-02/SPEC-03: validates title and description when creating and
  editing in sv”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 320, navigation false,
  light”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 320, navigation false,
  dark”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation false,
  light”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation false,
  dark”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation true,
  light”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation true,
  dark”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation false,
  light”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation false,
  dark”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation true,
  light”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation true,
  dark”.
- Utveckling · användarflöde. Redigeringen avvisar ogiltig titel eller
  beskrivning.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-02/SPEC-03: validates title and description when creating and
  editing in en”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 320, navigation false,
  light”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 320, navigation false,
  dark”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation false,
  light”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation false,
  dark”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation true,
  light”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation true,
  dark”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation false,
  light”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation false,
  dark”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation true,
  light”.
- Utveckling · teknisk kontroll. Sparad lång titel och beskrivning ryms i
  detaljens sidhuvud.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation true,
  dark”.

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

Utveckling · del av användarflödet. Avbryt behåller underlaget och bekräftad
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

Utveckling · del av användarflödet. Listorna rullar oberoende och titelraderna
ligger kvar.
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
    "Panelerna påverkar inte varandras scrollposition. Flikar, filter och tabellhuvuden är fortsatt tillgängliga när listorna rullas. Sidfotens upphovsrättstext går att läsa. Kravets tre texter går att läsa i ordningen kravtext, acceptanskriterium och verifieringsmetod, före metadata. Områdesinformationen visar beskrivning och ägare; Escape återför fokus till infoikonen."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 320, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 320, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation true, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation true, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation true, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation true, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 320, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 320, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation true, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation true, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation false, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation false, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation true, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/header-layout.spec.ts",
      "title": "chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation true, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De båda panelerna har plats även under ett sidhuvud med maximala texter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440, navigation collapsed, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Listorna går att rulla oberoende med titelraderna kvar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440, navigation collapsed, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Listorna går att rulla oberoende med titelraderna kvar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440, navigation expanded, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Listorna går att rulla oberoende med titelraderna kvar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440, navigation expanded, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Listorna går att rulla oberoende med titelraderna kvar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920, navigation collapsed, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Listorna går att rulla oberoende med titelraderna kvar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920, navigation collapsed, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Listorna går att rulla oberoende med titelraderna kvar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920, navigation expanded, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Listorna går att rulla oberoende med titelraderna kvar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920, navigation expanded, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Listorna går att rulla oberoende med titelraderna kvar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "title": "chromium > SPEC-05: reads primary text and area information inside the real split workspace at 1440px",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Primärtext och områdesinformation ryms i den delade arbetsytan."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "title": "chromium > SPEC-05: reads primary text and area information inside the real split workspace at 1920px",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Primärtext och områdesinformation ryms i den delade arbetsytan."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 320, navigation false,
  light”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 320, navigation false,
  dark”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation false,
  light”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation false,
  dark”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation true,
  light”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1440, navigation true,
  dark”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation false,
  light”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation false,
  dark”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation true,
  light”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text sv, 1920, navigation true,
  dark”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 320, navigation false,
  light”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 320, navigation false,
  dark”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation false,
  light”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation false,
  dark”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation true,
  light”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1440, navigation true,
  dark”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation false,
  light”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation false,
  dark”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation true,
  light”.
- Utveckling · teknisk kontroll. De båda panelerna har plats även under ett
  sidhuvud med maximala texter.
  [header-layout.spec.ts](../../tests/integration/specifications/header-layout.spec.ts)
  ”chromium > SPEC-03/SPEC-05: maximum header text en, 1920, navigation true,
  dark”.
- Utveckling · teknisk kontroll. Listorna går att rulla oberoende med
  titelraderna kvar.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440,
  navigation collapsed, light”.
- Utveckling · teknisk kontroll. Listorna går att rulla oberoende med
  titelraderna kvar.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440,
  navigation collapsed, dark”.
- Utveckling · teknisk kontroll. Listorna går att rulla oberoende med
  titelraderna kvar.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440,
  navigation expanded, light”.
- Utveckling · teknisk kontroll. Listorna går att rulla oberoende med
  titelraderna kvar.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440,
  navigation expanded, dark”.
- Utveckling · teknisk kontroll. Listorna går att rulla oberoende med
  titelraderna kvar.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920,
  navigation collapsed, light”.
- Utveckling · teknisk kontroll. Listorna går att rulla oberoende med
  titelraderna kvar.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920,
  navigation collapsed, dark”.
- Utveckling · teknisk kontroll. Listorna går att rulla oberoende med
  titelraderna kvar.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920,
  navigation expanded, light”.
- Utveckling · teknisk kontroll. Listorna går att rulla oberoende med
  titelraderna kvar.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920,
  navigation expanded, dark”.
- Utveckling · användarflöde. Primärtext och områdesinformation ryms i den
  delade arbetsytan.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > SPEC-05: reads primary text and area information inside the real
  split workspace at 1440px”.
- Utveckling · användarflöde. Primärtext och områdesinformation ryms i den
  delade arbetsytan.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > SPEC-05: reads primary text and area information inside the real
  split workspace at 1920px”.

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
  ägare; Escape återför fokus till infoikonen.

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

Utveckling · del av användarflödet. Ett krav går att lägga till, välja och ta
bort i kravunderlaget.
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
      "title": "chromium > SPEC-06 SPEC-30: keeps multiple package selections and toolbar actions usable at narrow widths",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Paketfiltret behåller flera val i smal vy."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-06: package choosers match the library and span each panel at 320, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Paketväljarnas bredd jämförs med panelerna och motsvarande väljare i kravbiblioteket."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-06: package choosers match the library and span each panel at 1440, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Paketväljarnas bredd jämförs med panelerna och motsvarande väljare i kravbiblioteket."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-06: package choosers match the library and span each panel at 1920, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Paketväljarnas bredd jämförs med panelerna och motsvarande väljare i kravbiblioteket."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-06: package choosers match the library and span each panel at 320, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Paketväljarnas bredd jämförs med panelerna och motsvarande väljare i kravbiblioteket."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-06: package choosers match the library and span each panel at 1440, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Paketväljarnas bredd jämförs med panelerna och motsvarande väljare i kravbiblioteket."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-06: package choosers match the library and span each panel at 1920, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Paketväljarnas bredd jämförs med panelerna och motsvarande väljare i kravbiblioteket."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Paketfiltret behåller flera val i smal vy.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-06 SPEC-30: keeps multiple package selections and toolbar
  actions usable at narrow widths”.
- Utveckling · teknisk kontroll. Paketväljarnas bredd jämförs med panelerna och
  motsvarande väljare i kravbiblioteket.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-06: package choosers match the library and span each panel at
  320, light”.
- Utveckling · teknisk kontroll. Paketväljarnas bredd jämförs med panelerna och
  motsvarande väljare i kravbiblioteket.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-06: package choosers match the library and span each panel at
  1440, light”.
- Utveckling · teknisk kontroll. Paketväljarnas bredd jämförs med panelerna och
  motsvarande väljare i kravbiblioteket.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-06: package choosers match the library and span each panel at
  1920, light”.
- Utveckling · teknisk kontroll. Paketväljarnas bredd jämförs med panelerna och
  motsvarande väljare i kravbiblioteket.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-06: package choosers match the library and span each panel at
  320, dark”.
- Utveckling · teknisk kontroll. Paketväljarnas bredd jämförs med panelerna och
  motsvarande väljare i kravbiblioteket.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-06: package choosers match the library and span each panel at
  1440, dark”.
- Utveckling · teknisk kontroll. Paketväljarnas bredd jämförs med panelerna och
  motsvarande väljare i kravbiblioteket.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-06: package choosers match the library and span each panel at
  1920, dark”.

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
   och engelska texter, tillgänglighetsattribut och Developer Mode-markörer.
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

Utveckling · del av användarflödet. Ett unikt krav ger en ny kopia i utkast i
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

### SPEC-07A: referensdata återhämtas för unikt krav

**Syfte:** Fortsätt redigera när referenser tar tid att läsa in och slutför
sparandet.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett redigerbart underlag med både ett
bibliotekskrav och ett lokalt krav.

**Kräver mänsklig observation:** Prova återhämtningen från inläsningsfel till
nytt försök i dialogen för ett unikt krav. Använd
[LIFE-01A](./livscykel.md#life-01a) för att prova en utgången session.

**Känd lucka:** Det sammanhängande provet saknar ett eget automatiskt scenario.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Prova återhämtningen från inläsningsfel till nytt försök i dialogen för ett unikt krav. Använd [LIFE-01A](./livscykel.md#life-01a) för att prova en utgången session."
  },
  "gap": "Prova återhämtningen från inläsningsfel till nytt försök i dialogen för ett unikt krav. Använd [LIFE-01A](./livscykel.md#life-01a) för att prova en utgången session.",
  "reference": "Öppna ett redigerbart underlag med både ett bibliotekskrav och ett lokalt krav.",
  "outcomes": [
    "Dialogen, redigering och `Avbryt` är tillgängliga under inläsningen. `Spara` och programmatisk sändning blockeras utan att kravtext, verifierbarhet eller val försvinner. Endast misslyckade kataloger försöks igen, fokus återgår efter ett nytt fel och kravet kan sparas när alla obligatoriska kataloger är tillförlitliga. Inga anrop görs till kravområden eller kravpaket för det unika kravformuläret. En misslyckad omläsning behåller den senast tillförlitliga behovsreferenslistan, visar uppdateringsvarningen och blockerar inte `Spara`. Det krävs inte att testaren hinner se en kort laddningsindikator."
  ],
  "evidence": [
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/specification-local-requirement-form.test.tsx",
      "title": "SpecificationLocalRequirementForm > keeps independent fields editable but blocks save while needs references load",
      "purpose": "Oberoende fält kan ändras medan behovsreferenser läses in. Sparandet är spärrat."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Enhetstest · teknisk kontroll. Oberoende fält kan ändras medan
  behovsreferenser läses in. Sparandet är spärrat.
  [specification-local-requirement-form.test.tsx](../../tests/unit/specification-local-requirement-form.test.tsx)
  ”SpecificationLocalRequirementForm > keeps independent fields editable but
  blocks save while needs references load”.

**Steg:**

1. Blockera behovsreferenser i webbläsarens utvecklarverktyg.
1. Öppna `Nytt unikt krav` och kontrollera att dialogen visas direkt.
1. Skriv kravtext, ändra verifierbarhet och gör tillgängliga val medan
   referensdata läses in.
1. Låt förfrågningen misslyckas och kontrollera status, varning, inaktiverade
   beroende val och förklaringen vid `Spara`.
1. Ta bort blockeringen och välj `Försök igen`. Upprepa först med ett nytt fel
   för att kontrollera fokus och låt sedan försöket lyckas.
1. Spara kravet och upprepa återhämtningen vid redigering av det unika kravet.
1. Ladda om kravunderlagssidan utan blockering och vänta tills
   behovsreferenser har lästs in. Blockera därefter
   `/api/requirements-specifications/{specificationId}/needs-references`.
1. Öppna `Lägg till markerade krav` för att utlösa åtgärdens ordinarie
   omläsning av behovsreferenser och låt omläsningen misslyckas. Öppna sedan
   `Nytt unikt krav`.
1. Kontrollera att tidigare tillförlitliga val finns kvar, att varningen om
   misslyckad uppdatering visas och att `Spara` kan användas efter en ändring.
   Välj `Försök igen` medan blockeringen finns kvar och kontrollera att
   redigeringarna finns kvar. Ta bort blockeringen och låt nästa försök lyckas.
1. Utför kontrollen av utgången session enligt `LIFE-01A`; upprepa inte
   flödet separat här.

**Förväntat resultat:**

- Dialogen, redigering och `Avbryt` är tillgängliga under
  inläsningen. `Spara` och programmatisk sändning blockeras utan att kravtext,
  verifierbarhet eller val försvinner. Endast misslyckade kataloger försöks igen,
  fokus återgår efter ett nytt fel och kravet kan sparas när alla obligatoriska
  kataloger är tillförlitliga. Inga anrop görs till kravområden eller kravpaket
  för det unika kravformuläret. En misslyckad omläsning behåller den senast
  tillförlitliga behovsreferenslistan, visar uppdateringsvarningen och blockerar
  inte `Spara`. Det krävs inte att testaren hinner se en kort laddningsindikator.

<a id="spec-08"></a>

### SPEC-08: uppdatera användningsstatus

**Syfte:** Ändra användningsstatus och kontrollera vilket värde som har
sparats.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett redigerbart underlag med både ett
bibliotekskrav och ett lokalt krav.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Fältändringar med osäkert utfall kräver
kontroll av sparat tillstånd före ett nytt försök.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > SPEC-08/SPEC-09: inline needs-reference SQL failures preserve
references until saved-state inspection”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > SPEC-08/SPEC-09: inline needs-reference SQL failures preserve references until saved-state inspection",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Fältändringar med osäkert utfall kräver kontroll av sparat tillstånd före ett nytt försök."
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
      "title": "chromium > SPEC-08/SPEC-09: inline status SQL failures preserve references until saved-state inspection",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Fältändringar med osäkert utfall kräver kontroll av sparat tillstånd före ett nytt försök."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "title": "chromium > Requirements specification detail edit action — desktop (1440×1200) > SPEC-08: shows configured usage statuses in the editable status column",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Statuskolumnen visar de konfigurerade användningsstatusarna."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Fältändringar med osäkert utfall kräver kontroll
  av sparat tillstånd före ett nytt försök.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > SPEC-08/SPEC-09: inline status SQL failures preserve references
  until saved-state inspection”.
- Utveckling · användarflöde. Statuskolumnen visar de konfigurerade
  användningsstatusarna.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > Requirements specification detail edit action — desktop
  (1440×1200) > SPEC-08: shows configured usage statuses in the editable status
  column”.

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

Utveckling · del av användarflödet. Vid fel visar raden referensen så att
användaren kan läsa in sparade uppgifter.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > SPEC-08/SPEC-09: inline needs-reference SQL failures preserve
references until saved-state inspection”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > SPEC-08/SPEC-09: inline needs-reference SQL failures preserve references until saved-state inspection",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Vid fel visar raden referensen så att användaren kan läsa in sparade uppgifter."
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
      "title": "chromium > SPEC-08/SPEC-09: inline status SQL failures preserve references until saved-state inspection",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Vid fel visar raden referensen så att användaren kan läsa in sparade uppgifter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "title": "chromium > Requirements specification deterministic manual cases > SPEC-09: creates, edits, and deletes needs references from the detail tab",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Behovsreferenser går att skapa, ändra och ta bort i detaljfliken."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Vid fel visar raden referensen så att användaren
  kan läsa in sparade uppgifter.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > SPEC-08/SPEC-09: inline status SQL failures preserve references
  until saved-state inspection”.
- Utveckling · användarflöde. Behovsreferenser går att skapa, ändra och ta bort
  i detaljfliken.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > Requirements specification deterministic manual cases > SPEC-09:
  creates, edits, and deletes needs references from the detail tab”.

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

Utveckling · del av användarflödet. Rapporten och CSV-filerna går att generera
för upphandlingsunderlaget.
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

### SPEC-10b: generera genomföranderapport för införande och utveckling

**Syfte:** Granska rapporten och exportmenyn i två olika livscykelstatusar.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Förbered ett underlag i Införande och ett i Utveckling
med kända krav och användningsstatusar.

**Kräver mänsklig observation:** Granska den färdiga rapporten och exportmenyn
i både Införande och Utveckling.

**Känd lucka:** Det sammanhängande provet saknar ett eget automatiskt scenario.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Granska den färdiga rapporten och exportmenyn i både Införande och Utveckling."
  },
  "gap": "Granska den färdiga rapporten och exportmenyn i både Införande och Utveckling.",
  "reference": "Förbered ett underlag i Införande och ett i Utveckling med kända krav och användningsstatusar.",
  "outcomes": [
    "Rapporten genereras för hela kravunderlaget och innehåller intern uppföljningsmetadata, kravversion, kravområde, kategori, typ, kvalitetsegenskap, prioritet som P-kod och lokaliserat namn, kravversionsstatus, verifierbarhet, behovsreferens, användningsstatus och normreferenser. `Anbuds-CSV` visas inte. `Full CSV-export` visas."
  ],
  "evidence": [
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/specification-report-profiles.test.ts",
      "title": "specification report profiles > maps lifecycle statuses to the available report and export profiles",
      "purpose": "Livscykelstatusen styr valet av rapportprofil och exportformat."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Enhetstest · teknisk kontroll. Livscykelstatusen styr valet av rapportprofil
  och exportformat.
  [specification-report-profiles.test.ts](../../tests/unit/specification-report-profiles.test.ts)
  ”specification report profiles > maps lifecycle statuses to the available
  report and export profiles”.

**Steg:**

1. Öppna kravunderlag med livscykelstatus `Införande` respektive `Utveckling`,
   öppna rapportmenyn och välj `Genomföranderapport`.
1. Kontrollera även exportmenyn.

**Förväntat resultat:**

- Rapporten genereras för hela kravunderlaget och
  innehåller intern uppföljningsmetadata, kravversion, kravområde, kategori, typ,
  kvalitetsegenskap, prioritet som P-kod och lokaliserat namn,
  kravversionsstatus, verifierbarhet, behovsreferens, användningsstatus och
  normreferenser. `Anbuds-CSV` visas inte.
  `Full CSV-export` visas.

<a id="spec-10c"></a>

### SPEC-10c: generera förvaltningsrapport

**Syfte:** Skilj kvarstående införandearbete från avsteg i
förvaltningsrapporten.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett underlag i Förvaltning med ett avviket krav och
ett krav med kvarstående arbete från införandet.

**Kräver mänsklig observation:** Jämför avstegssignalen och kvarstående arbete
från införandet var för sig i den färdiga rapporten.

**Känd lucka:** Det sammanhängande provet saknar ett eget automatiskt scenario.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Jämför avstegssignalen och kvarstående arbete från införandet var för sig i den färdiga rapporten."
  },
  "gap": "Jämför avstegssignalen och kvarstående arbete från införandet var för sig i den färdiga rapporten.",
  "reference": "Öppna ett underlag i Förvaltning med ett avviket krav och ett krav med kvarstående arbete från införandet.",
  "outcomes": [
    "Rapporten återanvänder genomföranderapportens fält och visar dessutom avstegssignal och rest från införande. Avvikna krav flaggas via avstegssignalen, inte genom att räknas som implementerad rest."
  ],
  "evidence": [
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/specification-report-profiles.test.ts",
      "title": "specification report profiles > adds management residual and deviation signals without free-text details",
      "purpose": "Förvaltningsprofilen skiljer kvarstående arbete från avsteg."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Enhetstest · teknisk kontroll. Förvaltningsprofilen skiljer kvarstående arbete
  från avsteg.
  [specification-report-profiles.test.ts](../../tests/unit/specification-report-profiles.test.ts)
  ”specification report profiles > adds management residual and deviation
  signals without free-text details”.

**Steg:**

1. Öppna kravunderlag med livscykelstatus `Förvaltning`, öppna rapportmenyn och
   välj `Förvaltningsrapport`.

**Förväntat resultat:**

- Rapporten återanvänder genomföranderapportens fält och
  visar dessutom avstegssignal och rest från införande. Avvikna krav flaggas via
  avstegssignalen, inte genom att räknas som implementerad rest.

<a id="spec-10d"></a>

### SPEC-10d: kravunderlagsrapporter kräver läsbehörighet

**Syfte:** Kontrollera att rapportåtkomsten följer läsrätten till underlaget.

**Användare:** `noah.noroles`, utan tilldelning till underlaget.

**Förutsättningar:** Välj ett underlag som kontot saknar rätt att läsa.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · API-kontroll. Tjänsten nekar rapporten när användaren
saknar läsrätt till underlaget.
[authorization-boundaries.spec.ts](../../tests/integration/00-report-pdf/authorization-boundaries.spec.ts)
”chromium > REQ-10/LIFE-11/SPEC-10d/AUTH-10/AUTH-11: report PDFs enforce
published and history boundaries”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/00-report-pdf/authorization-boundaries.spec.ts",
    "title": "chromium > REQ-10/LIFE-11/SPEC-10d/AUTH-10/AUTH-11: report PDFs enforce published and history boundaries",
    "kind": "api",
    "coverage": "partial",
    "purpose": "Tjänsten nekar rapporten när användaren saknar läsrätt till underlaget."
  },
  "reference": "Välj ett underlag som kontot saknar rätt att läsa.",
  "outcomes": [
    "Åtkomsten nekas innan rapport- eller exportdata visas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Försök öppna en kravunderlagsrapport eller CSV-export för ett kravunderlag
   där användaren saknar läsbehörighet.

**Förväntat resultat:**

- Åtkomsten nekas innan rapport- eller exportdata visas.

<a id="spec-10e"></a>

### SPEC-10e: generera tillämpningsspårbarhet för filtrerade krav

**Syfte:** Stäm av hela spårbarhetsrapporten mot urvalet, även över flera
sidor.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Förbered minst 201 kravtillämpningar som matchar samma
filter. Ta med både bibliotekskrav och lokala krav. Lägg också till en rad som
filtret ska utesluta.

**Kräver mänsklig observation:** Granska alla rader, deras ordning och varje
antal i sammanfattningen för minst 201 matchande kravtillämpningar. De
tekniska proven kontrollerar filter och sidvis hämtning.

**Känd lucka:** Det sammanhängande provet saknar ett eget automatiskt scenario.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Granska alla rader, deras ordning och varje antal i sammanfattningen för minst 201 matchande kravtillämpningar. De tekniska proven kontrollerar filter och sidvis hämtning."
  },
  "gap": "Granska alla rader, deras ordning och varje antal i sammanfattningen för minst 201 matchande kravtillämpningar. De tekniska proven kontrollerar filter och sidvis hämtning.",
  "reference": "Förbered minst 201 kravtillämpningar som matchar samma filter. Ta med både bibliotekskrav och lokala krav. Lägg också till en rad som filtret ska utesluta. Jämför rapportens alla sidor och summeringar med de förberedda raderna.",
  "outcomes": [
    "Rapporten omfattar bara filtrerade kravtillämpningar. Sammanfattningen visar totalt antal kravtillämpningar, bibliotekskrav, kravunderlagslokala krav, användningsstatusfördelning, saknade behovsreferenser och avsteg per beslutsläge. Detaljraderna visar Krav-ID, ursprung, version, kravområde, behovsreferens, användningsstatus, statusändringsdatum, avsteg, prioritet som P-kod och lokaliserat namn, verifierbarhet/verifieringsmetod och anteckning. Rapporten omfattar hela det serverfiltrerade resultatet i samma databasstyrda ordning även när resultatet kräver flera serversidor. Webbläsaren skickar filter- och sorteringsläget, inte en lista med kravtillämpningsreferenser."
  ],
  "evidence": [
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/requirement-pdf-routes.test.ts",
      "title": "requirement PDF routes > returns a traceability PDF for the validated filter query",
      "purpose": "Rapportanropet skickar de validerade filtren vidare."
    },
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/specification-traceability-data.test.ts",
      "title": "collectSpecificationTraceabilityData > resolves the specification and preserves database page order",
      "purpose": "Rapportdata följer databasens sidordning."
    },
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/specification-traceability-data.test.ts",
      "title": "collectSpecificationTraceabilityData > loads more than the former reference limit in bounded pages",
      "purpose": "Rapportdata kan hämtas i flera begränsade sidor."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Enhetstest · teknisk kontroll. Rapportanropet skickar de validerade filtren
  vidare.
  [requirement-pdf-routes.test.ts](../../tests/unit/requirement-pdf-routes.test.ts)
  ”requirement PDF routes > returns a traceability PDF for the validated filter
  query”.
- Enhetstest · teknisk kontroll. Rapportdata följer databasens sidordning.
  [specification-traceability-data.test.ts](../../tests/unit/specification-traceability-data.test.ts)
  ”collectSpecificationTraceabilityData > resolves the specification and
  preserves database page order”.
- Enhetstest · teknisk kontroll. Rapportdata kan hämtas i flera begränsade
  sidor.
  [specification-traceability-data.test.ts](../../tests/unit/specification-traceability-data.test.ts)
  ”collectSpecificationTraceabilityData > loads more than the former reference
  limit in bounded pages”.

**Steg:**

1. Öppna ett kravunderlag med minst ett bibliotekskrav och ett unikt krav.
1. Filtrera listan `Krav i underlaget`, öppna rapportmenyn och välj
   `Tillämpningsspårbarhet`.
1. Upprepa kontrollen med ett filter där minst 201 kravtillämpningar återstår.
1. Jämför första och sista raden på varje sida med rapporten och stäm av alla
   mellanliggande rader.

**Förväntat resultat:**

- Rapporten omfattar bara filtrerade kravtillämpningar.
  Sammanfattningen visar totalt antal kravtillämpningar, bibliotekskrav,
  kravunderlagslokala krav, användningsstatusfördelning, saknade
  behovsreferenser och avsteg per beslutsläge. Detaljraderna visar Krav-ID,
  ursprung, version, kravområde, behovsreferens, användningsstatus,
  statusändringsdatum, avsteg, prioritet som P-kod och lokaliserat namn,
  verifierbarhet/verifieringsmetod och anteckning. Rapporten omfattar hela det
  serverfiltrerade resultatet i samma
  databasstyrda ordning även när resultatet kräver flera serversidor. Webbläsaren
  skickar filter- och sorteringsläget, inte en lista med kravtillämpningsreferenser.

<a id="spec-11"></a>

### SPEC-11: återställ kolumnvyer för kravunderlag

**Syfte:** Återställ de ordinarie kolumnerna efter ett eget val.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Använd ett eget kravunderlag. För listproven behövs minst
två underlag med olika namn.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Återställning ger kravlistorna deras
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

Utveckling · del av användarflödet. Ett sparat svar på en kravurvalsfråga
uppdaterar framstegen.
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

Utveckling · del av användarflödet. Reglagen visar vilka krav som ingår i
RFI-omfånget.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification detail edit action — desktop
(1440×1200) > SPEC-13/SPEC-14: shows RFI scope switches and the included-only
view filter”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification detail edit action — desktop (1440×1200) > SPEC-13/SPEC-14: shows RFI scope switches and the included-only view filter",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Reglagen visar vilka krav som ingår i RFI-omfånget."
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

### SPEC-14: lås, relevansbedöm och exportera RFI-lista

**Syfte:** Följ urval och relevans från låsning till export av RFI-listan.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Förbered ett underlag med RFI-frågor och anteckna vilka
kravområden som ingår.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Filtret visar enbart krav som ingår.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification detail edit action — desktop
(1440×1200) > SPEC-13/SPEC-14: shows RFI scope switches and the included-only
view filter”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification detail edit action — desktop (1440×1200) > SPEC-13/SPEC-14: shows RFI scope switches and the included-only view filter",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Filtret visar enbart krav som ingår."
  },
  "reference": "Förbered ett underlag med RFI-frågor och anteckna vilka kravområden som ingår.",
  "outcomes": [
    "Scope-reglage och reglage för kravområde är tydligt klickbara när de är redigerbara och uppdaterar ikon, visning och tooltip korrekt. Filtret döljer frågor som inte ingår på sidan men exportlänkarna finns kvar för listan."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "title": "chromium > Requirements specification deterministic manual cases > SPEC-14/SPEC-15: saves RFI evidence and confirms a changed version with preserved history",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "RFI-underlaget sparas för den valda versionen."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. RFI-underlaget sparas för den valda versionen.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > Requirements specification deterministic manual cases >
  SPEC-14/SPEC-15: saves RFI evidence and confirms a changed version with
  preserved history”.

**Steg:**

1. I kravunderlagets `RFI-frågelista`, välj bort en fråga med frågans
   scope-reglage och kontrollera att reglagets tooltip växlar mellan
   `Ingår i RFI` och `Ingår inte i RFI`.
1. Kontrollera att frågan inte längre ingår och att reglaget fortfarande är
   aktiverat och kan slås på igen.
1. Kontrollera att frågereglaget visar check när frågan ingår och kryss när den
   inte ingår.
1. Välj bort frågan igen och kontrollera att kravområdet visar `Delvis` och att
   hjälpmedel får beskrivningen `Delvis: några RFI-frågor ingår i RFI`.
1. Slå på kravområdets scope-reglage och kontrollera att alla frågor i området
   ingår igen.
1. Välj bort en fråga på nytt, aktivera filterknappen med tooltip
   `Visa endast de som ingår i RFI` och kontrollera CSV- och
   PDF-exportlänkarna.

**Förväntat resultat:**

- Scope-reglage och reglage för kravområde är tydligt
  klickbara när de är redigerbara och uppdaterar ikon, visning och tooltip
  korrekt. Filtret döljer frågor som inte ingår på sidan men exportlänkarna finns
  kvar för listan.

Lås RFI-listan med reglaget `Låst` och kontrollera att den är låst innan
relevansbedömningar sparas. Behåll befintliga seedade bedömningar för frågor
som inte ändras. Spara både Relevant och Inte relevant med respektive utan
frivillig relevansmotivering, dokumenthänvisning och dokumentlänk. Ladda om
och kontrollera att uppgifterna finns kvar. Öppna dokumentlänken och
kontrollera att HTTP(S)-länken öppnas i en ny flik. Öppna bedömningshistoriken
och kontrollera tidigare utfall, frågeversion, aktör och tid. Exportera CSV
och PDF och kontrollera att aktuell bedömning och historik hålls isär.
Kontrollera att text, länk och motivering kan lämnas tomma och att kravurvalet
inte ändras. Lämna listan låst inför SPEC-15.

<a id="spec-15"></a>

### SPEC-15: lås upp RFI-lista och hantera ändrad frågeversion

**Syfte:** Bevara svarshistoriken när en upplåst lista får en ny frågeversion.

**Användare:** `ada.admin` för förvaltningen av frågorna och `petra.specresp`
för underlaget.

**Förutsättningar:** RFI-listan är låst efter SPEC-14 och har sparade
bedömningar. Vid separat körning, lås listan innan den första bedömningen
sparas.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Ändrad version kan bekräftas och tidigare
uppgifter finns i historiken.
[requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
”chromium > Requirements specification deterministic manual cases >
SPEC-14/SPEC-15: saves RFI evidence and confirms a changed version with
preserved history”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/requirement-detail.spec.ts",
    "title": "chromium > Requirements specification deterministic manual cases > SPEC-14/SPEC-15: saves RFI evidence and confirms a changed version with preserved history",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ändrad version kan bekräftas och tidigare uppgifter finns i historiken."
  },
  "reference": "RFI-listan är låst efter SPEC-14 och har sparade bedömningar. Vid separat körning, lås listan innan den första bedömningen sparas.",
  "outcomes": [
    "Relevans behålls för oförändrade frågeversioner men rensas för den fråga vars version ändrats."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Lås upp RFI-listan, ändra en RFI-fråga i förvaltningen så att en ny version
   skapas och lås listan igen.

**Förväntat resultat:**

- Relevans behålls för oförändrade frågeversioner men
  rensas för den fråga vars version ändrats.

Spara först Inte relevant med motiveringen ”Driften omfattas av befintligt
avtal”, dokumenthänvisningen ”Driftavtal 2026-14, avsnitt 3” och en
HTTP(S)-länk till dokumentet. Ändra frågan i banken medan listan är låst: den
bevarade versionens bedömning ska gälla tills en annan version faktiskt låses
in. Efter versionsbytet ska den tidigare bedömningen visas som stöd med
tydligt behov av ny bekräftelse. Kontrollera att dokumentlänken kan öppnas
även i väntande bedömning och bedömningshistorik. Bekräfta utan omskrivning
och kontrollera att den nya versionen får en egen bedömning medan originalet
finns kvar i historiken. Spara därefter Relevant med tomma frivilliga fält,
ladda om och kontrollera både aktuell bedömning och bevarad historik för
just den ändrade frågan. Andra frågors historik ska finnas kvar. CSV/PDF ska
skilja väntande bekräftelse och historik från aktuella utfall.

<a id="spec-16"></a>

### SPEC-16: skapa och hantera RFI-frågeförslag

**Syfte:** Lämna ett förslag från rätt fråga eller kravområde.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Förbered ett underlag med RFI-frågor och anteckna vilka
kravområden som ingår.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Förslag på RFI-frågor och kravområden kan
skapas från RFI-listan.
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

Utveckling · del av användarflödet. Ett förslag kan granskas och tas bort från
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

### SPEC-16b: RFI-frågeförslag kontrollerar både kravunderlag och kravområde

**Syfte:** Pröva att båda tilldelningarna krävs för ett RFI-förslag.

**Användare:** `petra.specresp` och `ada.admin` för efterkontrollen.

**Förutsättningar:** Använd testunderlaget `AUTHZ-SPEC-2026` (910400) där
Petra är ansvarig. Välj ett område där hon saknar författaruppdrag. Läs
områdets numeriska ID från områdets detaljsida.

**Kräver mänsklig observation:** Behörighetspolicyn prövas separat. Prova hela
anropet med ett riktigt testkonto och kontrollera efteråt att inget förslag
sparades.

**Känd lucka:** Det sammanhängande provet saknar ett eget automatiskt scenario.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Behörighetspolicyn prövas separat. Prova hela anropet med ett riktigt testkonto och kontrollera efteråt att inget förslag sparades."
  },
  "gap": "Behörighetspolicyn prövas separat. Prova hela anropet med ett riktigt testkonto och kontrollera efteråt att inget förslag sparades.",
  "reference": "Använd testunderlaget `AUTHZ-SPEC-2026` (910400) där Petra är ansvarig. Välj ett område där hon saknar författaruppdrag. Läs områdets numeriska ID från områdets detaljsida.",
  "outcomes": [
    "Tjänsten svarar 403. Förslaget har inte skapats."
  ],
  "evidence": [
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/requirements-assignment-authorization.test.ts",
      "title": "AssignmentBasedAuthorizationService > requires both specification and area authorship when creating an RFI question suggestion with both targets",
      "purpose": "Behörighetspolicyn prövar båda tilldelningarna vid registrering."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Enhetstest · teknisk kontroll. Behörighetspolicyn prövar båda tilldelningarna
  vid registrering.
  [requirements-assignment-authorization.test.ts](../../tests/unit/requirements-assignment-authorization.test.ts)
  ”AssignmentBasedAuthorizationService > requires both specification and area
  authorship when creating an RFI question suggestion with both targets”.

**Steg:**

1. Sätt `area` till områdets numeriska ID i terminalen, till exempel
   `area=5` om området har ID 5. Välj en unik
   testtext i fältet `content` så att du kan känna igen förslaget.
2. Kör anropet från projektets rot som Petra.

   ```bash
   DEV_LOGIN_USER=petra.specresp scripts/dev-curl.sh \
     /api/rfi-question-suggestions \
     -i -X POST -H 'Content-Type: application/json' \
     -H 'X-Requested-With: XMLHttpRequest' -H 'Origin: http://localhost:3000' \
     --data "{\"specificationId\":910400,\"areaId\":${area},
              \"content\":\"Manuellt rollprov\"}"
   ```

3. Öppna områdets förslagslista som Ada och sök efter testtexten.

**Förväntat resultat:**

- Tjänsten svarar 403. Förslaget har inte skapats.

<a id="spec-16c"></a>

### SPEC-16c: behandla RFI-frågeförslag i kravbiblioteksförvaltning

**Syfte:** Följ ett RFI-förslag genom granskning och beslut i förvaltningen.

**Användare:** `ada.admin` för förvaltningen av frågorna och `petra.specresp`
för underlaget.

**Förutsättningar:** Förbered ett underlag med RFI-frågor och anteckna vilka
kravområden som ingår.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Ett RFI-förslag kan granskas och avslutas
från förvaltningsvyn.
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

**Syfte:** Läs en lång RFI-fråga och följ dess status med tangentbord och
skärmläsare.

**Användare:** `ada.admin` för förvaltningen av frågorna och `petra.specresp`
för underlaget.

**Förutsättningar:** Förbered ett underlag med RFI-frågor och anteckna vilka
kravområden som ingår.

**Kräver mänsklig observation:** Använd skärmläsaren. Lyssna efter RFI-frågans
status när du arkiverar och återaktiverar den.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "screen-reader",
    "observation": "Använd skärmläsaren. Lyssna efter RFI-frågans status när du arkiverar och återaktiverar den."
  },
  "reference": "Förbered ett underlag med RFI-frågor och anteckna vilka kravområden som ingår.",
  "outcomes": [
    "Hela texten och all metadata går att läsa. Aktiva frågor visar en grön `Aktiv`-bricka med checkikon. Arkiverade frågor visar `Arkiverad` med arkivikon och korrekt version. Tangentbordsfokus syns och detaljer kan öppnas med mus och tangentbord. Redigering fäller inte ut frågan. Sökning och statusfilter visar rätt frågor i befintlig visningsordning. Skärmläsaren meddelar den nya statusen efter arkivering och återaktivering utan att fokus behöver flyttas till statusbrickan."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "title": "chromium > SPEC-16d: RFI summaries at 1440, light, navigation collapsed",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "RFI-sammanfattningens kolumner mäts vid vald bredd, tema och navigationsläge."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "title": "chromium > SPEC-16d: RFI summaries at 1440, light, navigation expanded",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "RFI-sammanfattningens kolumner mäts vid vald bredd, tema och navigationsläge."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "title": "chromium > SPEC-16d: RFI summaries at 1440, dark, navigation collapsed",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "RFI-sammanfattningens kolumner mäts vid vald bredd, tema och navigationsläge."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "title": "chromium > SPEC-16d: RFI summaries at 1440, dark, navigation expanded",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "RFI-sammanfattningens kolumner mäts vid vald bredd, tema och navigationsläge."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "title": "chromium > SPEC-16d: RFI summaries at 1920, light, navigation collapsed",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "RFI-sammanfattningens kolumner mäts vid vald bredd, tema och navigationsläge."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "title": "chromium > SPEC-16d: RFI summaries at 1920, light, navigation expanded",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "RFI-sammanfattningens kolumner mäts vid vald bredd, tema och navigationsläge."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "title": "chromium > SPEC-16d: RFI summaries at 1920, dark, navigation collapsed",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "RFI-sammanfattningens kolumner mäts vid vald bredd, tema och navigationsläge."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "title": "chromium > SPEC-16d: RFI summaries at 1920, dark, navigation expanded",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "RFI-sammanfattningens kolumner mäts vid vald bredd, tema och navigationsläge."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "title": "chromium > SPEC-16d: long RFI text wraps and metadata stacks on narrow screens",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Lång RFI-text radbryts och metadata visas under varandra i smal vy."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/stewardship/rfi-layout.spec.ts",
      "title": "chromium > SPEC-16d: keeps the RFI status live region mounted through archive and reactivation",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Området som annonserar RFI-status finns kvar vid arkivering och återaktivering."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · teknisk kontroll. RFI-sammanfattningens kolumner mäts vid vald
  bredd, tema och navigationsläge.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-16d: RFI summaries at 1440, light, navigation collapsed”.
- Utveckling · teknisk kontroll. RFI-sammanfattningens kolumner mäts vid vald
  bredd, tema och navigationsläge.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-16d: RFI summaries at 1440, light, navigation expanded”.
- Utveckling · teknisk kontroll. RFI-sammanfattningens kolumner mäts vid vald
  bredd, tema och navigationsläge.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-16d: RFI summaries at 1440, dark, navigation collapsed”.
- Utveckling · teknisk kontroll. RFI-sammanfattningens kolumner mäts vid vald
  bredd, tema och navigationsläge.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-16d: RFI summaries at 1440, dark, navigation expanded”.
- Utveckling · teknisk kontroll. RFI-sammanfattningens kolumner mäts vid vald
  bredd, tema och navigationsläge.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-16d: RFI summaries at 1920, light, navigation collapsed”.
- Utveckling · teknisk kontroll. RFI-sammanfattningens kolumner mäts vid vald
  bredd, tema och navigationsläge.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-16d: RFI summaries at 1920, light, navigation expanded”.
- Utveckling · teknisk kontroll. RFI-sammanfattningens kolumner mäts vid vald
  bredd, tema och navigationsläge.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-16d: RFI summaries at 1920, dark, navigation collapsed”.
- Utveckling · teknisk kontroll. RFI-sammanfattningens kolumner mäts vid vald
  bredd, tema och navigationsläge.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-16d: RFI summaries at 1920, dark, navigation expanded”.
- Utveckling · användarflöde. Lång RFI-text radbryts och metadata visas under
  varandra i smal vy.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-16d: long RFI text wraps and metadata stacks on narrow
  screens”.
- Utveckling · teknisk kontroll. Området som annonserar RFI-status finns kvar
  vid arkivering och återaktivering.
  [rfi-layout.spec.ts](../../tests/integration/stewardship/rfi-layout.spec.ts)
  ”chromium > SPEC-16d: keeps the RFI status live region mounted through archive
  and reactivation”.

**Steg:**

1. Öppna `RFI-frågor` i förvaltningen.
1. Läs frågetext, frågekod, kravområde, version och status för aktiva och
   arkiverade frågor i båda teman med infälld och utfälld navigering.
1. Upprepa med lång text och på smal skärm.
1. Tabba till en fråga och öppna och stäng detaljerna med Enter.
1. Öppna redigering på en hopfälld fråga och stäng dialogen.
1. Sök på frågekod och växla mellan aktiva och arkiverade frågor med
   statusfiltret i både bred och smal vy.
1. Kontrollera att sökfältet och alla tre filter är åtkomliga.
1. Välj sedan alla statusar och, med skärmläsare, arkivera och återaktivera en
   fråga.

**Förväntat resultat:**

- Hela texten och all metadata går att läsa. Aktiva
  frågor visar en grön `Aktiv`-bricka med checkikon. Arkiverade frågor visar
  `Arkiverad` med arkivikon och korrekt version. Tangentbordsfokus syns och
  detaljer kan öppnas med mus och tangentbord. Redigering fäller inte ut frågan.
  Sökning och statusfilter visar rätt frågor i befintlig visningsordning.
  Skärmläsaren meddelar den nya statusen efter arkivering och återaktivering
  utan att fokus behöver flyttas till statusbrickan.

<a id="spec-17"></a>

### SPEC-17: importera unika krav till kravunderlag

**Syfte:** Granska och importera förslag som lokala krav i rätt underlag.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Förbered testmiljön för AI-assisterat författande. Använd
testdata och den körprofil som åtgärden kräver. Anteckna profilen före
ändringar.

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
    "Importen kräver kravunderlagsbehörighet men inget kravområde. Rader skapas som kravunderlagslokala krav i aktuellt kravunderlag. Dialogrubriken visar `Importera lokala krav för {kravunderlag}`. Filnamnet står under varje knapp i steg 1 och är detsamma som den nedladdade filens namn: `kravimport-ai-anropsmall-kravunderlag.md` och `kravimport-referensdata-kravunderlag-{id}.json`, där `{id}` är kravunderlagets id. Mallen börjar och slutar med markörraderna, anger destinationstypen `requirements_specification` och innehåller Importinstruktionens regler för behovsreferenser men ingen referensdata. Referensdatafilen är minifierad JSON utan BOM. Dess `destination` har `kind` `requirements_specification`, kravunderlagets `id` och kravunderlagets namn, och `referenceData` innehåller `needsReferences`. Under stegen står att referensdatafilen speglar kravunderlaget just nu och att en ny fil behövs när normreferenser, kravpaket eller behovsreferenser har ändrats. Verifierbara lokala krav utan verifieringsmetod blockeras tills värdet anges. Krav, föreslagna normreferenser och föreslagna behovsreferenser visas i separata flikar. Oupplöst `needsReferenceKey` blockerar raden tills förslaget är skapat eller länkat och raden får ett konkret `needsReferenceId`. Kravpaket visas inte som val för kravunderlagslokala krav, och importerade `requirementPackageIds` eller `requirementPackageNames` visas som diskret information om att kravpaketen inte används. Execute-anropet skickar `specificationId`, löst behovsreferens-ID, normreferens-ID och verifieringsmetod. Skärmläsare meddelar dynamiska importfel som felmeddelanden och icke-brådskande varningar samt CSV-kvittot som status utan att användaren flyttar fokus; en senare förhandsgranskning eller import meddelar bara det senaste resultatet. Både direkt lokal import och överlämning från AI-assisterat författande öppnar importgranskningen vid behov för aktuellt kravunderlag. Mottagarnamn och `specificationId` ändras inte. Vanlig stängning återför fokus till den stabila kontrollen `Fler åtgärder`, medan AI-till-import-överlämning flyttar fokus direkt mellan dialogerna. Lyckad import uppdaterar aktuellt kravunderlag. Developer Mode-markörer är tillgängliga före, under och efter inläsning."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/ai-assisted-authoring-import-review.spec.ts",
      "title": "chromium > SPEC-17: AI-assisted authoring hands kravunderlag candidates to local import review",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Förslagen förs över till granskning för import av lokala krav."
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
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/requirement-detail.spec.ts",
      "title": "chromium > Requirements specification deterministic manual cases > SPEC-17: downloads the AI request template and reference data file for the kravunderlag",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "AI-anropsmallen och referensdatafilen går att hämta för underlaget."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Förslagen förs över till granskning för import av
  lokala krav.
  [ai-assisted-authoring-import-review.spec.ts](../../tests/integration/requirements/ai-assisted-authoring-import-review.spec.ts)
  ”chromium > SPEC-17: AI-assisted authoring hands kravunderlag candidates to
  local import review”.
- Utveckling · användarflöde. Granskade JSON-rader går att importera som lokala
  krav.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > Requirements specification deterministic manual cases > SPEC-17:
  imports reviewed JSON as specification-local requirements”.
- Utveckling · användarflöde. AI-anropsmallen och referensdatafilen går att
  hämta för underlaget.
  [requirement-detail.spec.ts](../../tests/integration/specifications/requirement-detail.spec.ts)
  ”chromium > Requirements specification deterministic manual cases > SPEC-17:
  downloads the AI request template and reference data file for the
  kravunderlag”.

**Steg:**

1. Logga in som `petra.specresp`, öppna ett kravunderlag där användaren är
   ansvarig, välj `Fler åtgärder` och sedan `Importera unika krav`.
1. Välj `AI-anropsmall` och sedan `Referensdatafil` i steg 1 i stödytan
   `Låt en extern AI ta fram krav` och öppna båda filerna.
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
1. Nedladdningen behåller granskningen och filen följer det kanoniska schemat.

**Förväntat resultat:**

- Importen kräver kravunderlagsbehörighet men inget
  kravområde. Rader skapas som kravunderlagslokala krav i aktuellt kravunderlag.
  Dialogrubriken visar `Importera lokala krav för {kravunderlag}`.
  Filnamnet står under varje knapp i steg 1 och är detsamma som den nedladdade
  filens namn: `kravimport-ai-anropsmall-kravunderlag.md` och
  `kravimport-referensdata-kravunderlag-{id}.json`, där `{id}` är
  kravunderlagets id. Mallen börjar och slutar med markörraderna, anger
  destinationstypen `requirements_specification` och innehåller
  Importinstruktionens regler för behovsreferenser men ingen referensdata.
  Referensdatafilen är minifierad JSON utan BOM. Dess `destination` har `kind`
  `requirements_specification`, kravunderlagets `id` och kravunderlagets namn,
  och `referenceData` innehåller `needsReferences`. Under stegen står att
  referensdatafilen speglar kravunderlaget just nu och att en ny fil behövs när
  normreferenser, kravpaket eller behovsreferenser har ändrats.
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
  Developer Mode-markörer är tillgängliga före, under och efter inläsning.

<a id="spec-18"></a>

### SPEC-18: sortera krav i kravunderlaget

**Syfte:** Jämför hela listans ordning vid stigande och fallande sortering.

**Användare:** `petra.specresp` (ansvarig för kravunderlaget).

**Förutsättningar:** Öppna ett redigerbart underlag med både ett
bibliotekskrav och ett lokalt krav.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Hela listan med kravtillämpningar sorteras
i båda riktningarna.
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

Utveckling · del av användarflödet. Begränsade sidor kan hämtas och listan
återhämtar sig efter fel.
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

Utveckling · del av användarflödet. Vid fler än 200 markerade krav begränsas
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

- Utveckling · teknisk kontroll. Förhämtningen återanvänder ett enda huvudanrop
  i båda kravlistorna.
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

Utveckling · del av användarflödet. Det valda avtalet styr innehållet i
kravlistan.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-22/SPEC-23/SPEC-28/A11Y-02: edit the complete agreement in
the requirement list and retain historical content and output”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > SPEC-22/SPEC-23/SPEC-28/A11Y-02: edit the complete agreement in the requirement list and retain historical content and output",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Det valda avtalet styr innehållet i kravlistan."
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
      "title": "chromium > SPEC-22/SPEC-25/SPEC-26: correct and cancel the first upcoming agreement, then resume independent working content",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ett första kommande avtal går att välja före ikraftträdandet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-22/SPEC-25: keyboard agreement selection and localized duplicate validation at 320px (sv)",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Avtalsväljaren går att använda med tangentbordet i smal vy."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-22/SPEC-25: keyboard agreement selection and localized duplicate validation at 320px (en)",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Avtalsväljaren går att använda med tangentbordet i smal vy."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Ett första kommande avtal går att välja före
  ikraftträdandet.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-22/SPEC-25/SPEC-26: correct and cancel the first upcoming
  agreement, then resume independent working content”.
- Utveckling · användarflöde. Avtalsväljaren går att använda med tangentbordet i
  smal vy.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-22/SPEC-25: keyboard agreement selection and localized
  duplicate validation at 320px (sv)”.
- Utveckling · användarflöde. Avtalsväljaren går att använda med tangentbordet i
  smal vy.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-22/SPEC-25: keyboard agreement selection and localized
  duplicate validation at 320px (en)”.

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
      "title": "chromium > SPEC-23/SPEC-24/SPEC-26: show compact future and cancelled changes while viewing an earlier agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ändrat innehåll syns i jämförelsen med det äldre avtalet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-23: center wrapped Swedish action labels and keep room for requirement content",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "De svenska åtgärdsnamnen ryms centrerade med plats kvar för kravet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-22/SPEC-23/SPEC-28/A11Y-02: edit the complete agreement in the requirement list and retain historical content and output",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ändringar i avtalsutkastet kan granskas före bekräftelse."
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
  ”chromium > SPEC-23/SPEC-24/SPEC-26: show compact future and cancelled changes
  while viewing an earlier agreement”.
- Utveckling · teknisk kontroll. De svenska åtgärdsnamnen ryms centrerade med
  plats kvar för kravet.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-23: center wrapped Swedish action labels and keep room for
  requirement content”.
- Utveckling · användarflöde. Ändringar i avtalsutkastet kan granskas före
  bekräftelse.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-22/SPEC-23/SPEC-28/A11Y-02: edit the complete agreement in
  the requirement list and retain historical content and output”.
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

Utveckling · del av användarflödet. Testpersonen kan inte registrera det
första avtalet.
[12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: specificationCoauthor cannot register
the first agreement”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
    "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: specificationCoauthor cannot register the first agreement",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Testpersonen kan inte registrera det första avtalet."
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
      "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: reviewer cannot register the first agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Testpersonen kan inte registrera det första avtalet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: adminOnly cannot register the first agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Testpersonen kan inte registrera det första avtalet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: noRoles cannot register the first agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Testpersonen kan inte registrera det första avtalet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: co-authors prepare whole agreements and cancel pending cases while the assigned responsible person confirms",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren kan förbereda avtalet och avbryta väntande ärenden. Den ansvarige bekräftar avtalet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-23/SPEC-24/SPEC-26: show compact future and cancelled changes while viewing an earlier agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Äldre avtalsinnehåll kan inspekteras samtidigt som senare ändringar visas."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-24: future ending still requires consent to remove approved content",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Även ett planerat framtida avslut kräver medgivande för att ta bort godkänt innehåll."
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
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: reviewer cannot register the first
  agreement”.
- Utveckling · användarflöde. Testpersonen kan inte registrera det första
  avtalet.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: adminOnly cannot register the first
  agreement”.
- Utveckling · användarflöde. Testpersonen kan inte registrera det första
  avtalet.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: noRoles cannot register the first
  agreement”.
- Utveckling · användarflöde. Medförfattaren kan förbereda avtalet och avbryta
  väntande ärenden. Den ansvarige bekräftar avtalet.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: co-authors prepare whole agreements and
  cancel pending cases while the assigned responsible person confirms”.
- Utveckling · användarflöde. Äldre avtalsinnehåll kan inspekteras samtidigt som
  senare ändringar visas.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-23/SPEC-24/SPEC-26: show compact future and cancelled changes
  while viewing an earlier agreement”.
- Utveckling · användarflöde. Även ett planerat framtida avslut kräver
  medgivande för att ta bort godkänt innehåll.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-24: future ending still requires consent to remove approved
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

Utveckling · del av användarflödet. Uppgifterna för det kommande avtalet går
att rätta.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-22/SPEC-25/SPEC-26: correct and cancel the first upcoming
agreement, then resume independent working content”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > SPEC-22/SPEC-25/SPEC-26: correct and cancel the first upcoming agreement, then resume independent working content",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Uppgifterna för det kommande avtalet går att rätta."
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
      "title": "chromium > SPEC-22/SPEC-25: keyboard agreement selection and localized duplicate validation at 320px (sv)",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dubbletter avvisas med meddelande på valt språk."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-22/SPEC-25: keyboard agreement selection and localized duplicate validation at 320px (en)",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dubbletter avvisas med meddelande på valt språk."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Dubbletter avvisas med meddelande på valt språk.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-22/SPEC-25: keyboard agreement selection and localized
  duplicate validation at 320px (sv)”.
- Utveckling · användarflöde. Dubbletter avvisas med meddelande på valt språk.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-22/SPEC-25: keyboard agreement selection and localized
  duplicate validation at 320px (en)”.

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

Utveckling · del av användarflödet. Avbrutna kommande avtal finns kvar i
historiken.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-23/SPEC-24/SPEC-26: show compact future and cancelled changes
while viewing an earlier agreement”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > SPEC-23/SPEC-24/SPEC-26: show compact future and cancelled changes while viewing an earlier agreement",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Avbrutna kommande avtal finns kvar i historiken."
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
      "title": "chromium > SPEC-22/SPEC-25/SPEC-26: correct and cancel the first upcoming agreement, then resume independent working content",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter avbrutet kommande avtal kan användaren fortsätta med fristående arbetsinnehåll."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-26/SPEC-27: discard a pending draft, record agreement end and prepare an extension in the same specification",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ett väntande utkast kan tas bort."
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
  ”chromium > SPEC-22/SPEC-25/SPEC-26: correct and cancel the first upcoming
  agreement, then resume independent working content”.
- Utveckling · användarflöde. Ett väntande utkast kan tas bort.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-26/SPEC-27: discard a pending draft, record agreement end and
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

Utveckling · del av användarflödet. Avtalets upphörande registreras och en
förlängning förbereds i samma underlag.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-26/SPEC-27: discard a pending draft, record agreement end and
prepare an extension in the same specification”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > SPEC-26/SPEC-27: discard a pending draft, record agreement end and prepare an extension in the same specification",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Avtalets upphörande registreras och en förlängning förbereds i samma underlag."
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

Utveckling · del av användarflödet. Historiska rapporter och exporter avser
valt avtal.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-22/SPEC-23/SPEC-28/A11Y-02: edit the complete agreement in
the requirement list and retain historical content and output”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > SPEC-22/SPEC-23/SPEC-28/A11Y-02: edit the complete agreement in the requirement list and retain historical content and output",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Historiska rapporter och exporter avser valt avtal."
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

Utveckling · del av användarflödet. Bara krav med rätt användningsstatus kan
tas bort. Vid blandat urval förklaras begränsningen.
[agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
”chromium > SPEC-29: Included-only removal, mixed selection and accessible
explanations (en, draft: false)”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/agreements.spec.ts",
    "title": "chromium > SPEC-29: Included-only removal, mixed selection and accessible explanations (en, draft: false)",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Bara krav med rätt användningsstatus kan tas bort. Vid blandat urval förklaras begränsningen."
  },
  "reference": "Använd ett eget underlag med ett bibliotekskrav och ett lokalt krav. Anteckna avtalens referenser och datum så att du kan skilja aktuell version från historik.",
  "outcomes": [
    "Endast Inkluderad tillåter borttagning för båda typerna. Ett blandat urval spärrar hela åtgärden; inget krav hoppas tyst över. Förklaringen anger det faktiska hindret, visas vid fokus och hovring och kan läsas utan klick. Knappens titel för markerade krav anger samma hinder; när borttagning tillåts visar titeln åtgärden och antalet markerade krav på valt språk. Enter på spärrad åtgärd gör ingen ändring. Servern kontrollerar aktuellt tillstånd; ett avvisat anrop ändrar varken innehåll, medlemskap eller avstegshistorik. Behörighet, avtalslåsning och avstegsbeslut gäller även med Inkluderad. Borttagningen kvarstår efter omladdning; bibliotekskravet finns kvar i kravbiblioteket. Ett borttaget utkastkrav markeras som Borttaget."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-29: Included-only removal, mixed selection and accessible explanations (en, draft: true)",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Bara krav med rätt användningsstatus kan tas bort. Vid blandat urval förklaras begränsningen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-29: Included-only removal, mixed selection and accessible explanations (sv, draft: false)",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Bara krav med rätt användningsstatus kan tas bort. Vid blandat urval förklaras begränsningen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-29: Included-only removal, mixed selection and accessible explanations (sv, draft: true)",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Bara krav med rätt användningsstatus kan tas bort. Vid blandat urval förklaras begränsningen."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Bara krav med rätt användningsstatus kan tas bort.
  Vid blandat urval förklaras begränsningen.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-29: Included-only removal, mixed selection and accessible
  explanations (en, draft: true)”.
- Utveckling · användarflöde. Bara krav med rätt användningsstatus kan tas bort.
  Vid blandat urval förklaras begränsningen.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-29: Included-only removal, mixed selection and accessible
  explanations (sv, draft: false)”.
- Utveckling · användarflöde. Bara krav med rätt användningsstatus kan tas bort.
  Vid blandat urval förklaras begränsningen.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-29: Included-only removal, mixed selection and accessible
  explanations (sv, draft: true)”.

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

Utveckling · del av användarflödet. Texten om låst RFI-läge och åtgärderna
ryms i smal panel.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-30: reads the locked RFI mode without overlapping actions in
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
    "title": "chromium > SPEC-30: reads the locked RFI mode without overlapping actions in a narrow panel",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Texten om låst RFI-läge och åtgärderna ryms i smal panel."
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
      "title": "chromium > SPEC-30: reads the full RFI mode explanation with the keyboard",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Förklaringen till RFI-läget går att läsa med tangentbordet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-06 SPEC-30: keeps multiple package selections and toolbar actions usable at narrow widths",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Verktygsradens åtgärder är åtkomliga i smal panel."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-30: keyboard transitions, names and responsive workspace in sv",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Tangentbordet växlar panelläge och knapparna anger åtgärden på valt språk."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-30: keyboard transitions, names and responsive workspace in en",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Tangentbordet växlar panelläge och knapparna anger åtgärden på valt språk."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440, navigation collapsed, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Panelernas kontroller ryms i det valda navigationsläget."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440, navigation collapsed, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Panelernas kontroller ryms i det valda navigationsläget."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440, navigation expanded, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Panelernas kontroller ryms i det valda navigationsläget."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440, navigation expanded, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Panelernas kontroller ryms i det valda navigationsläget."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920, navigation collapsed, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Panelernas kontroller ryms i det valda navigationsläget."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920, navigation collapsed, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Panelernas kontroller ryms i det valda navigationsläget."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920, navigation expanded, light",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Panelernas kontroller ryms i det valda navigationsläget."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920, navigation expanded, dark",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Panelernas kontroller ryms i det valda navigationsläget."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Förklaringen till RFI-läget går att läsa med
  tangentbordet.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-30: reads the full RFI mode explanation with the keyboard”.
- Utveckling · användarflöde. Verktygsradens åtgärder är åtkomliga i smal panel.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-06 SPEC-30: keeps multiple package selections and toolbar
  actions usable at narrow widths”.
- Utveckling · användarflöde. Tangentbordet växlar panelläge och knapparna anger
  åtgärden på valt språk.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-30: keyboard transitions, names and responsive workspace in
  sv”.
- Utveckling · användarflöde. Tangentbordet växlar panelläge och knapparna anger
  åtgärden på valt språk.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-30: keyboard transitions, names and responsive workspace in
  en”.
- Utveckling · teknisk kontroll. Panelernas kontroller ryms i det valda
  navigationsläget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440,
  navigation collapsed, light”.
- Utveckling · teknisk kontroll. Panelernas kontroller ryms i det valda
  navigationsläget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440,
  navigation collapsed, dark”.
- Utveckling · teknisk kontroll. Panelernas kontroller ryms i det valda
  navigationsläget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440,
  navigation expanded, light”.
- Utveckling · teknisk kontroll. Panelernas kontroller ryms i det valda
  navigationsläget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1440,
  navigation expanded, dark”.
- Utveckling · teknisk kontroll. Panelernas kontroller ryms i det valda
  navigationsläget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920,
  navigation collapsed, light”.
- Utveckling · teknisk kontroll. Panelernas kontroller ryms i det valda
  navigationsläget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920,
  navigation collapsed, dark”.
- Utveckling · teknisk kontroll. Panelernas kontroller ryms i det valda
  navigationsläget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920,
  navigation expanded, light”.
- Utveckling · teknisk kontroll. Panelernas kontroller ryms i det valda
  navigationsläget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-05 SPEC-30: compact headers and independent lists at 1920,
  navigation expanded, dark”.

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

Utveckling · del av användarflödet. Senaste panelläget finns kvar efter
omladdning och besök på annan sida.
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
      "title": "chromium > SPEC-31: unavailable browser storage still permits panel transitions",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Panelläget går att ändra när webbläsarlagringen är otillgänglig."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-31: invalid saved layout falls back to the content default",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En ogiltig sparad inställning ger standardläget för innehållet."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Panelläget går att ändra när webbläsarlagringen är
  otillgänglig.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-31: unavailable browser storage still permits panel
  transitions”.
- Utveckling · användarflöde. En ogiltig sparad inställning ger standardläget
  för innehållet.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-31: invalid saved layout falls back to the content default”.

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

Utveckling · del av användarflödet. Markering, osparat filter och
rullningsläge finns kvar när paneler döljs och ändrar bredd.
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
      "title": "chromium > SPEC-32: keeps an expanded requirement and component-owned question input",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Utfällt krav och inmatad frågetext finns kvar i arbetsytan."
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
  ”chromium > SPEC-32: keeps an expanded requirement and component-owned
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

Utveckling · del av användarflödet. Båda panelerna följer dragningen med
bibehållet mellanrum och oförändrade tabellkolumner.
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

Utveckling · del av användarflödet. Panelbredden kan styras med tangentbordet
och består efter omladdning och flikbyte.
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

Utveckling · del av användarflödet. Dragning visar vilken panel som ska
stängas och kan avbrytas eller fullföljas.
[panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
”chromium > SPEC-35: previews, cancels and commits dragging the left panel
closed”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/specifications/panel-layout.spec.ts",
    "title": "chromium > SPEC-35: previews, cancels and commits dragging the left panel closed",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Dragning visar vilken panel som ska stängas och kan avbrytas eller fullföljas."
  },
  "reference": "Öppna ett kravunderlag där båda panelerna har innehåll. Anteckna panelernas ursprungliga läge och bredd.",
  "outcomes": [
    "Panelen förblir öppen tills pekaren släpps i läget för hopfällning. Texten förklarar vad fortsatt dragning eller släpp gör. Återdragning avbryter förhandsvisningen och Escape återställer bredderna från dragningens start. Efter hopfällning har öppningsknappen fokus. När panelen öppnas återkommer bredderna från före dragningen."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-35: previews, cancels and commits dragging the right panel closed",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dragning visar vilken panel som ska stängas och kan avbrytas eller fullföljas."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Dragning visar vilken panel som ska stängas och
  kan avbrytas eller fullföljas.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-35: previews, cancels and commits dragging the right panel
  closed”.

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
      "title": "chromium > SPEC-36: supports touch resizing and cancels lost gestures",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dragning med pekskärm eller penna ändrar bredden. Avbruten pekhändelse återställer läget."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/panel-layout.spec.ts",
      "title": "chromium > SPEC-36: supports pen resizing and cancels lost gestures",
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

- Utveckling · användarflöde. Fördelningen begränsas i smal vy men det tidigare
  valet finns kvar. Avbruten dragning återställs.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-36: clamps narrow workspaces without losing the preferred
  ratio and cancels interrupted drags”.
- Utveckling · användarflöde. Dragning med pekskärm eller penna ändrar bredden.
  Avbruten pekhändelse återställer läget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-36: supports touch resizing and cancels lost gestures”.
- Utveckling · användarflöde. Dragning med pekskärm eller penna ändrar bredden.
  Avbruten pekhändelse återställer läget.
  [panel-layout.spec.ts](../../tests/integration/specifications/panel-layout.spec.ts)
  ”chromium > SPEC-36: supports pen resizing and cancels lost gestures”.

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

Utveckling · del av användarflödet. En konflikt om behovsreferensen kräver en
ny granskning.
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

Utveckling · del av användarflödet. Blandade utfall för avstegen finns kvar
även om uppdateringen misslyckas.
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

Utveckling · del av användarflödet. Alla lyckade avsteg visas även om
uppdateringen efteråt misslyckas.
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

Utveckling · del av användarflödet. Nekad massborttagning lämnar hela urvalet
kvar utan delvis lyckat resultat.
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

### SPEC-41: kontrollera sparat avsteg efter förlorat svar

**Syfte:** Uppdatera öppna detaljer före upprepning av en osäker åtgärd.

**Användare:** `petra.specresp` med ett eget redigerbart kravunderlag.

**Förutsättningar:** Ett bibliotekskrav och ett lokalt krav utan aktiva
avsteg. Använd en testproxy som släpper igenom sparandet men tappar svaret.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Efter tappat svar visar ny inläsning den
sparade behovsreferensen på det lokala kravet.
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
  "reference": "Ett bibliotekskrav och ett lokalt krav utan aktiva avsteg. Använd en testproxy som släpper igenom sparandet men tappar svaret.",
  "outcomes": [
    "Inläsningen behåller valt avtal och uppdaterar dess avstegsuppgifter.",
    "Den gamla detaljen stängs så att nästa öppning läser aktuella uppgifter.",
    "Motiveringen och den sparade behovsreferensen visas efter respektive inläsning. Ingen ny ändring skickas av inläsningen.",
    "Om inläsningen misslyckas krävs fortfarande kontroll av sparat tillstånd."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-41: inspect committed library deviation after lost bulk response",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter tappat svar visar ny inläsning den sparade avstegsmotiveringen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/specifications/agreements.spec.ts",
      "title": "chromium > SPEC-41: inspect committed local deviation after lost bulk response",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter tappat svar visar ny inläsning den sparade avstegsmotiveringen."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Efter tappat svar visar ny inläsning den sparade
  avstegsmotiveringen.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-41: inspect committed library deviation after lost bulk
  response”.
- Utveckling · användarflöde. Efter tappat svar visar ny inläsning den sparade
  avstegsmotiveringen.
  [agreements.spec.ts](../../tests/integration/specifications/agreements.spec.ts)
  ”chromium > SPEC-41: inspect committed local deviation after lost bulk
  response”.

**Steg:**

1. Öppna kravets detalj och markera kravet.
2. Begär avsteg för det markerade kravet. Tappa svaret efter sparandet.
3. Kontrollera att resultatet är okänt och välj **Läs in sparat tillstånd**.
4. Öppna detaljen igen och kontrollera den sparade motiveringen.
5. Upprepa med den andra kravtypen.
6. Gör samma kontroll vid tilldelning av en behovsreferens till ett lokalt
   krav: tappa svaret, läs in och öppna detaljen igen.

**Förväntat resultat:**

- Inläsningen behåller valt avtal och uppdaterar dess avstegsuppgifter.
- Den gamla detaljen stängs så att nästa öppning läser aktuella uppgifter.
- Motiveringen och den sparade behovsreferensen visas efter respektive
  inläsning. Ingen ny ändring skickas av inläsningen.
- Om inläsningen misslyckas krävs fortfarande kontroll av sparat tillstånd.

<a id="spec-42"></a>

### SPEC-42: byt språk med två öppna flikar

**Syfte:** Följ båda flikarnas språk, aktuella post och filter genom två
språkbyten.

**Användare:** `ada.admin` i två flikar i samma webbläsare.

**Förutsättningar:** Öppna två flikar i samma webbläsarprofil. Använd kravet
INT0001 och underlaget med ID 920007.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · hela användarflödet. Båda flikarna byter till engelska och
tillbaka till svenska. Öppet krav, vald flik, områdesfilter och adressernas
parametrar och fragment finns kvar.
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
   i den andra fliken. Byt till engelska där och kontrollera båda flikarna.
3. Byt tillbaka till svenska i kravunderlaget och upprepa kontrollerna.
   Öppna sedan **Krav i underlaget** och läs det aktiva områdesfiltret.

**Förväntat resultat:**

- Båda flikarna följer språkvalet. I kravbiblioteket
  är `INT0001` utfällt och `?tab=library#detail` finns kvar. Kravunderlaget
  visar fliken för behovsreferenser med samma områdesparameter och fragment.
  I webbläsarens nätverkspanel innehåller anropet för underlagets krav
  (`items`) filtret `areaIds=920001` på båda språken. Under **Krav i underlaget**
  visas områdesfiltret `PWT-MANUAL Playwright manual cases`.

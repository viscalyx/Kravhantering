<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för dataskydd och personuppgifter

Förhandsgranska, exportera och radera personuppgifter och följ upp åtgärden i
loggen.

Anteckna commit, webbläsare och resultat för varje provad variant.

## Konfigurerade användare

Disa är dataskyddshandläggare. Ada har även Admin. Noah kan prova export av
sina egna uppgifter.
Se [testkonton och roller](./forberedelser.md#konfigurerade-användare).

## Allmän förberedelse

1. Följ [den gemensamma förberedelsen](./forberedelser.md#allmän-förberedelse).
2. Använd Disa för handläggning och ett separat testkonto för egen export.
   Använd tillfälliga personposter för verkställande och borttagning.
3. Efter provet, följ [anvisningarna för återställning](./forberedelser.md#efter-provet).

## Testfall

<a id="priv-01"></a>

### PRIV-01: egen personuppgiftsexport

**Syfte:** Hämta de personuppgifter som gäller det egna kontot.

**Användare:** `noah.noroles` för export av egna uppgifter.

**Förutsättningar:** Använd lokala testpersoner. Anteckna personens HSA-id så
att du kan jämföra målpersonen med exporten eller loggen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Egen export omfattar den inloggade användaren.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-01: self-service privacy page exports the signed-in user
without target override”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "title": "chromium > PRIV-01: self-service privacy page exports the signed-in user without target override",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Egen export omfattar den inloggade användaren."
  },
  "reference": "Använd lokala testpersoner. Anteckna personens HSA-id så att du kan jämföra målpersonen med exporten eller loggen.",
  "outcomes": [
    "Exporten innehåller den inloggade användarens uppgifter."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in och öppna `/sv/privacy`, exportera egna uppgifter.

**Förväntat resultat:**

- Exporten innehåller den inloggade användarens uppgifter.

<a id="priv-02"></a>

### PRIV-02: PrivacyOfficer förhandsgranskar med HSA-id

**Syfte:** Identifiera rätt person före export eller radering.

**Användare:** `disa.privacy` (dataskyddshandläggare).

**Förutsättningar:** Använd lokala testpersoner. Anteckna personens HSA-id så
att du kan jämföra målpersonen med exporten eller loggen.

**Kräver mänsklig observation:** Sök med personens HSA-id och jämför
identiteten i förhandsgranskningen med testpersonen innan du går vidare.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Sök med personens HSA-id och jämför identiteten i förhandsgranskningen med testpersonen innan du går vidare."
  },
  "reference": "Använd lokala testpersoner. Anteckna personens HSA-id så att du kan jämföra målpersonen med exporten eller loggen.",
  "outcomes": [
    "Förhandsgranskningen hittar rätt person via HSA-id."
  ],
  "gap": "Sök med personens HSA-id och jämför identiteten i förhandsgranskningen med testpersonen innan du går vidare.",
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/privacy/data-export.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Handläggaren ser den valda personens förhandsgranskning.",
      "caseId": "PRIV-03"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Handläggaren ser den valda personens
  förhandsgranskning.
  [data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
  ”chromium > PRIV-03: admin privacy preview can export JSON and PDF for the
  preview target”.

**Steg:**

1. Som `disa.privacy`, sök på `SE5560000001-linneab`.

**Förväntat resultat:**

- Förhandsgranskningen hittar rätt person via HSA-id.

<a id="priv-03"></a>

### PRIV-03: förhandsgranskat mål exporterar JSON och PDF

**Syfte:** Jämför målpersonen i förhandsgranskning, JSON och PDF.

**Användare:** `disa.privacy` (dataskyddshandläggare).

**Förutsättningar:** Använd lokala testpersoner. Anteckna personens HSA-id så
att du kan jämföra målpersonen med exporten eller loggen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Både PDF och JSON hämtas för personen i
förhandsgranskningen.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-03: admin privacy preview can export JSON and PDF for the
preview target”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Både PDF och JSON hämtas för personen i förhandsgranskningen.",
    "caseId": "PRIV-03"
  },
  "reference": "Använd lokala testpersoner. Anteckna personens HSA-id så att du kan jämföra målpersonen med exporten eller loggen.",
  "outcomes": [
    "JSON och PDF laddas ned och avser samma målperson."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Kör dataskyddsförhandsgranskning och exportera i båda formaten.

**Förväntat resultat:**

- JSON och PDF laddas ned och avser samma målperson.

<a id="priv-04"></a>

### PRIV-04: dubblettnamn söker enbart med HSA-id

**Syfte:** Håll isär två personer med samma visningsnamn.

**Användare:** `disa.privacy` (dataskyddshandläggare).

**Förutsättningar:** Använd lokala testpersoner. Anteckna personens HSA-id så
att du kan jämföra målpersonen med exporten eller loggen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Enbart personen med exakt valt HSA-id visas när
två personer har samma namn.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-04: duplicate names are previewed by exact HSA-id target
only”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "title": "chromium > PRIV-04: duplicate names are previewed by exact HSA-id target only",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Enbart personen med exakt valt HSA-id visas när två personer har samma namn."
  },
  "reference": "Använd lokala testpersoner. Anteckna personens HSA-id så att du kan jämföra målpersonen med exporten eller loggen.",
  "outcomes": [
    "Personerna blandas inte ihop trots samma namn."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Sök på `kalle.one` och `kalle.two` via HSA-id.

**Förväntat resultat:**

- Personerna blandas inte ihop trots samma namn.

<a id="priv-05"></a>

### PRIV-05: ersättningsperson med växlingsåtgärd

**Syfte:** Kontrollera att ändrade ersättningsuppgifter kräver ny granskning.

**Användare:** `disa.privacy` med rollen `PrivacyOfficer`.

**Förutsättningar:** Ett test-HSA-id har ett kravområde med ägaransvar. Använd
testdata som får byta ägare.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Växlingsåtgärden skickar uppgifterna om
ersättningspersonen.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-05: replacement-person action sends switch execution with
replacement data”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "title": "chromium > PRIV-05: replacement-person action sends switch execution with replacement data",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Växlingsåtgärden skickar uppgifterna om ersättningspersonen."
  },
  "reference": "Ett test-HSA-id har ett kravområde med ägaransvar. Använd testdata som får byta ägare.",
  "outcomes": [
    "Ny granskning krävs efter ändringen. Den granskade ersättaren och den nya e-postadressen används. Slutförd körning visas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna Admin Center > Dataskydd. Ange målpersonens HSA-id, ersättande HSA-id,
   namn, förnamn, efternamn och e-postadress. Välj **Förhandsgranska**.
2. Kontrollera ägarraden och åtgärden **Byt**. Ändra ersättarens e-postadress.
3. Kontrollera uppmaningen att uppdatera förhandsgranskningen och att
   **Kör radering** är inaktiverad.
4. Välj **Förhandsgranska** igen, granska uppgifterna och bekräfta körningen.

**Förväntat resultat:**

- Ny granskning krävs efter ändringen. Den granskade
  ersättaren och den nya e-postadressen används. Slutförd körning visas.

<a id="priv-06"></a>

### PRIV-06: anonymisera och hoppa över

**Syfte:** Granska och verkställa valda åtgärder tillsammans.

**Användare:** `disa.privacy` med rollen `PrivacyOfficer`.

**Förutsättningar:** Testpersonen förekommer i en kravversion och ett
förbättringsförslag som får anonymiseras.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Anonymisering och överhoppning kan utföras var för
sig från samma förhandsgranskning.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-06: anonymize and skip actions execute separately from one
preview”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "title": "chromium > PRIV-06: anonymize and skip actions execute separately from one preview",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Anonymisering och överhoppning kan utföras var för sig från samma förhandsgranskning."
  },
  "reference": "Testpersonen förekommer i en kravversion och ett förbättringsförslag som får anonymiseras.",
  "outcomes": [
    "Åtgärderna verkställs enligt granskningen. Antalen avser förhandsgranskningens förekomster, inte fysiskt raderade databasrader."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Förhandsgranska testpersonens HSA-id i Admin Center > Dataskydd.
2. Behåll **Anonymisera** för kravversionen och välj **Hoppa över** för
   förbättringsförslaget. Kontrollera att **Kör radering** är inaktiverad.
3. Välj **Förhandsgranska** igen. Kontrollera att de valda åtgärderna finns kvar.
4. Granska sammanfattningen och bekräfta körningen.

**Förväntat resultat:**

- Åtgärderna verkställs enligt granskningen. Antalen
  avser förhandsgranskningens förekomster, inte fysiskt raderade databasrader.

<a id="priv-07"></a>

### PRIV-07: gammal förhandsgranskning avvisas

**Syfte:** Avvisa ändrade poster eller värden utan att radera något.

**Användare:** `disa.privacy` med rollen `PrivacyOfficer` och en
testadministratör.

**Förutsättningar:** Isolerad testdata som får ändras. Administratören kan
ändra en berörd identitetsuppgift mellan förhandsgranskning och körning.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. En inaktuell förhandsgranskning ger ett fel och
valet går att ändra.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-07: stale privacy preview is rejected and keeps the preview
editable”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "title": "chromium > PRIV-07: stale privacy preview is rejected and keeps the preview editable",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "En inaktuell förhandsgranskning ger ett fel och valet går att ändra."
  },
  "reference": "Isolerad testdata som får ändras. Administratören kan ändra en berörd identitetsuppgift mellan förhandsgranskning och körning.",
  "outcomes": [
    "Den gamla granskningen avvisas utan ändringar från raderingen. En ny förhandsgranskning krävs även vid oförändrat antal och namn. Först efter uppdateringen kan de nya uppgifterna bekräftas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

Webbläsartestet simulerar konfliktresponsen. SQL-tester verifierar
postbyten med samma antal och namn, ändrade värden, konkurrerande skrivningar
och återställning vid senare fel.

**Steg:**

1. Förhandsgranska testpersonens HSA-id.
2. Låt administratören ändra ett berört visningsnamn eller ersätta en berörd
   medförfattartilldelning med en annan under samma paketnamn.
3. Försök köra och bekräfta den gamla förhandsgranskningen.
4. Kontrollera felmeddelandet och att **Kör radering** är inaktiverad.
5. Välj **Förhandsgranska** igen och granska de aktuella uppgifterna.

**Förväntat resultat:**

- Den gamla granskningen avvisas utan ändringar från
  raderingen. En ny förhandsgranskning krävs även vid oförändrat antal och namn.
  Först efter uppdateringen kan de nya uppgifterna bekräftas.

<a id="priv-08"></a>

### PRIV-08: dataskyddsverkställande skapar åtgärdslogg

**Syfte:** Spåra en genomförd dataskyddsåtgärd till rätt person och aktör.

**Användare:** `ada.admin` med både Admin och PrivacyOfficer.

**Förutsättningar:** Använd lokala testpersoner. Anteckna personens HSA-id så
att du kan jämföra målpersonen med exporten eller loggen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Den tillfälliga posten anonymiseras och åtgärden
registreras i loggen.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-08: privacy erasure anonymizes a disposable row and records
the action log”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "title": "chromium > PRIV-08: privacy erasure anonymizes a disposable row and records the action log",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Den tillfälliga posten anonymiseras och åtgärden registreras i loggen."
  },
  "reference": "Använd lokala testpersoner. Anteckna personens HSA-id så att du kan jämföra målpersonen med exporten eller loggen.",
  "outcomes": [
    "Loggen visar målperson, åtgärd och aktör."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Verkställ en tillåten dataskyddsåtgärd och öppna åtgärdsloggen.

**Förväntat resultat:**

- Loggen visar målperson, åtgärd och aktör.

<a id="priv-09"></a>

### PRIV-09: export för kravansvarsperson utan tilldelning

**Syfte:** Hitta ansvarspersonens egna uppgifter efter att tilldelningen
upphört.

**Användare:** `disa.privacy` (dataskyddshandläggare).

**Förutsättningar:** Använd lokala testpersoner. Anteckna personens HSA-id så
att du kan jämföra målpersonen med exporten eller loggen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Exporten innehåller uppgifterna för den valda
ansvarspersonen utan tilldelning.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-09: export includes the orphaned responsibility person target
only”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "title": "chromium > PRIV-09: export includes the orphaned responsibility person target only",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Exporten innehåller uppgifterna för den valda ansvarspersonen utan tilldelning."
  },
  "reference": "Använd lokala testpersoner. Anteckna personens HSA-id så att du kan jämföra målpersonen med exporten eller loggen.",
  "outcomes": [
    "Exporten innehåller lokal kravansvarsperson men inte otilldelade personer som inte matchar målet."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Förhandsgranska `SE5560000001-retentionorphan`.

**Förväntat resultat:**

- Exporten innehåller lokal kravansvarsperson men inte
  otilldelade personer som inte matchar målet.

<a id="priv-10"></a>

### PRIV-10: MCP-fingerprint i export och radering

**Syfte:** Granska vilka uppgifter från MCP som får följa med vid export och
radering.

**Användare:** `disa.privacy` (dataskyddshandläggare).

**Förutsättningar:** Använd lokala testpersoner. Anteckna personens HSA-id så
att du kan jämföra målpersonen med exporten eller loggen.

**Kräver mänsklig observation:** Jämför exporten med testposterna och
kontrollera vilka uppgifter som visas. Läs in uppgifterna på nytt efter
raderingen och kontrollera att båda posterna är borta.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Jämför exporten med testposterna och kontrollera vilka uppgifter som visas. Läs in uppgifterna på nytt efter raderingen och kontrollera att båda posterna är borta."
  },
  "reference": "Använd lokala testpersoner. Anteckna personens HSA-id så att du kan jämföra målpersonen med exporten eller loggen.",
  "outcomes": [
    "Exporten visar endast säker metadata. De två tillfälliga posterna tas bort."
  ],
  "gap": "Jämför exporten med testposterna och kontrollera vilka uppgifter som visas. Läs in uppgifterna på nytt efter raderingen och kontrollera att båda posterna är borta.",
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/privacy/data-export.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Med styrda tjänstesvar visar gränssnittet rätt poster och skickar valet för export och radering.",
      "caseId": "PRIV-13"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Med styrda tjänstesvar visar gränssnittet rätt
  poster och skickar valet för export och radering.
  [data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
  ”chromium > PRIV-13: fingerprint-owned transient state exports safely and
  deletes”.

**Steg:**

1. Skapa en MCP-importvalidering som en testprincipal men kör den inte.
2. Som `PrivacyOfficer`, förhandsgranska samma HSA-id.
3. Verifiera träffar för valideringssession och anropsgränspost utan rå token,
   importnyttolast, valideringsresultat, destinationsnamn eller rad-id:n.
4. Exportera JSON och kontrollera att endast säker metadata visas.
5. Kör rekommenderad radering och kontrollera att båda posterna raderas.

**Förväntat resultat:**

- Exporten visar endast säker metadata. De två tillfälliga posterna tas bort.

<a id="priv-11"></a>

### PRIV-11: begränsad personuppgiftsexport avvisas utan delfil

**Syfte:** Prova hur en överskriden gräns påverkar nedladdningen.

**Användare:** `noah.noroles` för export av egna uppgifter.

**Förutsättningar:** Använd lokala testpersoner. Anteckna personens HSA-id så
att du kan jämföra målpersonen med exporten eller loggen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Överskriden exportgräns ger ett fel utan att en
ofullständig fil hämtas.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-11: bounded self-service export rejects overflow without a
partial download”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "title": "chromium > PRIV-11: bounded self-service export rejects overflow without a partial download",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Överskriden exportgräns ger ett fel utan att en ofullständig fil hämtas."
  },
  "reference": "Använd lokala testpersoner. Anteckna personens HSA-id så att du kan jämföra målpersonen med exporten eller loggen.",
  "outcomes": [
    "Ingen delfil laddas ned. En lokaliserad feldialog visar att personuppgiftsexporten överskrider postgränsen och låter användaren stänga dialogen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna den egna personuppgiftsexporten med en testmiljö där det matchande
   antalet dataposter överstiger den konfigurerade exportgränsen.
1. Välj `Exportera JSON`.

**Förväntat resultat:**

- Ingen delfil laddas ned. En lokaliserad feldialog visar
  att personuppgiftsexporten överskrider postgränsen och låter användaren stänga
  dialogen.

<a id="priv-12"></a>

### PRIV-12: mättad strukturerad exportkapacitet kan återförsökas

**Syfte:** Slutför exporten efter att kapacitet har blivit tillgänglig igen.

**Användare:** `noah.noroles` för export av egna uppgifter.

**Förutsättningar:** Använd lokala testpersoner. Anteckna personens HSA-id så
att du kan jämföra målpersonen med exporten eller loggen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. När exportkapaciteten är upptagen kan användaren
försöka igen.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-12: saturated structured-export capacity can be retried”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "title": "chromium > PRIV-12: saturated structured-export capacity can be retried",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "När exportkapaciteten är upptagen kan användaren försöka igen."
  },
  "reference": "Använd lokala testpersoner. Anteckna personens HSA-id så att du kan jämföra målpersonen med exporten eller loggen.",
  "outcomes": [
    "Ingen delfil laddas ned från det avvisade försöket. En lokaliserad feldialog visar att exportkapaciteten är upptagen utan intern feltext. Återförsöksknappen aktiveras efter den säkra väntetiden och det nya försöket kan slutföras."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Håll den delade kapaciteten för CSV- och JSON-exporter mättad i testmiljön.
1. Öppna den egna personuppgiftsexporten och välj `Exportera JSON`.
1. Vänta tills den angivna återförsökstiden har gått ut och välj `Försök igen`
   när kapacitet finns.

**Förväntat resultat:**

- Ingen delfil laddas ned från det avvisade försöket. En
  lokaliserad feldialog visar att exportkapaciteten är upptagen utan intern
  feltext. Återförsöksknappen aktiveras efter den säkra väntetiden och det nya
  försöket kan slutföras.

<a id="priv-13"></a>

### PRIV-13: HSA-verifieringskvot i export och radering

**Syfte:** Följ en testpersons verifieringskvot från förhandsgranskning till
radering.

**Användare:** `disa.privacy` (dataskyddshandläggare).

**Förutsättningar:** Använd lokala testpersoner. Anteckna personens HSA-id så
att du kan jämföra målpersonen med exporten eller loggen.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Med styrda tjänstesvar visar gränssnittet rätt
poster och skickar valet för export och radering.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
”chromium > PRIV-13: fingerprint-owned transient state exports safely and
deletes”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Med styrda tjänstesvar visar gränssnittet rätt poster och skickar valet för export och radering.",
    "caseId": "PRIV-13"
  },
  "reference": "Använd lokala testpersoner. Anteckna personens HSA-id så att du kan jämföra målpersonen med exporten eller loggen.",
  "outcomes": [
    "Exporten innehåller kvotens uppgifter utan fingeravtryck eller rad-ID. Efter radering är kvotposterna borta."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Skapa en tillfällig HSA-verifieringskvot där testpersonen är aktör eller mål.
2. Som `PrivacyOfficer`, förhandsgranska samma HSA-id.
3. Exportera JSON och kontrollera att endast kvottyp, antal anrop,
   fönsterstart och sluttid visas, utan fingeravtryck eller rad-id.
4. Kör rekommenderad radering och kontrollera att de matchande kvotraderna
   raderas.

**Förväntat resultat:**

- Exporten innehåller kvotens uppgifter utan fingeravtryck eller rad-ID.
  Efter radering är kvotposterna borta.

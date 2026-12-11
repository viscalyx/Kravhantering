<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för dataskydd och personuppgifter

Förhandsgranska, exportera och radera personuppgifter, följ upp åtgärden i
loggen och läs informationen om kakan för inloggningsdiagnostik.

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

<a id="priv-14"></a>

### PRIV-14: läs om kakan för inloggningsdiagnostik

**Syfte:** Hitta informationen om kakan och kontrollera att svenska och
engelska beskriver samma hantering.

**Användare:** En inloggad användare, till exempel `ada.admin`.

**Förutsättningar:** Öppna kravbiblioteket på svenska.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Användarmenyn leder till informationen på båda
språken.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts),
PRIV-14.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "caseId": "PRIV-14"
  },
  "reference": "En inloggad användare öppnar kravbiblioteket på svenska och jämför sedan informationen på båda språken.",
  "outcomes": [
    "Mina personuppgifter visar kakans namn och egenskaper, syfte, giltighetstid och hur användaren kan ta bort den. Båda språken skiljer webbläsarkakan från de tillfälliga serverposterna.",
    "Hjälp på svenska och engelska hänvisar till avsnittet som förklarar hur kakan kan tas bort i webbläsaren."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna användarmenyn och välj **Mina personuppgifter**.
2. Läs avsnittet **Kaka för inloggningsdiagnostik**.
3. Öppna **Hjälp** och läs **Kaka för inloggningsdiagnostik** i dialogen.
   Stäng den.
4. Välj **Byt språk** och läs **Login diagnostics cookie** på samma sida.
5. Öppna **Help** och läs **Login diagnostics cookie** i dialogen.

**Förväntat resultat:**

- Informationen anger att Kravhantering sätter förstapartskakan för
  driftfelsökning när övervakningen är aktiverad. Den förklarar kopplingen
  mellan inloggningen och det första åtkomstbeskedet.
- Båda språken anger `__Host-kravhantering_session_login_access` för säkra
  HTTPS-byggen och `kravhantering_session_login_access` för HTTP-utveckling.
  Informationen anger namnregeln för egna sessionskakor, egenskaperna
  `HttpOnly`, `SameSite=Lax` och `Path=/`, att kakan bara gäller för
  applikationens värdnamn och att säkra byggen sätter `Secure`.
- Kakan kan finnas kvar i upp till fem minuter, även när webbläsaren stängs.
  Endast en ny övervakad inloggning ersätter kakan. Vid behov kan användaren
  ta bort den i webbläsaren utan att logga ut. Serverposterna har en egen
  rensningstid.
- Hjälpen på båda språken hänvisar till avsnittet som visar hur användaren
  kan ta bort kakan i webbläsaren.

<a id="priv-02"></a>

### PRIV-02: förhandsgranska personuppgifter med HSA-id

**Syfte:** Kontrollera att dataskyddshandläggaren får upp den sökta testpersonens
uppgifter i förhandsgranskningen.

**Användare:** `disa.privacy` (dataskyddshandläggare).

**Förutsättningar:** Använd testpersonen Linnéa Bergström med HSA-id
`SE5560000001-linneab`.

**Automatiskt motsvarande test (integration eller webbläsare):**

Dataskyddshandläggaren ser rätt person i förhandsgranskningen av HSA-id.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts),
PRIV-02.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "caseId": "PRIV-02",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Dataskyddshandläggaren ser rätt person i förhandsgranskningen av HSA-id."
  },
  "reference": "Använd testpersonen Linnéa Bergström med HSA-id `SE5560000001-linneab`.",
  "outcomes": [
    "Förhandsgranskningen visar Linnéa Bergström."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Dataskydd** i Admincenter.
2. Skriv `SE5560000001-linneab` i **HSA-id att söka efter** och välj
   **Förhandsgranska**.
3. Läs namnet i resultatet.

**Förväntat resultat:**

- Förhandsgranskningen visar Linnéa Bergström.

<a id="priv-03"></a>

### PRIV-03: förhandsgranskat mål exporterar JSON och PDF

**Syfte:** Jämför målpersonen i förhandsgranskning, JSON och PDF.

**Användare:** `disa.privacy` (dataskyddshandläggare).

**Förutsättningar:** Använd en kravansvarsperson med uppdrag som både
kravområdesansvarig och kravpaketsansvarig. Anteckna personens HSA-id.

**Separat förberedelse:** Använd en lokal testproxy för att hålla tillbaka
svaret på det första POST-anropet till `/api/privacy/data-subject-export`.
Släpp igenom svaret efter kontrollen av vänteläget och ta sedan bort
fördröjningen.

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
  "reference": "Använd en kravansvarsperson med båda uppdragen. Håll tillbaka det första exportsvaret tillfälligt.",
  "outcomes": [
    "Dialogen visar att JSON-export förbereds och Avbryt har fokus. PDF-exporten är inaktiverad tills JSON-exporten är klar.",
    "JSON och PDF laddas ned och avser samma målperson. PDF-filen visar Kravområdesansvarig och Kravpaketsansvarig under Aktiva uppdrag."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Kör dataskyddsförhandsgranskningen och aktivera **Exportera JSON**
   med Enter.
2. Kontrollera att dialogen visar **Förbereder JSON-export …**, att
   **Avbryt** har fokus och att **Exportera PDF** är inaktiverad.
   Släpp igenom svaret.
3. Välj **Exportera PDF** när JSON-exporten är klar. Öppna PDF-filen och
   läs rubrikerna under **Aktiva uppdrag**.

**Förväntat resultat:**

- JSON och PDF laddas ned och avser samma målperson. PDF-filen visar
  **Kravområdesansvarig** och **Kravpaketsansvarig** under **Aktiva uppdrag**.
- PDF-exporten blir tillgänglig när JSON-exporten är klar.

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

**Förutsättningar:** Använd ett kravområde där testpersonens uppdrag som
kravområdesansvarig får lämnas över.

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
  "reference": "Använd ett kravområde där testpersonens uppdrag som kravområdesansvarig får lämnas över.",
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
2. Kontrollera raden för kravområdesansvarig och åtgärden **Byt**. Ändra
   ersättarens e-postadress.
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

**Förutsättningar:** Använd den lokala testdatabasen med de förberedda
testpersonerna `SE5560000001-retentionorphan` och
`SE5560000001-retentionfresh`. Båda är lokalt lagrade kravansvarspersoner
utan tilldelning.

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
  "reference": "Prova med den lokalt lagrade kravansvarspersonen retentionorphan. Använd retentionfresh som jämförelse för en annan person utan tilldelning.",
  "outcomes": [
    "Förhandsgranskningen visar kravansvarspersonens identitet. JSON-filen har samma målperson som förhandsgranskningen. Källan för lokalt lagrade kravansvarspersoner innehåller målpersonens HSA-id och saknar den andra testpersonens HSA-id."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Dataskydd** i Admincenter. Skriv
   `SE5560000001-retentionorphan` i **HSA-id att söka efter** och välj
   **Förhandsgranska**.
2. Kontrollera att raden **Kravansvarspersoner** visar fältet **Identitet**.
   Välj **Exportera JSON** och öppna filen som laddas ned.
3. Jämför `subject.hsaId` med det HSA-id du sökte efter. Hitta källan
   `requirement_responsibility_people.identity` i `sources` och läs
   HSA-id i dess poster. Sök efter `SE5560000001-retentionfresh` i filen.

**Förväntat resultat:**

- Målpersonens HSA-id finns både i `subject.hsaId` och bland källans
  poster. Källan innehåller bara uppgifter om målpersonen. Den andra
  testpersonens HSA-id saknas i filen.

<a id="priv-10"></a>

### PRIV-10: exportera och radera tillfälliga MCP-poster

**Syfte:** Kontrollera vilka uppgifter exporten lämnar ut om en valideringssession
och dess anropsgräns. Kontrollera också att båda posterna går att radera.

**Användare:** `disa.privacy` (dataskyddshandläggare). Använd den lokala
MCP-tjänstens testidentitet för att förbereda posterna.

**Förutsättningar:** Skapa en valideringssession med en syntetisk kravtext genom
steg 1–3 i [MCP-02](./robusthet.md#mcp-02). Lämna sessionen kvar utan
att köra importen. Använd tjänstens HSA-id i samma lokala testmiljö.

**Automatiskt motsvarande test (integration eller webbläsare):**

Dataskyddshandläggaren laddar ned säker metadata och tar bort båda de
tillfälliga MCP-posterna.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts),
PRIV-10.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/privacy/data-export.spec.ts",
    "caseId": "PRIV-10",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Dataskyddshandläggaren laddar ned säker metadata och tar bort båda de tillfälliga MCP-posterna."
  },
  "reference": "Skapa en valideringssession med en syntetisk kravtext genom steg 1–3 i [MCP-02](./robusthet.md#mcp-02). Lämna sessionen kvar utan att köra importen. Använd tjänstens HSA-id i samma lokala testmiljö.",
  "outcomes": [
    "Exporten visar måltyp, reserverade byte och tidpunkter för valideringssessionen. För anropsgränsen visas antalet valideringar samt när tidsfönstret börjar och upphör.",
    "Valideringstoken, importinnehållet, valideringsresultatet, målets namn, fingeravtrycket och rad-id visas varken i förhandsgranskningen eller i exporten.",
    "Förhandsgranskningen saknar båda MCP-posterna efter raderingen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Dataskydd** i Admincenter som Disa och sök på MCP-tjänstens
   HSA-id i **HSA-id att söka efter**.
2. Välj **Förhandsgranska**. Kontrollera att **Valideringssessioner för
   MCP-import** och **Anropsgränser för MCP-valideringssessioner** visas.
3. Välj **Exportera JSON** och öppna den hämtade filen.
4. Låt de föreslagna valen stå kvar. Välj **Kör radering** och bekräfta.
   Välj **Förhandsgranska** på nytt för samma HSA-id.

**Förväntat resultat:**

- Exporten visar måltyp, reserverade byte och tidpunkter för
  valideringssessionen. För anropsgränsen visas antalet valideringar
  samt när tidsfönstret börjar och upphör.
- Valideringstoken, importinnehållet, valideringsresultatet, målets
  namn, fingeravtrycket och rad-id visas varken i förhandsgranskningen
  eller i exporten.
- Förhandsgranskningen saknar båda MCP-posterna efter raderingen.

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

**Förutsättningar:** Använd en ny lokal testdatabas enligt
[allmän förberedelse](./forberedelser.md#allmän-förberedelse).
Demodata innehåller en HSA-verifieringskvot för
`SE5560000001-linneab`. Behåll testpersonens övriga uppgifter.

**Automatiskt motsvarande test (integration eller webbläsare):**

Dataskyddshandläggaren exporterar kvotens uppgifter och kontrollerar att
kvotposten är borta efter raderingen.
[data-export.spec.ts](../../tests/integration/privacy/data-export.spec.ts)
PRIV-13.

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
    "purpose": "Dataskyddshandläggaren exporterar kvotens uppgifter och kontrollerar att kvotposten är borta efter raderingen.",
    "caseId": "PRIV-13"
  },
  "reference": "Använd en ny lokal testdatabas med den förberedda verifieringskvoten för SE5560000001-linneab. Behåll testpersonens övriga uppgifter.",
  "outcomes": [
    "Exporten innehåller kvotens uppgifter utan fingeravtryck eller rad-ID. Efter radering är kvotposterna borta."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Dataskydd** i Admincenter som Disa. Sök på
   `SE5560000001-linneab` och välj **Förhandsgranska**.
2. Kontrollera att **HSA-verifieringskvoter** finns med i resultatet.
3. Välj **Exportera JSON**. Öppna filen och kontrollera vilka uppgifter som
   visas om verifieringskvoten.
4. Välj **Ta bort** för **HSA-verifieringskvoter** och **Hoppa över** för
   övriga valbara poster. Välj **Kör radering** och bekräfta.
5. Välj **Förhandsgranska** på nytt för samma HSA-id.

**Förväntat resultat:**

- Exporten visar kvottyp, antal anrop och när tidsfönstret börjar och
  upphör. Fingeravtryck och rad-id visas inte.
- Förhandsgranskningen saknar posten för HSA-verifieringskvoten efter
  raderingen.

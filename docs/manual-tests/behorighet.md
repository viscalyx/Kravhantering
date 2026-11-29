<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Manuella testfall för autentisering och behörighet

Prova inloggning, utloggning och vad varje roll eller tilldelning får läsa och
ändra.

Anteckna commit, webbläsare och resultat för varje provad variant.

## Konfigurerade användare

Välj den testperson som anges i fallet. En global roll och ett uppdrag på ett
enskilt objekt ger olika behörigheter.
Se [testkonton och roller](./forberedelser.md#konfigurerade-användare).

## Allmän förberedelse

1. Följ [den gemensamma förberedelsen](./forberedelser.md#allmän-förberedelse).
2. Använd kontot som anges i fallet. Ge varje person en egen webbläsarprofil
   när flera personer ska arbeta samtidigt.
3. Efter provet, följ [anvisningarna för återställning](./forberedelser.md#efter-provet).

## Testfall

<a id="auth-01"></a>

### AUTH-01: logga in via Keycloak

**Syfte:** Bekräfta att verklig OIDC-redirect och session fungerar.

**Användare:** `ada.admin`.

**Förutsättningar:** Ha en utloggad webbläsarprofil tillgänglig. Starta den
lokala inloggningstjänsten enligt områdets förberedelser.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · användarflöde. Inloggningen sätter sessionskakan som
gäller för den produktionslika miljön.
[login.spec.ts](../../tests/integration/authentication/login.spec.ts)
”chromium > login flow > AUTH-01: signs in with the effective cookies and
clears the session on logout”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/login.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Inloggningen sätter sessionskakan som gäller för den produktionslika miljön.",
    "caseId": "AUTH-01"
  },
  "reference": "Ha en utloggad webbläsarprofil tillgänglig. Starta den lokala inloggningstjänsten enligt områdets förberedelser.",
  "outcomes": [
    "Kravbiblioteket visas och användarmenyn visar Admin-behörighet. I HTTP-utveckling används `kravhantering_session` eller ett giltigt eget namn. I säkra byggen används `__Host-` för både sessionen och inloggningsläget; inloggningsläget förbrukas när inloggningen slutförs. Kontrollera även ett eget konfigurerat namn."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna `/sv/requirements` i en utloggad webbläsarsession.
1. Följ omdirigeringen till Keycloak.
1. Logga in som `ada.admin`.
1. Kontrollera användarmenyn i applikationen.

**Förväntat resultat:**

- Kravbiblioteket visas och användarmenyn visar
  Admin-behörighet. I HTTP-utveckling används `kravhantering_session` eller
  ett giltigt eget namn. I säkra byggen används `__Host-` för både sessionen
  och inloggningsläget; inloggningsläget förbrukas när inloggningen slutförs.
  Kontrollera även ett eget konfigurerat namn.

För namnbyte i en pågående eller tidigare session, följ [AUTH-19](#auth-19).
För inloggning från mobilmenyn, följ [AUTH-18](#auth-18).

<a id="auth-02"></a>

### AUTH-02: logga ut och kräv inloggning på skyddade sidor

**Syfte:** Säkerställa att utloggning tar bort åtkomst till skyddade vyer.

**Användare:** `ada.admin`.

**Förutsättningar:** Ha en inloggad administratörssession och öppna det
svenska Admincenter.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · användarflöde. Efter utloggning från Admincenter kräver
skyddade sidor ny inloggning.
[security.spec.ts](../../tests/integration/authentication/security.spec.ts)
”chromium > signed-in auth boundary > AUTH-02: logout from Admincenter removes
access before reopening protected pages”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/security.spec.ts",
    "title": "chromium > signed-in auth boundary > AUTH-02: logout from Admincenter removes access before reopening protected pages",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Efter utloggning från Admincenter kräver skyddade sidor ny inloggning."
  },
  "reference": "Ha en inloggad administratörssession och öppna det svenska Admincenter.",
  "outcomes": [
    "Popupen förblir öppen medan pekaren förs till den. Logga ut tar bort sessionen och kravbiblioteket kräver ny inloggning."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/login.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Utloggningen tar bort den giltiga sessionen.",
      "caseId": "AUTH-01"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · användarflöde. Utloggningen tar bort den giltiga
  sessionen.
  [login.spec.ts](../../tests/integration/authentication/login.spec.ts)
  ”chromium > login flow > AUTH-01: signs in with the effective cookies and
  clears the session on logout”.
**Steg:**

1. För pekaren över användarmenyn tills **Kontouppgifter** öppnas. För sedan
   pekaren över mellanrummet till popupen och välj **Logga ut**.
2. Öppna kravbiblioteket på nytt i samma webbläsarprofil. Kontrollera om
   innehållet går att läsa.

**Förväntat resultat:**

- Popupen förblir öppen medan pekaren förs till den. Logga ut tar bort
  sessionen och kravbiblioteket kräver ny inloggning.

För direktöppning av vanliga adresser och adresser med punkt som utloggad,
följ [AUTH-20](#auth-20). För den säkra sessionskakans livscykel, följ
[AUTH-01](#auth-01).

<a id="auth-03"></a>

### AUTH-03: anonym API-begäran ger JSON 401

**Syfte:** Kontrollera hur en skyddad tjänst och sessionskontrollen svarar för
en anonym besökare.

**Användare:** Ingen inloggad användare.

**Förutsättningar:** Ha en utloggad webbläsarprofil tillgänglig. Starta den
lokala inloggningstjänsten enligt områdets förberedelser.

**Kräver mänsklig observation:** Jämför HTTP-status och innehåll för en
skyddad resurs och sessionskontrollen när du är utloggad.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Jämför HTTP-status och innehåll för en skyddad resurs och sessionskontrollen när du är utloggad."
  },
  "reference": "Ha en utloggad webbläsarprofil tillgänglig. Starta den lokala inloggningstjänsten enligt områdets förberedelser.",
  "outcomes": [
    "`/api/auth/me` svarar HTTP 200 med `{\"authenticated\":false}`. Det skyddade anropet svarar HTTP 401 i JSON."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "title": "chromium > signed-out auth boundary > AUTH-03: protected API requests return 401 JSON while auth/me stays a safe anonymous probe",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Skyddade anrop ger 401 i JSON. Sessionskontrollen lämnar bara uppgift om anonym status."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · API-kontroll. Skyddade anrop ger 401 i JSON.
  Sessionskontrollen lämnar bara uppgift om anonym status.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-out auth boundary > AUTH-03: protected API requests
  return 401 JSON while auth/me stays a safe anonymous probe”.
**Steg:**

1. Logga ut ur applikationen.
2. Kör `scripts/dev-curl.sh /api/auth/me -i -H 'Cookie:'`. Läs statuskoden och
   innehållet.
3. Kör `scripts/dev-curl.sh /api/requirements -i -H 'Cookie:'`. Läs
   statuskoden och innehållet.

**Förväntat resultat:**

- `/api/auth/me` svarar HTTP 200 med `{"authenticated":false}`. Det skyddade
  anropet svarar HTTP 401 i JSON.

För resurser som besökaren kan nå före inloggning, följ [AUTH-22](#auth-22).

<a id="auth-04"></a>

### AUTH-04: sessionsprojektion döljer råa tokenvärden

**Syfte:** Kontrollera att `/api/auth/me` bara visar säkra sessionsfält.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Kräver mänsklig observation:** Granska sessionssvaret i nätverkspanelen och
jämför vilka fält som visas med testets förväntade uppgifter.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Granska sessionssvaret i nätverkspanelen och jämför vilka fält som visas med testets förväntade uppgifter."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Svaret visar autentisering, HSA-id och roller men inte råa access-, refresh- eller id-tokenvärden."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "title": "chromium > signed-in auth boundary > AUTH-04: auth/me returns only the safe session projection",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Sessionssvaret innehåller bara de uppgifter som får lämnas ut."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · API-kontroll. Sessionssvaret innehåller bara de
  uppgifter som får lämnas ut.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-in auth boundary > AUTH-04: auth/me returns only the safe
  session projection”.

**Steg:**

1. Logga in som `ada.admin`.
1. Kör `DEV_LOGIN_USER=ada.admin scripts/dev-curl.sh /api/auth/me`.
1. Kontrollera svarets fält.

**Förväntat resultat:**

- Svaret visar autentisering, HSA-id och roller men inte
  råa access-, refresh- eller id-tokenvärden.

<a id="auth-05"></a>

### AUTH-05: öppna Admincenter från navigationen på dator och mobil

**Syfte:** Kontrollera att administratören kan öppna Taxonomi och Statusar och
arbetsflöden från navigationen i både dator- och mobilvy.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Inställningslänken i navigationen öppnar svenska
Admincenter. Navigeringen provas på dator och i mobilvy.
[entrypoint.spec.ts](../../tests/integration/admin/entrypoint.spec.ts)
”chromium > AUTH-05: opens the Swedish Admin Center from desktop and mobile
navigation”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/entrypoint.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Inställningslänken i navigationen öppnar svenska Admincenter. Navigeringen provas på dator och i mobilvy.",
    "caseId": "AUTH-05"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Inställningslänken öppnar det svenska Admincenter. **Taxonomi** visar kravområden och **Statusar och arbetsflöden** visar kravversionsstatusar."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna kravbiblioteket på svenska i en bred webbläsare. Välj
   **Inställningar** i navigationen.
2. Välj **Taxonomi** och därefter **Statusar och arbetsflöden**. Läs vad
   respektive flik innehåller.
3. Gör om från kravbiblioteket vid en bredd kring 375 pixlar. Välj först
   **Öppna meny**.

**Förväntat resultat:**

- Inställningslänken öppnar det svenska Admincenter. **Taxonomi** visar
  kravområden och **Statusar och arbetsflöden** visar kravversionsstatusar.

För direktöppning av Admincenter på svenska och engelska, följ
[AUTH-14](#auth-14).

<a id="auth-06"></a>

### AUTH-06: Admin utan dataskyddsroll kan inte använda dataskyddsflikar

**Syfte:** Kontrollera att `Admin` inte automatiskt ger dataskyddsbehörighet.

**Användare:** `only.admin`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Administrationsflikarna visas för kontot med
enbart Admin. Dataskyddsflikarna är dolda.
[08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
”chromium > Admin Center tab permissions for Admin-only users > AUTH-06: shows
Admin tabs while PrivacyOfficer-only tabs stay hidden”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/08-admin.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Administrationsflikarna visas för kontot med enbart Admin. Dataskyddsflikarna är dolda.",
    "caseId": "AUTH-06"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "En direktlänk till Dataskydd öppnar **Kolumner** och sidan förklarar att behörighet till den begärda fliken saknas. **Arkivering** och **Dataskydd** är dolda. Identitet, Behörighetsöversyn och Åtgärdslogg kan öppnas."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Kontot med enbart Admin kan administrera men saknar dataskyddshandläggarens och granskarens befogenheter.",
      "caseId": "AUTHZ-08"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · API-kontroll. Kontot med enbart Admin kan administrera men
  saknar dataskyddshandläggarens och granskarens befogenheter.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08: Admin keeps admin powers without PrivacyOfficer or
  Reviewer powers”.

**Steg:**

1. Öppna `/sv/admin?tab=privacy` som Only. Notera vilken flik som visas och
   läs meddelandet.
2. Kontrollera vilka flikar som finns. Välj **Identitet**,
   **Behörighetsöversyn** och **Åtgärdslogg** i tur och ordning.

**Förväntat resultat:**

- En direktlänk till Dataskydd öppnar **Kolumner** och sidan förklarar att
  behörighet till den begärda fliken saknas. **Arkivering** och **Dataskydd**
  är dolda. Identitet, Behörighetsöversyn och Åtgärdslogg kan öppnas.

För den synliga flikradens utformning, följ [AUTH-16](#auth-16).

<a id="auth-07"></a>

### AUTH-07: Dataskyddshandläggare utan Adminbehörighet

**Syfte:** Kontrollera att `PrivacyOfficer` inte ger Adminbehörighet.

**Användare:** `disa.privacy`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Dataskyddsflikarna visas för handläggaren. Flikar
som kräver Admin är dolda.
[10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
”chromium > Admin Center tab permissions for PrivacyOfficer users > AUTH-07:
shows privacy tabs while Admin-only tabs stay hidden”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Dataskyddsflikarna visas för handläggaren. Flikar som kräver Admin är dolda.",
    "caseId": "AUTH-07"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "En direktlänk till Åtgärdslogg öppnar **Behörighetsöversyn** och sidan förklarar att behörighet till den begärda fliken saknas. Arkivering och Dataskydd visas. Flikar som kräver Admin är dolda."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Dataskyddshandläggaren når dataskydd och åtkomstöversyn. Åtgärdsloggen är skyddad.",
      "caseId": "AUTHZ-10"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · API-kontroll. Dataskyddshandläggaren når dataskydd och
  åtkomstöversyn. Åtgärdsloggen är skyddad.
  [10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
  ”chromium > AUTHZ-10: PrivacyOfficer users can use privacy and access review
  without action log”.

**Steg:**

1. Öppna `/sv/admin?tab=actionAuditLog` som Disa. Notera vilken flik som visas
   och läs meddelandet.
2. Kontrollera att **Arkivering** och **Dataskydd** visas. Leta efter
   **Kolumner**, **Identitet** och **Åtgärdslogg**.

**Förväntat resultat:**

- En direktlänk till Åtgärdslogg öppnar **Behörighetsöversyn** och sidan
  förklarar att behörighet till den begärda fliken saknas. Arkivering och
  Dataskydd visas. Flikar som kräver Admin är dolda.

För själva förhandsgranskningen och exporten av personuppgifter, följ
[AUTHZ-14](#authz-14).

<a id="auth-08"></a>

### AUTH-08: användare utan roll nekas privilegierat arbete

**Syfte:** Kontrollera negativ behörighet för användare utan global roll eller
ansvarstilldelning.

**Användare:** `noah.noroles`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. En användare utan global roll nekas tillträde till
Admincenter.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > forbidden requirement specification surface > AUTH-08: denies
Admin Center to users without global roles”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "En användare utan global roll nekas tillträde till Admincenter.",
    "caseId": "AUTH-08"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Länken till Admincenter visas inte. Direktlänken visar ett tydligt meddelande om att behörighet saknas, utan Admincenter-flikar eller data. API:erna svarar 403 för privilegierade åtgärder."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som `noah.noroles`.
1. Öppna `/sv/admin`.
1. Öppna `/sv/specifications/` eller `/sv/specifications/AUTHZ-SPEC-2026`.
1. Försök nå API:er för Admin, AI-generering och ändring av kravunderlag med
   `scripts/dev-curl.sh`.

**Förväntat resultat:**

- Länken till Admincenter visas inte. Direktlänken visar
  ett tydligt meddelande om att behörighet saknas, utan Admincenter-flikar eller
  data. API:erna svarar 403 för privilegierade åtgärder.

<a id="auth-09"></a>

### AUTH-09: felaktig auth-callback visar webbläsarfel

**Syfte:** Säkerställa att trasig callback inte skapar en halv session.

**Användare:** Ingen särskild.

**Förutsättningar:** Ha en utloggad webbläsarprofil tillgänglig. Starta den
lokala inloggningstjänsten enligt områdets förberedelser.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · användarflöde. Felaktigt inloggningssvar ger ett fel
och de skyddade sidorna förblir stängda.
[security.spec.ts](../../tests/integration/authentication/security.spec.ts)
”chromium > signed-out auth boundary > AUTH-09: invalid auth callback shows an
error and leaves protected routes signed out”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/security.spec.ts",
    "title": "chromium > signed-out auth boundary > AUTH-09: invalid auth callback shows an error and leaves protected routes signed out",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Felaktigt inloggningssvar ger ett fel och de skyddade sidorna förblir stängda."
  },
  "reference": "Ha en utloggad webbläsarprofil tillgänglig. Starta den lokala inloggningstjänsten enligt områdets förberedelser.",
  "outcomes": [
    "Callback-sidan visar ett tydligt fel och användaren måste logga in på nytt."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna auth-callback med saknade eller felaktiga parametrar.
1. Kontrollera sidan som visas.
1. Öppna `/sv/requirements` efteråt.

**Förväntat resultat:**

- Callback-sidan visar ett tydligt fel och användaren måste
  logga in på nytt.

För en inloggning som avbrutits vid byte av kakans namn, följ
[AUTH-19](#auth-19).

<a id="auth-10"></a>

### AUTH-10: behörighetsmatris för ansvarstilldelningar

**Syfte:** Köra en riktad manuell kontroll mot behörighetsmatrisens viktigaste
positiva och negativa gränser.

**Användare:** Alla roll- och ansvarspersoner i
[kontolistan](./forberedelser.md#konfigurerade-användare).

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Kräver mänsklig observation:** Jämför vad varje testkonto kan läsa och ändra
med det egna uppdraget. Prova tillåtna och nekade åtgärder i både gränssnitt
och API där båda vägarna finns.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Jämför vad varje testkonto kan läsa och ändra med det egna uppdraget. Prova tillåtna och nekade åtgärder i både gränssnitt och API där båda vägarna finns."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Varje fas visar att användaren bara får göra det som rollen eller ansvarstilldelningen uttryckligen medger. Otillåtna åtgärder på kravets detaljsida saknas eller är inaktiva redan i UI:t, och API:t nekar samma åtgärd där API-kontroll finns."
  ],
  "gap": "Jämför vad varje testkonto kan läsa och ändra med det egna uppdraget. Prova tillåtna och nekade åtgärder i både gränssnitt och API där båda vägarna finns.",
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/admin/permissions.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren ser sidan för nekad åtkomst till Admincenter.",
      "caseId": "AUTHZ-19"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan tilldelning ser ansvarig kontaktperson utan att få tillgång till innehållet.",
      "caseId": "AUTHZ-01"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den publicerade versionen går att läsa utan åtgärder för att ändra dess status.",
      "caseId": "AUTHZ-20"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan global roll nekas tillträde till Admincenter.",
      "caseId": "AUTH-08"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/02-requirement-area-owner.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravområdesägaren kan hantera sitt område och dess medförfattare.",
      "caseId": "AUTHZ-02"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren kan skapa krav i det tilldelade området.",
      "caseId": "AUTHZ-03"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravområdesmedförfattaren får inte delegera åtkomst till området.",
      "caseId": "AUTHZ-12"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/04-specification-responsible.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den ansvarige kan ändra tilldelningen och fliktiteln följer åtkomsten.",
      "caseId": "AUTHZ-04"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/05-specification-coauthor.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren kan ändra innehållet men saknar rätt att delegera åtkomst.",
      "caseId": "AUTHZ-05"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/06-requirement-package-lead.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravpaketsansvarig får ändra paketet. Arkivering nekas.",
      "caseId": "AUTHZ-06"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/07-requirement-package-coauthor.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren finns med i exporten och saknar rätt att administrera paketet.",
      "caseId": "AUTHZ-07"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Kontot med enbart Admin kan administrera men saknar dataskyddshandläggarens och granskarens befogenheter.",
      "caseId": "AUTHZ-08"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/09-reviewer.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan läsa innehållet och saknar åtkomst till privilegierade administrationsflikar.",
      "caseId": "AUTHZ-09"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/00-report-pdf/authorization-boundaries.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "PDF-tjänsten tillämpar åtkomstgränser för publicerade versioner och historik.",
      "caseId": "SPEC-10d"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Granskaren ser sidan för nekad åtkomst till
  Admincenter.
  [permissions.spec.ts](../../tests/integration/admin/permissions.spec.ts)
  ”chromium > admin center permissions > AUTHZ-19: reviewer-only users get the
  Admin Center access-denied surface”.
- Utveckling · användarflöde. En användare utan tilldelning ser ansvarig
  kontaktperson utan att få tillgång till innehållet.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > forbidden requirement specification surface > AUTHZ-01: shows
  responsible contact without content on desktop”.
- Utveckling · användarflöde. Den publicerade versionen går att läsa utan
  åtgärder för att ändra dess status.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > forbidden requirement specification surface > AUTHZ-20: shows
  published requirement detail as read-only without lifecycle controls”.
- Utveckling · användarflöde. En användare utan global roll nekas tillträde
  till Admincenter.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > forbidden requirement specification surface > AUTH-08: denies
  Admin Center to users without global roles”.
- Utveckling · användarflöde. Kravområdesägaren kan hantera sitt område och
  dess medförfattare.
  [02-requirement-area-owner.spec.ts](../../tests/integration/authorization/02-requirement-area-owner.spec.ts)
  ”chromium > AUTHZ-02: requirement area owners can manage their area and
  co-authors”.
- Utveckling · användarflöde. Medförfattaren kan skapa krav i det tilldelade
  området.
  [03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
  ”chromium > AUTHZ-03: requirement area co-authors can create requirements in
  assigned areas”.
- Utveckling · användarflöde. Kravområdesmedförfattaren får inte delegera
  åtkomst till området.
  [03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
  ”chromium > AUTHZ-12: requirement area co-authors cannot delegate area
  access”.
- Utveckling · användarflöde. Den ansvarige kan ändra tilldelningen och
  fliktiteln följer åtkomsten.
  [04-specification-responsible.spec.ts](../../tests/integration/authorization/04-specification-responsible.spec.ts)
  ”chromium > AUTHZ-04: specification responsible users can manage
  assignments”.
- Utveckling · användarflöde. Medförfattaren kan ändra innehållet men saknar
  rätt att delegera åtkomst.
  [05-specification-coauthor.spec.ts](../../tests/integration/authorization/05-specification-coauthor.spec.ts)
  ”chromium > AUTHZ-05: specification co-authors can edit content but not
  delegate access”.
- Utveckling · användarflöde. Kravpaketsansvarig får ändra paketet. Arkivering
  nekas.
  [06-requirement-package-lead.spec.ts](../../tests/integration/authorization/06-requirement-package-lead.spec.ts)
  ”chromium > AUTHZ-06: requirement package leads can update packages but not
  archive them”.
- Utveckling · användarflöde. Medförfattaren finns med i exporten och saknar
  rätt att administrera paketet.
  [07-requirement-package-coauthor.spec.ts](../../tests/integration/authorization/07-requirement-package-coauthor.spec.ts)
  ”chromium > AUTHZ-07: requirement package co-authors are exported but cannot
  manage packages”.
- Utveckling · API-kontroll. Kontot med enbart Admin kan administrera men
  saknar dataskyddshandläggarens och granskarens befogenheter.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08: Admin keeps admin powers without PrivacyOfficer or
  Reviewer powers”.
- Utveckling · användarflöde. Granskaren kan läsa innehållet och saknar
  åtkomst till privilegierade administrationsflikar.
  [09-reviewer.spec.ts](../../tests/integration/authorization/09-reviewer.spec.ts)
  ”chromium > AUTHZ-09: Reviewers can read broadly without privileged admin
  tabs”.
- Produktionslik miljö · API-kontroll. PDF-tjänsten tillämpar åtkomstgränser
  för publicerade versioner och historik.
  [authorization-boundaries.spec.ts](../../tests/integration/00-report-pdf/authorization-boundaries.spec.ts)
  ”chromium > SPEC-10d: report PDFs enforce published and history boundaries”.

**Steg:**

1. Jämför varje global roll med
   [behörighetsmatrisen](../governance/behörigheter.md) och med motsvarande `AUTHZ-*`-fas.
1. Kontrollera varje ansvarstilldelning mot sitt ägda objekt.
1. För varje fas, gör minst en positiv ändring där fasen äger objektet och
   ladda om sidan.
1. När en åtgärd ska nekas, prova den både i gränssnittet och genom
   tjänsten om båda vägarna finns.
1. Öppna kravdetalj där användaren får läsa men inte ändra och kontrollera att
   sidan visar skrivskyddat läge utan livscykelkontroller.

**Förväntat resultat:**

- Varje fas visar att användaren bara får göra det som
  rollen eller ansvarstilldelningen uttryckligen medger. Otillåtna åtgärder på
  kravets detaljsida saknas eller är inaktiva redan i UI:t, och API:t nekar samma
  åtgärd där API-kontroll finns.

<a id="auth-11"></a>

### AUTH-11: Playwright-faser för behörighetsroller

**Syfte:** Säkerställa att de manuella testfallen speglar Playwright-filerna i
`tests/integration/authorization/*.spec.ts`.

**Användare:** Alla AUTHZ-användare.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Kräver mänsklig observation:** Stäm av hela följden av prov av behörighet
mot manualen och den aktuella behörighetsmatrisen. Läs resultatet för varje
roll och tilldelning för sig.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Stäm av hela följden av prov av behörighet mot manualen och den aktuella behörighetsmatrisen. Läs resultatet för varje roll och tilldelning för sig."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Manual, fasdokument och spec-filer beskriver samma behörighetsrisker även när flera manuella påståenden täcks av en riktad Playwright-scenarios titel."
  ],
  "gap": "Stäm av hela följden av prov av behörighet mot manualen och den aktuella behörighetsmatrisen. Läs resultatet för varje roll och tilldelning för sig.",
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/admin/permissions.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren ser sidan för nekad åtkomst till Admincenter.",
      "caseId": "AUTHZ-19"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Förberedda testpersoner och objekt för behörighetsproven finns i testmiljön.",
      "caseId": "AUTHZ-00"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan tilldelning ser ansvarig kontaktperson utan att få tillgång till innehållet.",
      "caseId": "AUTHZ-01"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den publicerade versionen går att läsa utan åtgärder för att ändra dess status.",
      "caseId": "AUTHZ-20"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan global roll nekas tillträde till Admincenter.",
      "caseId": "AUTH-08"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/02-requirement-area-owner.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravområdesägaren kan hantera sitt område och dess medförfattare.",
      "caseId": "AUTHZ-02"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren kan skapa krav i det tilldelade området.",
      "caseId": "AUTHZ-03"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravområdesmedförfattaren får inte delegera åtkomst till området.",
      "caseId": "AUTHZ-12"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/04-specification-responsible.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den ansvarige kan ändra tilldelningen och fliktiteln följer åtkomsten.",
      "caseId": "AUTHZ-04"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/05-specification-coauthor.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren kan ändra innehållet men saknar rätt att delegera åtkomst.",
      "caseId": "AUTHZ-05"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/06-requirement-package-lead.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravpaketsansvarig får ändra paketet. Arkivering nekas.",
      "caseId": "AUTHZ-06"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/07-requirement-package-coauthor.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren finns med i exporten och saknar rätt att administrera paketet.",
      "caseId": "AUTHZ-07"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Kontot med enbart Admin kan administrera men saknar dataskyddshandläggarens och granskarens befogenheter.",
      "caseId": "AUTHZ-08"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ada har tillgång till både administrationsflikar och dataskyddsflikar.",
      "caseId": "AUTHZ-13"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Administrationsflikarna visas för kontot med enbart Admin. Dataskyddsflikarna är dolda.",
      "caseId": "AUTH-06"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/09-reviewer.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan läsa innehållet och saknar åtkomst till privilegierade administrationsflikar.",
      "caseId": "AUTHZ-09"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Dataskyddshandläggaren når dataskydd och åtkomstöversyn. Åtgärdsloggen är skyddad.",
      "caseId": "AUTHZ-10"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dataskyddshandläggaren kan förhandsgranska och exportera en annan persons uppgifter.",
      "caseId": "AUTHZ-14"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dataskyddsflikarna visas för handläggaren. Flikar som kräver Admin är dolda.",
      "caseId": "AUTH-07"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/00-report-pdf/authorization-boundaries.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "PDF-tjänsten tillämpar åtkomstgränser för publicerade versioner och historik.",
      "caseId": "SPEC-10d"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Granskaren ser sidan för nekad åtkomst till
  Admincenter.
  [permissions.spec.ts](../../tests/integration/admin/permissions.spec.ts)
  ”chromium > admin center permissions > AUTHZ-19: reviewer-only users get the
  Admin Center access-denied surface”.
- Utveckling · användarflöde. Förberedda testpersoner och objekt för
  behörighetsproven finns i testmiljön.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > authorization fixture seed > AUTHZ-00: seeded AUTHZ objects and
  identities are visible”.
- Utveckling · användarflöde. En användare utan tilldelning ser ansvarig
  kontaktperson utan att få tillgång till innehållet.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > forbidden requirement specification surface > AUTHZ-01: shows
  responsible contact without content on desktop”.
- Utveckling · användarflöde. Den publicerade versionen går att läsa utan
  åtgärder för att ändra dess status.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > forbidden requirement specification surface > AUTHZ-20: shows
  published requirement detail as read-only without lifecycle controls”.
- Utveckling · användarflöde. En användare utan global roll nekas tillträde
  till Admincenter.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > forbidden requirement specification surface > AUTH-08: denies
  Admin Center to users without global roles”.
- Utveckling · användarflöde. Kravområdesägaren kan hantera sitt område och
  dess medförfattare.
  [02-requirement-area-owner.spec.ts](../../tests/integration/authorization/02-requirement-area-owner.spec.ts)
  ”chromium > AUTHZ-02: requirement area owners can manage their area and
  co-authors”.
- Utveckling · användarflöde. Medförfattaren kan skapa krav i det tilldelade
  området.
  [03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
  ”chromium > AUTHZ-03: requirement area co-authors can create requirements in
  assigned areas”.
- Utveckling · användarflöde. Kravområdesmedförfattaren får inte delegera
  åtkomst till området.
  [03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
  ”chromium > AUTHZ-12: requirement area co-authors cannot delegate area
  access”.
- Utveckling · användarflöde. Den ansvarige kan ändra tilldelningen och
  fliktiteln följer åtkomsten.
  [04-specification-responsible.spec.ts](../../tests/integration/authorization/04-specification-responsible.spec.ts)
  ”chromium > AUTHZ-04: specification responsible users can manage
  assignments”.
- Utveckling · användarflöde. Medförfattaren kan ändra innehållet men saknar
  rätt att delegera åtkomst.
  [05-specification-coauthor.spec.ts](../../tests/integration/authorization/05-specification-coauthor.spec.ts)
  ”chromium > AUTHZ-05: specification co-authors can edit content but not
  delegate access”.
- Utveckling · användarflöde. Kravpaketsansvarig får ändra paketet. Arkivering
  nekas.
  [06-requirement-package-lead.spec.ts](../../tests/integration/authorization/06-requirement-package-lead.spec.ts)
  ”chromium > AUTHZ-06: requirement package leads can update packages but not
  archive them”.
- Utveckling · användarflöde. Medförfattaren finns med i exporten och saknar
  rätt att administrera paketet.
  [07-requirement-package-coauthor.spec.ts](../../tests/integration/authorization/07-requirement-package-coauthor.spec.ts)
  ”chromium > AUTHZ-07: requirement package co-authors are exported but cannot
  manage packages”.
- Utveckling · API-kontroll. Kontot med enbart Admin kan administrera men
  saknar dataskyddshandläggarens och granskarens befogenheter.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08: Admin keeps admin powers without PrivacyOfficer or
  Reviewer powers”.
- Utveckling · användarflöde. Ada har tillgång till både administrationsflikar
  och dataskyddsflikar.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > Admin users with PrivacyOfficer can reach both Admin and privacy
  surfaces > AUTHZ-13: Ada can use Admin tabs and PrivacyOfficer-only tabs”.
- Utveckling · användarflöde. Administrationsflikarna visas för kontot med
  enbart Admin. Dataskyddsflikarna är dolda.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > Admin Center tab permissions for Admin-only users > AUTH-06:
  shows Admin tabs while PrivacyOfficer-only tabs stay hidden”.
- Utveckling · användarflöde. Granskaren kan läsa innehållet och saknar
  åtkomst till privilegierade administrationsflikar.
  [09-reviewer.spec.ts](../../tests/integration/authorization/09-reviewer.spec.ts)
  ”chromium > AUTHZ-09: Reviewers can read broadly without privileged admin
  tabs”.
- Utveckling · API-kontroll. Dataskyddshandläggaren når dataskydd och
  åtkomstöversyn. Åtgärdsloggen är skyddad.
  [10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
  ”chromium > AUTHZ-10: PrivacyOfficer users can use privacy and access review
  without action log”.
- Utveckling · användarflöde. Dataskyddshandläggaren kan förhandsgranska och
  exportera en annan persons uppgifter.
  [10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
  ”chromium > PrivacyOfficer users can run the cross-user privacy flow >
  AUTHZ-14: previews and exports another person from Admin Center privacy”.
- Utveckling · användarflöde. Dataskyddsflikarna visas för handläggaren.
  Flikar som kräver Admin är dolda.
  [10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
  ”chromium > Admin Center tab permissions for PrivacyOfficer users > AUTH-07:
  shows privacy tabs while Admin-only tabs stay hidden”.
- Produktionslik miljö · API-kontroll. PDF-tjänsten tillämpar åtkomstgränser
  för publicerade versioner och historik.
  [authorization-boundaries.spec.ts](../../tests/integration/00-report-pdf/authorization-boundaries.spec.ts)
  ”chromium > SPEC-10d: report PDFs enforce published and history boundaries”.

**Steg:**

1. Gå igenom [AUTHZ-00](#authz-00) till [AUTHZ-11](#authz-11).
1. Jämför varje fas med motsvarande spec-fil och fasdokument.
1. Kontrollera att positiva och negativa behörighetspåståenden finns både i
   manual och automatiserade tester.

**Förväntat resultat:**

- Manual, fasdokument och spec-filer beskriver samma
  behörighetsrisker även när flera manuella påståenden täcks av en riktad
  Playwright-scenarios titel.

<a id="auth-12"></a>

### AUTH-12: muterande REST-anrop kräver skydd mot CSRF

**Syfte:** Bekräfta att muterande REST-anrop kräver både korrekt
`X-Requested-With` -header och samma ursprung.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Kräver mänsklig observation:** Kontrollera utfallet efter både nekad och
tillåten ändring i den förberedda testmiljön och läs det sparade värdet på
nytt.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Kontrollera utfallet efter både nekad och tillåten ändring i den förberedda testmiljön och läs det sparade värdet på nytt."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Båda anropen nekas med HTTP 403 och JSON-body. Det första svaret anger att `X-Requested-With` saknas, och det andra anger att cross-origin-anropet avvisas."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "title": "chromium > signed-in auth boundary > AUTH-12: mutating REST requests without X-Requested-With are rejected",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Tjänsten avvisar ändringen när begäran saknar rätt avsändaruppgifter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Tjänsten avvisar ändringen när begäran saknar rätt avsändaruppgifter.",
      "caseId": "AUTH-24"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · API-kontroll. Tjänsten avvisar ändringen när begäran
  saknar rätt avsändaruppgifter.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-in auth boundary > AUTH-12: mutating REST requests
  without X-Requested-With are rejected”.
- Produktionslik miljö · API-kontroll. Tjänsten avvisar ändringen när begäran
  saknar rätt avsändaruppgifter.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-in auth boundary > AUTH-24: cross-origin mutating REST
  requests are rejected”.

**Steg:**

1. Logga in som `ada.admin`.
1. Kör en muterande API-kontroll med sessionskaka och korrekt
   `Origin: http://localhost:3000` för den lokala miljön, men utan
   `X-Requested-With: XMLHttpRequest`, till exempel mot
   `/api/requirement-areas`.
1. Upprepa kontrollen med `X-Requested-With: XMLHttpRequest` men med
   `Origin: https://evil.example`.

**Förväntat resultat:**

- Båda anropen nekas med HTTP 403 och JSON-body. Det
  första svaret anger att `X-Requested-With` saknas, och det andra anger att
  cross-origin-anropet avvisas.

<a id="authz-00"></a>

### AUTHZ-00: Fas 0, testdata och identiteter

**Syfte:** Kontrollera att testmiljön innehåller alla separata personer och
AUTHZ-fixtures.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Förberedda testpersoner och objekt för
behörighetsproven finns i testmiljön.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > authorization fixture seed > AUTHZ-00: seeded AUTHZ objects and
identities are visible”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Förberedda testpersoner och objekt för behörighetsproven finns i testmiljön.",
    "caseId": "AUTHZ-00"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Seedade AUTHZ-objekt finns och ansvarstilldelningarna är fördelade på Olle, Cora, Petra, Signe, Leo och Paul enligt användartabellen."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som `ada.admin`.
1. Öppna `/sv/admin` och kontrollera att applikationen fungerar efter seed.
1. Öppna `/sv/specifications/910400` eller `/sv/specifications/AUTHZ-SPEC-2026`.
1. Öppna `/sv/requirements` och sök efter kravområde eller prefix `AUTHZ`.
1. Öppna `Kravbiblioteksförvaltning` och sök efter `AUTHZ kravpaket`.

**Förväntat resultat:**

- Seedade AUTHZ-objekt finns och ansvarstilldelningarna
  är fördelade på Olle, Cora, Petra, Signe, Leo och Paul enligt
  användartabellen.

<a id="authz-01"></a>

### AUTHZ-01: ingen global roll och ingen ansvarstilldelning

**Syfte:** Kontrollera att en användare utan roll inte kan utföra
privilegierat arbete.

**Användare:** `noah.noroles`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. En användare utan tilldelning ser ansvarig
kontaktperson utan att få tillgång till innehållet.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > forbidden requirement specification surface > AUTHZ-01: shows
responsible contact without content on desktop”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "En användare utan tilldelning ser ansvarig kontaktperson utan att få tillgång till innehållet.",
    "caseId": "AUTHZ-01"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Läsning är bara tillåten där produkten medger det. Privilegierade UI-kontroller saknas. Befintliga otillåtna underresurser och användningsstatusens länkade kravunderlagsdetaljer ger 403 och `no-store`. Fel föräldrakombination ger 403, medan den saknade underresursen ger 404. Förslaget för det publicerade kravet och dess lista kan läsas, förslaget för det opublicerade kravet ger 403 och samtliga förslagssvar har `no-store`."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Versionsvalet skyddar den opublicerade versionen under utkast och granskning.",
      "caseId": "NAV-03"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Versionsvalet skyddar den opublicerade versionen under utkast och granskning.",
      "caseId": "NAV-04"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Versionsval och fliktitel följer den publicerade efterföljaren och ändras när ett utkast tas bort.",
      "caseId": "NAV-05"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den publicerade versionen går att läsa utan åtgärder för att ändra dess status.",
      "caseId": "AUTHZ-20"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan global roll nekas tillträde till Admincenter.",
      "caseId": "AUTH-08"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Otillgängliga poster ger en allmän fliktitel som skyddar postens identitet. Testet provar fliktitlar på svenska och engelska.",
      "caseId": "NAV-06"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Versionsvalet skyddar den opublicerade versionen
  under utkast och granskning.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > NAV-03: version controls enforce access during draft”.
- Utveckling · användarflöde. Versionsvalet skyddar den opublicerade versionen
  under utkast och granskning.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > NAV-04: version controls enforce access during review”.
- Utveckling · användarflöde. Versionsval och fliktitel följer den publicerade
  efterföljaren och ändras när ett utkast tas bort.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > NAV-05: version controls follow the published successor and
  draft deletion”.
- Utveckling · användarflöde. Den publicerade versionen går att läsa utan
  åtgärder för att ändra dess status.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > forbidden requirement specification surface > AUTHZ-20: shows
  published requirement detail as read-only without lifecycle controls”.
- Utveckling · användarflöde. En användare utan global roll nekas tillträde
  till Admincenter.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > forbidden requirement specification surface > AUTH-08: denies
  Admin Center to users without global roles”.
- Utveckling · användarflöde. Otillgängliga poster ger en allmän fliktitel som
  skyddar postens identitet. Testet provar fliktitlar på svenska och engelska.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > NAV-06: unavailable records have generic tab titles in both
  languages”.

**Steg:**

1. Logga in som `noah.noroles`.
1. Öppna `/sv/specifications/910400` eller `/sv/specifications/AUTHZ-SPEC-2026`.
1. Kontrollera att sidan inte visar redigerings- eller AI-kontroller.
1. Försök öppna `/sv/admin`.
1. Kör API-kontroll för att uppdatera `AUTHZ-SPEC-2026`.
1. Anropa via direkt API de kravunderlagsdetaljer som är länkade till en
   användningsstatus.
1. Anropa kravunderlagets kravunderlagslokala krav, avstegslista och ett
   enskilt avsteg direkt med deras identifierare. Anropa även ett saknat
   avsteg och kombinera ett befintligt lokalt krav med ett annat befintligt
   kravunderlag.
1. Läs förbättringsförslag via direkt identifierare för både ett publicerat
   och ett opublicerat krav. Kontrollera även förslagslistan för det
   publicerade kravet och svarens `Cache-Control`.

**Förväntat resultat:**

- Läsning är bara tillåten där produkten medger det.
  Privilegierade UI-kontroller saknas. Befintliga otillåtna underresurser och
  användningsstatusens länkade kravunderlagsdetaljer ger 403 och `no-store`.
  Fel föräldrakombination ger 403, medan den saknade underresursen ger 404.
  Förslaget för det publicerade kravet och dess lista kan läsas, förslaget för
  det opublicerade kravet ger 403 och samtliga förslagssvar har `no-store`.

**Läsning av en bestämd kravversion:** Förbered med `Admin` och `Reviewer`
ett krav med publicerad version 1 och ett nyare utkast, version 2. Läs båda
versionerna som `noah.noroles` via
`GET /api/requirements/{id}/versions/{version}`. Version 1 kan läsas, medan
version 2 ger 403 utan kravtext eller acceptanskriterier. Upprepa efter att
version 2 skickats till granskning. Kravområdesägare,
kravområdesmedförfattare, `Admin` och `Reviewer` kan läsa version 2 i båda
lägena. Publicera sedan version 2 och kontrollera att den kan läsas utan
ansvarstilldelning, medan den nu arkiverade version 1 ger 403. Ett saknat
versionsnummer på samma krav ger 404.

**Versionsval i gränssnittet:** Öppna kravets detaljsida som `noah.noroles`
och välj `v1 Publicerad` i versionshistoriken. Version 2 saknar versionsknapp.
En direkt sidlänk till version 2 visar den publicerade version 1 utan
version 2:s kravtext eller acceptanskriterier. Kontrollera både utkast och
granskning. Öppna samma krav som kravområdesägare, kravområdesmedförfattare,
`Admin` och `Reviewer` och välj version 2 i versionshistoriken. Alla fyra kan
läsa dess kravtext och acceptanskriterier i båda lägena. Publicera version 2,
öppna kravet som `noah.noroles` och välj `v2 Publicerad`. Version 1 saknar nu
versionsknapp och dess kravtext visas inte. Direkta sidlänkar till den
arkiverade version 1 och den saknade version 99 visar den publicerade
version 2. Välj dess versionsknapp och kontrollera att sidlänken pekar på
version 2.

<a id="authz-02"></a>

### AUTHZ-02: kravområdesägare

**Syfte:** Kontrollera positiv och negativ behörighet för kravområdesägare.

**Användare:** `olle.areaowner`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Kravområdesägaren kan hantera sitt område och dess
medförfattare.
[02-requirement-area-owner.spec.ts](../../tests/integration/authorization/02-requirement-area-owner.spec.ts)
”chromium > AUTHZ-02: requirement area owners can manage their area and
co-authors”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/02-requirement-area-owner.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Kravområdesägaren kan hantera sitt område och dess medförfattare.",
    "caseId": "AUTHZ-02"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Olle kan arbeta inom sitt kravområde men kan inte ta global Admin-behörighet utanför sin tilldelning. Dialogens sparade tabell visar tillagd medförfattare efter sparande och saknar samma rad efter borttagning och omladdning. Listan visar ägarens namn och HSA-id samt en kommaseparerad, namnbaserad sammanfattning av medförfattarna och läses om efter ändringar."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som `olle.areaowner`.
1. Öppna kravområdet `AUTHZ-AREA-2026` eller skapa en isolerad testyta.
1. Kontrollera att listan visar kravområdesägarens namn och HSA-id samt
   medförfattarnas namn utan deras HSA-id eller e-postadress.
1. Gör en liten tillåten ändring i kravområdets metadata.
1. Välj ”Hantera medförfattare för” följt av kravområdets namn. Verifiera att
   dialogen visar ett tilläggsfält överst, laddningsläge vid hämtning och en
   sparad tabell med kravområdesmedförfattare.
1. Lägg till ett tillfälligt HSA-id som kravområdesmedförfattare, kontrollera
   att namnet visas direkt i listans medförfattarkolumn och i dialogens sparade
   tabell, ta bort samma rad och kontrollera att listkolumnen uppdateras igen.
1. Ladda om sidan och kontrollera att ändringen finns kvar.
1. Försök administrera global Admin-yta.

**Förväntat resultat:**

- Olle kan arbeta inom sitt kravområde men kan inte ta
  global Admin-behörighet utanför sin tilldelning. Dialogens sparade tabell visar
  tillagd medförfattare efter sparande och saknar samma rad efter borttagning och
  omladdning. Listan visar ägarens namn och HSA-id samt en kommaseparerad,
  namnbaserad sammanfattning av medförfattarna och läses om efter ändringar.

<a id="authz-03"></a>

### AUTHZ-03: kravområdesmedförfattare

**Syfte:** Kontrollera att kravområdesmedförfattare får bidra men inte styra
tilldelningar.

**Användare:** `cora.coauthor`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Medförfattaren kan skapa krav i det tilldelade
området.
[03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
”chromium > AUTHZ-03: requirement area co-authors can create requirements in
assigned areas”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Medförfattaren kan skapa krav i det tilldelade området.",
    "caseId": "AUTHZ-03"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Cora kan skapa krav och RFI-frågor inom området. Den ofiltrerade RFI-frågelistan innehåller bara frågor från tilldelade kravområden, och direkt läsning av det främmande kravområdets RFI-frågor ger 403. Cora får också 403 för tilldelningsstyrning och global Admin."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravområdesmedförfattaren får inte delegera åtkomst till området.",
      "caseId": "AUTHZ-12"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Kravområdesmedförfattaren får inte delegera
  åtkomst till området.
  [03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
  ”chromium > AUTHZ-12: requirement area co-authors cannot delegate area
  access”.

**Steg:**

1. Logga in som `cora.coauthor`.
1. Öppna kravområdet `AUTHZ-AREA-2026`.
1. Skapa ett krav i det tilldelade kravområdet via API eller UI och verifiera
   att kravet sparas.
1. Skapa en RFI-fråga i det tilldelade kravområdet och en annan RFI-fråga i
   ett främmande kravområde med en behörig testanvändare. Läs RFI-frågor utan
   områdesfilter och försök sedan läsa det främmande kravområdet direkt via
   API.
1. Försök ändra kravområdets ägare eller listan över medförfattare.
1. Kör API-kontroll mot samma otillåtna tilldelningsändring.

**Förväntat resultat:**

- Cora kan skapa krav och RFI-frågor inom området. Den
  ofiltrerade RFI-frågelistan innehåller bara frågor från tilldelade kravområden,
  och direkt läsning av det främmande kravområdets RFI-frågor ger 403. Cora får
  också 403 för tilldelningsstyrning och global Admin.

<a id="authz-04"></a>

### AUTHZ-04: kravunderlagsansvarig

**Syfte:** Kontrollera att kravunderlagsansvarig kan styra sitt kravunderlag.

**Användare:** `petra.specresp`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Den ansvarige kan ändra tilldelningen och
fliktiteln följer åtkomsten.
[04-specification-responsible.spec.ts](../../tests/integration/authorization/04-specification-responsible.spec.ts)
”chromium > AUTHZ-04: specification responsible users can manage assignments”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/04-specification-responsible.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Den ansvarige kan ändra tilldelningen och fliktiteln följer åtkomsten.",
    "caseId": "AUTHZ-04"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Petra kan förvalta sitt kravunderlag och dess tilldelningar men nekas global Admin och dataskydd. Tillfällig medförfattare sparas i dialogens tabell och är borttagen efter ny öppning av dialogen. Behöriga underresurssvar använder `Cache-Control: no-store`; kombinationen med fel kravunderlag ger 403."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas.",
      "caseId": "AUTHZ-15"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas.",
      "caseId": "AUTHZ-16"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas.",
      "caseId": "AUTHZ-17"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas.",
      "caseId": "AUTHZ-18"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den tilldelade ansvarige kan bekräfta det förberedda avtalet.",
      "caseId": "SPEC-24"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
  tilldelade ansvarige. Den andra testpersonen nekas.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-15: specificationCoauthor cannot register the first
  agreement”.
- Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
  tilldelade ansvarige. Den andra testpersonen nekas.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-16: reviewer cannot register the first agreement”.
- Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
  tilldelade ansvarige. Den andra testpersonen nekas.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-17: adminOnly cannot register the first agreement”.
- Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
  tilldelade ansvarige. Den andra testpersonen nekas.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-18: noRoles cannot register the first agreement”.
- Utveckling · användarflöde. Den tilldelade ansvarige kan bekräfta det
  förberedda avtalet.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > SPEC-24: co-authors prepare whole agreements and cancel pending
  cases while the assigned responsible person confirms”.

**Steg:**

1. Logga in som `petra.specresp`.
1. Öppna `/sv/specifications` och filtrera fram `AUTHZ-SPEC-2026`.
1. Öppna redigeringsåtgärden och ändra ett säkert metadatafält, till exempel
   verksamhetsbehovsreferens. Fäll ut sidhuvudet och kontrollera ändringen,
   även efter omladdning.
1. Stäng redigeringen och öppna radåtgärden `Hantera medförfattare`.
1. Kontrollera att tilläggsfältet ligger över den sparade tabellen och lägg
   till en tillfällig kravunderlagsmedförfattare i dialogen.
1. Kontrollera att medförfattaren visas i den sparade tabellen, ta bort samma
   rad och öppna dialogen igen.
1. Läs ett kravunderlagslokalt krav, dess avstegslista och ett enskilt avsteg
   via direkta API-identifierare. Kombinera därefter det lokala kravets
   identifierare med ett annat befintligt kravunderlag.
1. Försök utföra Admin-only-åtgärd eller dataskyddsförhandsgranskning.

**Förväntat resultat:**

- Petra kan förvalta sitt kravunderlag och dess
  tilldelningar men nekas global Admin och dataskydd. Tillfällig medförfattare
  sparas i dialogens tabell och är borttagen efter ny öppning av dialogen.
  Behöriga underresurssvar använder `Cache-Control: no-store`; kombinationen med
  fel kravunderlag ger 403.

<a id="authz-05"></a>

### AUTHZ-05: kravunderlagsmedförfattare

**Syfte:** Kontrollera att kravunderlagsmedförfattare kan redigera innehåll
men inte delegera ansvar.

**Användare:** `signe.speccoauthor`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Medförfattaren kan ändra innehållet men saknar
rätt att delegera åtkomst.
[05-specification-coauthor.spec.ts](../../tests/integration/authorization/05-specification-coauthor.spec.ts)
”chromium > AUTHZ-05: specification co-authors can edit content but not
delegate access”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/05-specification-coauthor.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Medförfattaren kan ändra innehållet men saknar rätt att delegera åtkomst.",
    "caseId": "AUTHZ-05"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Signe kan ändra innehåll men inte ändra ansvar eller medförfattare."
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
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren kan förbereda hela avtalet och avbryta ett väntande ärende.",
      "caseId": "SPEC-24"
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
- Utveckling · användarflöde. Medförfattaren kan förbereda hela avtalet och
  avbryta ett väntande ärende.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > SPEC-24: co-authors prepare whole agreements and cancel pending
  cases while the assigned responsible person confirms”.

**Steg:**

1. Logga in som `signe.speccoauthor`.
1. Öppna `/sv/specifications/910400` eller `/sv/specifications/AUTHZ-SPEC-2026`.
1. Gör en liten tillåten innehållsändring.
1. Fäll ut sidhuvudet och kontrollera ändringen. Ladda om sidan, fäll ut
   sidhuvudet igen och verifiera att ändringen finns kvar.
1. Öppna kravunderlagslistan och försök hitta radåtgärden för att hantera
   medförfattare, och försök ändra kravunderlagsansvarig.

**Förväntat resultat:**

- Signe kan ändra innehåll men inte ändra ansvar eller
  medförfattare.

<a id="authz-06"></a>

### AUTHZ-06: kravpaketsansvarig

**Syfte:** Kontrollera att kravpaketsansvarig kan ändra sitt paket men inte
utföra Admin-only-åtgärder.

**Användare:** `leo.pkglead`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Kravpaketsansvarig får ändra paketet. Arkivering
nekas.
[06-requirement-package-lead.spec.ts](../../tests/integration/authorization/06-requirement-package-lead.spec.ts)
”chromium > AUTHZ-06: requirement package leads can update packages but not
archive them”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/06-requirement-package-lead.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Kravpaketsansvarig får ändra paketet. Arkivering nekas.",
    "caseId": "AUTHZ-06"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Leo kan uppdatera paketmetadata men kan inte utföra Admin-only-arkivering. Tillfällig paketmedförfattare finns kvar efter sparande och saknas efter borttagning och omladdad dialog. Listan visar samtliga medförfattarnamn kommaseparerade och läses om efter ändringar."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som `leo.pkglead`.
1. Öppna `Kravbiblioteksförvaltning` och sök efter `AUTHZ kravpaket`.
1. Kontrollera att listan visar kravpaketsansvarigs namn och HSA-id samt
   medförfattarnas namn utan deras HSA-id eller e-postadress.
1. Redigera paketets syfte och avgränsning med en liten unik testtext.
1. Öppna radåtgärden `Hantera medförfattare` och verifiera att paketets
   kravpaketsmedförfattare visas i en sparad tabell och kan läggas till eller
   tas bort i den separata dialogen.
1. Lägg till ett tillfälligt HSA-id, kontrollera att raden sparas, ta bort
   samma rad och kontrollera att listans medförfattarkolumn uppdateras efter
   respektive ändring.
1. Ladda om sidan och verifiera att Leo fortfarande är kravpaketsansvarig.
1. Försök arkivera paketet om UI visar åtgärden, annars kontrollera API.

**Förväntat resultat:**

- Leo kan uppdatera paketmetadata men kan inte utföra
  Admin-only-arkivering. Tillfällig paketmedförfattare finns kvar efter sparande
  och saknas efter borttagning och omladdad dialog. Listan visar samtliga
  medförfattarnamn kommaseparerade och läses om efter ändringar.

<a id="authz-07"></a>

### AUTHZ-07: kravpaketsmedförfattare

**Syfte:** Kontrollera att kravpaketsmedförfattare syns som tilldelad till ett
kravpaket men inte får ändra paketets metadata eller uppdrag.

**Användare:** `paul.pkgcoauthor`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Medförfattaren finns med i exporten och saknar
rätt att administrera paketet.
[07-requirement-package-coauthor.spec.ts](../../tests/integration/authorization/07-requirement-package-coauthor.spec.ts)
”chromium > AUTHZ-07: requirement package co-authors are exported but cannot
manage packages”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/07-requirement-package-coauthor.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Medförfattaren finns med i exporten och saknar rätt att administrera paketet.",
    "caseId": "AUTHZ-07"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Paul ser paketkontexten och uppdraget ingår i dataskyddsflödet, men han nekas paketmetadata, byte av kravpaketsansvarig och hantering av kravpaketsmedförfattare."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som `paul.pkgcoauthor`.
1. Öppna `AUTHZ kravpaket`.
1. Kontrollera att paketet visas med Leo som kravpaketsansvarig.
1. Försök ändra paketmetadata.
1. Kontrollera med API att Pauls egen personuppgiftsexport innehåller uppdraget
   som kravpaketsmedförfattare.
1. Kontrollera med API att kravpaketsmedförfattare inte får ändra
   kravpaketsansvarig eller kravpaketsmedförfattare.

**Förväntat resultat:**

- Paul ser paketkontexten och uppdraget ingår i
  dataskyddsflödet, men han nekas paketmetadata, byte av kravpaketsansvarig och
  hantering av kravpaketsmedförfattare.

<a id="authz-08"></a>

### AUTHZ-08: Admin

**Syfte:** Kontrollera positiv Admin-behörighet och gräns mot dataskydd när
rollen saknas.

**Användare:** `ada.admin` och `only.admin`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Kräver mänsklig observation:** Kontrollera vad administratören kan göra i
Admincenter och vilka dataskydds- och granskningsåtgärder som är spärrade för
samma konto.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Kontrollera vad administratören kan göra i Admincenter och vilka dataskydds- och granskningsåtgärder som är spärrade för samma konto."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Kontot kan läsa åtgärdslogg och kravunderlag, men rollen Admin ger varken behörighet för dataskyddsåtgärder eller granskarbeslut. Underresursen kan läsas med rätt förälder. Fel föräldrakombination ger 403."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Kontot med enbart Admin kan administrera men saknar dataskyddshandläggarens och granskarens befogenheter.",
      "caseId": "AUTHZ-08"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · API-kontroll. Kontot med enbart Admin kan administrera men
  saknar dataskyddshandläggarens och granskarens befogenheter.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08: Admin keeps admin powers without PrivacyOfficer or
  Reviewer powers”.
**Steg:**

1. Logga in som Only i testmiljön. Läs åtgärdsloggen och kravunderlagslistan
   med kontots tjänsteanrop.
2. Försök förhandsgranska en testpersons uppgifter och fatta ett beslut som
   kräver rollen Reviewer.
3. Läs ett enskilt kravunderlagsavsteg via dess identifierare. Kör den
   förberedda kontrollen med underlagets verkliga förälder och därefter med
   ett annat befintligt kravunderlag.

**Förväntat resultat:**

- Kontot kan läsa åtgärdslogg och kravunderlag, men rollen Admin ger varken
  behörighet för dataskyddsåtgärder eller granskarbeslut. Underresursen kan
  läsas med rätt förälder. Fel föräldrakombination ger 403.

Prova flikarna för Only genom [AUTH-06](#auth-06) och flikarna för Ada med
båda rollerna genom [AUTHZ-13](#authz-13).

<a id="authz-09"></a>

### AUTHZ-09: Reviewer

**Syfte:** Kontrollera att `Reviewer` kan granska men inte administrera.

**Användare:** `rita.reviewer`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Granskaren kan läsa innehållet och saknar åtkomst
till privilegierade administrationsflikar.
[09-reviewer.spec.ts](../../tests/integration/authorization/09-reviewer.spec.ts)
”chromium > AUTHZ-09: Reviewers can read broadly without privileged admin
tabs”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/09-reviewer.spec.ts",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren kan läsa innehållet och saknar åtkomst till privilegierade administrationsflikar.",
    "caseId": "AUTHZ-09"
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Rita kan utföra granskningsarbete men nekas Admin, dataskydd och ansvarsstyrning. Underresursen kan läsas efter föräldrauppslag, men fel föräldrakombination ger 403 även för `Reviewer`. Kravurvalsfrågorna kan läsas, men ytan visar inga kontroller för att skapa, ändra, ordna, duplicera, arkivera eller ta bort frågor eller svar."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/admin/permissions.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren ser sidan för nekad åtkomst till Admincenter.",
      "caseId": "AUTHZ-19"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan registrera beslut men saknar författarens åtgärd för att återföra till utkast.",
      "caseId": "DEV-04"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan registrera beslut men saknar författarens åtgärd för att återföra till utkast.",
      "caseId": "DEV-05"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan registrera beslut men saknar författarens åtgärd för att återföra till utkast.",
      "caseId": "DEV-50"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslut nekas för medförfattaren och användaren utan roll. Granskaren får besluta.",
      "caseId": "DEV-07"
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/lifecycle.spec.ts",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan återföra en kravversion till utkast.",
      "caseId": "LIFE-04"
    },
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

- Utveckling · användarflöde. Granskaren ser sidan för nekad åtkomst till
  Admincenter.
  [permissions.spec.ts](../../tests/integration/admin/permissions.spec.ts)
  ”chromium > admin center permissions > AUTHZ-19: reviewer-only users get the
  Admin Center access-denied surface”.
- Utveckling · användarflöde. Granskaren kan registrera beslut men saknar
  författarens åtgärd för att återföra till utkast.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-04: can approve
  a library requirement deviation after review is requested”.
- Utveckling · användarflöde. Granskaren kan registrera beslut men saknar
  författarens åtgärd för att återföra till utkast.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-05: can reject a
  library requirement deviation after review is requested”.
- Utveckling · användarflöde. Granskaren kan registrera beslut men saknar
  författarens åtgärd för att återföra till utkast.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-50: can approve
  a specification-local requirement deviation after review is requested”.
- Utveckling · användarflöde. Beslut nekas för medförfattaren och användaren
  utan roll. Granskaren får besluta.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-07:
  specification coauthors can request review but only reviewers can decide
  deviations”.
- Utveckling · användarflöde. Granskaren kan återföra en kravversion till
  utkast.
  [lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
  ”chromium > Requirement lifecycle manual cases > LIFE-04: requirement in
  review can be returned to draft from the UI by a Reviewer”.
- Utveckling · användarflöde. Granskaren kan publicera en kravversion som
  väntar på granskning.
  [lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
  ”chromium > Requirement lifecycle manual cases > LIFE-21: requirement in
  review can be published from the UI by a Reviewer”.

**Steg:**

1. Logga in som `rita.reviewer`.
1. Öppna en krav- eller avstegsgranskning som ligger i granskningsläge.
1. Utför en tillåten granskningsåtgärd.
1. Läs ett enskilt kravunderlagsavsteg via dess direkta API-identifierare och
   försök kombinera ett lokalt krav med fel befintligt kravunderlag.
1. Öppna kravbiblioteksförvaltningens kravurvalsfrågor och expandera en fråga.
1. Försök öppna Admincenter, dataskydd och ansvarstilldelnings-API.

**Förväntat resultat:**

- Rita kan utföra granskningsarbete men nekas Admin,
  dataskydd och ansvarsstyrning. Underresursen kan läsas efter föräldrauppslag,
  men fel föräldrakombination ger 403 även för `Reviewer`. Kravurvalsfrågorna
  kan läsas, men ytan visar inga kontroller för att skapa, ändra, ordna,
  duplicera, arkivera eller ta bort frågor eller svar.

<a id="authz-10"></a>

### AUTHZ-10: Dataskyddshandläggare

**Syfte:** Kontrollera att `PrivacyOfficer` kan hantera personuppgifter men
inte administrera taxonomi eller krav.

**Användare:** `disa.privacy`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Kräver mänsklig observation:** Kontrollera att dataskyddshandläggaren kan
öppna dataskyddsflödet och åtkomstöversynen samtidigt som åtgärdsloggen
förblir skyddad.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Kontrollera att dataskyddshandläggaren kan öppna dataskyddsflödet och åtkomstöversynen samtidigt som åtgärdsloggen förblir skyddad."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Disa får läsa behörighetsöversynen och använda dataskyddsflödet. Åtgärdsloggen och ändringar av produktansvar kräver andra behörigheter."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Dataskyddshandläggaren når dataskydd och åtkomstöversyn. Åtgärdsloggen är skyddad.",
      "caseId": "AUTHZ-10"
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · API-kontroll. Dataskyddshandläggaren når dataskydd och
  åtkomstöversyn. Åtgärdsloggen är skyddad.
  [10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
  ”chromium > AUTHZ-10: PrivacyOfficer users can use privacy and access review
  without action log”.
**Steg:**

1. Logga in som Disa och läs listan i **Behörighetsöversyn**.
2. Kontrollera att Disa kan förhandsgranska uppgifter med den förberedda
   testpersonen enligt det länkade fallet.
3. Kontrollera att samma konto nekas att läsa åtgärdsloggen och ändra ansvar
   för kravområdet eller kravpaketet.

**Förväntat resultat:**

- Disa får läsa behörighetsöversynen och använda dataskyddsflödet.
  Åtgärdsloggen och ändringar av produktansvar kräver andra behörigheter.

För förhandsgranskningen och exporten, följ [AUTHZ-14](#authz-14). För
Admincenters synliga flikar, följ [AUTH-07](#auth-07).

<a id="authz-11"></a>

### AUTHZ-11: skrivbehörighet för innehåll i kravunderlag

**Syfte:** Kontrollera att skrivningar till kravtillämpningar och sparade
kravurvalssvar använder det ägande kravunderlagets författaruppdrag.

**Användare:** `petra.specresp`, `signe.speccoauthor`, `ada.admin`,
`noah.noroles`, `olle.areaowner` och `rita.reviewer`.

**Förutsättningar:** Använd ett tillfälligt underlag där Petra är ansvarig och
Signe medförfattare. Lägg till ett bibliotekskrav och en kravurvalsfråga med
ett svarsalternativ. Ha ett andra underlag där Signe saknar uppdrag.

**Kräver mänsklig observation:** De tekniska kontrollerna prövar nekad
skrivning och fel underlag. Anteckna konto, åtgärd, svar och sparat resultat
för varje kombination i rollprovet.

**Känd lucka:** Det sammanhängande provet saknar ett eget automatiskt scenario.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "De tekniska kontrollerna prövar nekad skrivning och fel underlag. Anteckna konto, åtgärd, svar och sparat resultat för varje kombination i rollprovet."
  },
  "gap": "De tekniska kontrollerna prövar nekad skrivning och fel underlag. Anteckna konto, åtgärd, svar och sparat resultat för varje kombination i rollprovet.",
  "reference": "Använd ett tillfälligt underlag där Petra är ansvarig och Signe medförfattare. Lägg till ett bibliotekskrav och en kravurvalsfråga med ett svarsalternativ. Ha ett andra underlag där Signe saknar uppdrag.",
  "outcomes": [
    "Petras, Signes och Adas ändringar syns efter omladdning. Varje anrop från Noah, Olle och Rita ger 403. Även Signes anrop med fel underlag ger 403. Den senaste tillåtna anteckningen, svaret och den tillämpade kravraden finns kvar."
  ],
  "evidence": [
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/requirements-specification-items-route.test.ts",
      "title": "requirements-specifications/[id]/items route > denies a bulk field update before the route workflow starts",
      "purpose": "En nekad fältändring stoppas före skrivningen."
    },
    {
      "runner": "vitest",
      "suite": "unit",
      "kind": "technical",
      "spec": "tests/unit/requirements-assignment-authorization.test.ts",
      "title": "AssignmentBasedAuthorizationService > rejects a claimed parent mismatch before checking specification authorship",
      "purpose": "Policyn nekar ändringen när kravet hör till ett annat underlag."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Enhetstest · teknisk kontroll. En nekad fältändring stoppas före
  skrivningen.
  [requirements-specification-items-route.test.ts](../../tests/unit/requirements-specification-items-route.test.ts)
  ”requirements-specifications/[id]/items route > denies a bulk field update
  before the route workflow starts”.
- Enhetstest · teknisk kontroll. Policyn nekar ändringen när kravet hör till
  ett annat underlag.
  [requirements-assignment-authorization.test.ts](../../tests/unit/requirements-assignment-authorization.test.ts)
  ”AssignmentBasedAuthorizationService > rejects a claimed parent mismatch
  before checking specification authorship”.

**Steg:**

1. Öppna underlaget som Petra med nätverkspanelen öppen. Ändra kravets
   anteckning och besvara frågan. Spara sökväg och JSON-kropp för båda:
   `PATCH /api/requirements-specifications/{id}/items/{itemRef}` med
   `note` och `PUT /api/requirements-specifications/{id}/requirement-selection-answers/{questionId}`
   med `answerIds`. Läs av den valda kravradens `itemRef` och bibliotekskravets
   numeriska ID i svaret för underlagets kravlista.
2. Upprepa med Signe och Ada. Ladda om underlaget efter varje skrivning
   och jämför anteckning och svar med det du skickade.
3. Använd [API-anvisningarna](./forberedelser.md) för att göra samma anrop
   som Noah, Olle och Rita med respektive persons session. Skicka även
   `DELETE /api/requirements-specifications/{id}/items` två gånger per
   konto. Skicka först `{"itemRefs":["lib:31"]}` och sedan
   `{"requirementIds":[31]}`. Byt exemplens värden mot testkravets egna.
4. Som Signe, upprepa anteckningsanropet med samma kravrad och det andra
   underlagets ID i adressen. Läs sedan om båda underlagen som Ada.
5. Återställ testanteckningen och svaret. Ta bort de tillfälliga underlagen.

**Förväntat resultat:**

- Petras, Signes och Adas ändringar syns efter
  omladdning. Varje anrop från Noah, Olle och Rita ger 403. Även Signes
  anrop med fel underlag ger 403. Den senaste tillåtna anteckningen, svaret
  och den tillämpade kravraden finns kvar.

<a id="auth-14"></a>

### AUTH-14: öppna Admincenter direkt på engelska och svenska

**Syfte:** öppna Admincenter direkt på engelska och svenska.

**Användare:** `ada.admin` (Admin).

**Förutsättningar:** Följ områdets förberedelse och använd tillfälliga
testdata för ändringar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Administratören ser sidrubriken på det valda
språket. Admincenter öppnas på både svenska och engelska.
[entrypoint.spec.ts](../../tests/integration/admin/entrypoint.spec.ts)
”chromium > AUTH-14: opens the localized Admin Center directly”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/entrypoint.spec.ts",
    "caseId": "AUTH-14",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Administratören ser sidrubriken på det valda språket. Admincenter öppnas på både svenska och engelska."
  },
  "reference": "Följ områdets förberedelse och använd tillfälliga testdata för ändringar.",
  "outcomes": [
    "Direktadressen öppnar Admincenter som inloggad administratör. Sidan visar rubriken ”Administrationscenter” på svenska och ”Admin center” på engelska."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna `/sv/admin` och läs huvudrubriken.
1. Öppna `/en/admin` i samma session och läs huvudrubriken igen.

**Förväntat resultat:**

- Direktadressen öppnar Admincenter som inloggad administratör. Sidan visar
  rubriken ”Administrationscenter” på svenska och ”Admin center” på engelska.

<a id="auth-16"></a>

### AUTH-16: håll Admincenters flikar inom den synliga flikraden

**Syfte:** håll Admincenters flikar inom den synliga flikraden.

**Användare:** `only.admin` (Admin utan dataskyddsroll).

**Förutsättningar:** Använd skrivbordsvyn vid cirka 1440 pixlars bredd.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Administratören når administrationsflikarna.
Dataskyddsflikarna är dolda för kontot.
[entrypoint.spec.ts](../../tests/integration/admin/entrypoint.spec.ts)
”chromium > admin entrypoint (desktop) > admin-only permissions > AUTH-16:
keeps the Admin Center tabs within their desktop container for an Admin-only
account”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/entrypoint.spec.ts",
    "caseId": "AUTH-16",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Administratören når administrationsflikarna. Dataskyddsflikarna är dolda för kontot."
  },
  "reference": "Använd skrivbordsvyn vid cirka 1440 pixlars bredd.",
  "outcomes": [
    "Behörighetsöversyn och Åtgärdslogg ryms i flikraden utan sidledsrullning. Dataskydd och Arkivering visas inte för kontot."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in på svenska med kontot som har enbart rollen Admin. Öppna
   Admincenter i ett brett webbläsarfönster.
1. Gå till **Behörighetsöversyn** och **Åtgärdslogg** med Tab. Kontrollera att
   hela fliken syns.
1. Sök bland de synliga flikarna efter **Arkivering** och **Dataskydd**.

**Förväntat resultat:**

- Behörighetsöversyn och Åtgärdslogg ryms i flikraden utan sidledsrullning.
  Dataskydd och Arkivering visas inte för kontot.

<a id="authz-19"></a>

### AUTHZ-19: neka Admincenter för kontot med enbart granskarroll

**Syfte:** neka Admincenter för kontot med enbart granskarroll.

**Användare:** `rita.reviewer` (Reviewer).

**Förutsättningar:** Följ områdets förberedelse och använd tillfälliga
testdata för ändringar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Granskaren ser sidan för nekad åtkomst till
Admincenter.
[permissions.spec.ts](../../tests/integration/admin/permissions.spec.ts)
”chromium > admin center permissions > AUTHZ-19: reviewer-only users get the
Admin Center access-denied surface”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/permissions.spec.ts",
    "caseId": "AUTHZ-19",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren ser sidan för nekad åtkomst till Admincenter."
  },
  "reference": "Följ områdets förberedelse och använd tillfälliga testdata för ändringar.",
  "outcomes": [
    "Sidan visar ”Du saknar behörighet till Administrationscenter”. Inga administrationsflikar visas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som granskare.
1. Öppna `/sv/admin?tab=accessReview` och läs huvudrubriken. Kontrollera om
   någon flik går att öppna.

**Förväntat resultat:**

- Sidan visar ”Du saknar behörighet till Administrationscenter”. Inga
  administrationsflikar visas.

<a id="authz-20"></a>

### AUTHZ-20: visa publicerat krav i skrivskyddat läge för konto utan uppdrag

**Syfte:** visa publicerat krav i skrivskyddat läge för konto utan uppdrag.

**Användare:** `noah.noroles`.

**Förutsättningar:** Följ områdets förberedelse och använd tillfälliga
testdata för ändringar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Den publicerade versionen går att läsa utan
åtgärder för att ändra dess status.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > forbidden requirement specification surface > AUTHZ-20: shows
published requirement detail as read-only without lifecycle controls”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "caseId": "AUTHZ-20",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Den publicerade versionen går att läsa utan åtgärder för att ändra dess status."
  },
  "reference": "Följ områdets förberedelse och använd tillfälliga testdata för ändringar.",
  "outcomes": [
    "Kravtexten och **Dela** visas. Sidan förklarar att innehållet och livscykeln inte kan ändras. **Redigera krav** och **Arkivera** saknas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som Noah, öppna kravbiblioteket och välj ett publicerat krav utan
   egen tilldelning.
1. Öppna kravets helsida. Läs meddelandet om åtkomst och kontrollera vilka
   åtgärder som visas.

**Förväntat resultat:**

- Kravtexten och **Dela** visas. Sidan förklarar att innehållet och livscykeln
  inte kan ändras. **Redigera krav** och **Arkivera** saknas.

<a id="authz-12"></a>

### AUTHZ-12: hindra kravområdesmedförfattaren från att delegera åtkomst

**Syfte:** hindra kravområdesmedförfattaren från att delegera åtkomst.

**Användare:** `cora.coauthor` (kravområdesmedförfattare).

**Förutsättningar:** Följ områdets förberedelse och använd tillfälliga
testdata för ändringar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Kravområdesmedförfattaren får inte delegera
åtkomst till området.
[03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
”chromium > AUTHZ-12: requirement area co-authors cannot delegate area
access”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
    "caseId": "AUTHZ-12",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Kravområdesmedförfattaren får inte delegera åtkomst till området."
  },
  "reference": "Följ områdets förberedelse och använd tillfälliga testdata för ändringar.",
  "outcomes": [
    "Kravområdets översikt och tillåtna uppgifter går att läsa. Medförfattaren får ingen åtgärd för att ändra tilldelningar."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som Cora och öppna **Kravområden**. Sök fram området där Cora är
   medförfattare.
1. Kontrollera om **Hantera medförfattare** visas. Välj **Redigera** vid
   området och läs vem som är kravområdesägare. Kontrollera om knappen
   **Hämta** visas där. Välj **Avbryt**.

**Förväntat resultat:**

- Kravområdets översikt och tillåtna uppgifter går att läsa. Medförfattaren
  får ingen åtgärd för att ändra tilldelningar.

<a id="authz-13"></a>

### AUTHZ-13: öppna både administrations- och dataskyddsflikar med kombinerad roll

**Syfte:** öppna både administrations- och dataskyddsflikar med kombinerad
roll.

**Användare:** `ada.admin` (Admin och dataskyddshandläggare).

**Förutsättningar:** Följ områdets förberedelse och använd tillfälliga
testdata för ändringar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Ada har tillgång till både administrationsflikar
och dataskyddsflikar.
[08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
”chromium > Admin users with PrivacyOfficer can reach both Admin and privacy
surfaces > AUTHZ-13: Ada can use Admin tabs and PrivacyOfficer-only tabs”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/08-admin.spec.ts",
    "caseId": "AUTHZ-13",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ada har tillgång till både administrationsflikar och dataskyddsflikar."
  },
  "reference": "Följ områdets förberedelse och använd tillfälliga testdata för ändringar.",
  "outcomes": [
    "Kontot kan öppna bland annat **Identitet**, **Inställningar**, **Behörighetsöversyn**, **Arkivering**, **Dataskydd** och **Åtgärdslogg**."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som Ada och öppna Admincenter på svenska.
1. Välj i tur och ordning **Identitet**, **Inställningar**,
   **Behörighetsöversyn**, **Arkivering**, **Dataskydd** och **Åtgärdslogg**.
   Läs rubriken när varje flik öppnas.

**Förväntat resultat:**

- Kontot kan öppna bland annat **Identitet**, **Inställningar**,
  **Behörighetsöversyn**, **Arkivering**, **Dataskydd** och **Åtgärdslogg**.

<a id="authz-14"></a>

### AUTHZ-14: förhandsgranska och exportera en annan persons uppgifter som dataskyddshandläggare

**Syfte:** förhandsgranska och exportera en annan persons uppgifter som
dataskyddshandläggare.

**Användare:** `disa.privacy` (dataskyddshandläggare).

**Förutsättningar:** Använd enbart testpersonens syntetiska uppgifter.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Dataskyddshandläggaren kan förhandsgranska och
exportera en annan persons uppgifter.
[10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
”chromium > PrivacyOfficer users can run the cross-user privacy flow >
AUTHZ-14: previews and exports another person from Admin Center privacy”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
    "caseId": "AUTHZ-14",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Dataskyddshandläggaren kan förhandsgranska och exportera en annan persons uppgifter."
  },
  "reference": "Använd enbart testpersonens syntetiska uppgifter.",
  "outcomes": [
    "Förhandsgranskningen gäller den valda testpersonen. JSON-exporten avser samma person och kan öppnas från dataskyddsfliken."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna **Dataskydd** i Admincenter. Sök på Linnéas test-HSA-id
   `SE5560000001-linneab`.
1. Välj **Förhandsgranska** och kontrollera vilket HSA-id resultatet avser.
   Hämta JSON-exporten och jämför målidentiteten med förhandsgranskningen.

**Förväntat resultat:**

- Förhandsgranskningen gäller den valda testpersonen. JSON-exporten avser
  samma person och kan öppnas från dataskyddsfliken.

<a id="authz-15"></a>

### AUTHZ-15: hindra medförfattare från att registrera det första avtalet

**Syfte:** hindra medförfattare från att registrera det första avtalet.

**Användare:** `signe.speccoauthor`.

**Förutsättningar:** Låt Petra skapa ett tillfälligt kravunderlag utan avtal.
Tilldela Signe som medförfattare och anteckna underlagets adress. Ta bort
underlaget efter provet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
tilldelade ansvarige. Den andra testpersonen nekas. Testpersonen kan inte
registrera det första avtalet.
[12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
”chromium > AUTHZ-15: specificationCoauthor cannot register the first
agreement”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
    "caseId": "AUTHZ-15",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas. Testpersonen kan inte registrera det första avtalet."
  },
  "reference": "Låt Petra skapa ett tillfälligt kravunderlag utan avtal. Tilldela Signe som medförfattare och anteckna underlagets adress. Ta bort underlaget efter provet.",
  "outcomes": [
    "Kontot kan läsa kravunderlaget. Avtalsväljaren visar **None** och åtgärden **Register agreement** saknas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Byt till engelska och öppna det tillfälliga kravunderlaget.
1. Om du kan läsa sidhuvudet, välj **Expand header** och läs avtalsväljaren.
   Kontrollera om åtgärden **Register agreement** finns.

**Förväntat resultat:**

- Kontot kan läsa kravunderlaget. Avtalsväljaren visar **None** och åtgärden
  **Register agreement** saknas.

<a id="authz-16"></a>

### AUTHZ-16: hindra granskare från att registrera det första avtalet

**Syfte:** hindra granskare från att registrera det första avtalet.

**Användare:** `rita.reviewer`.

**Förutsättningar:** Låt Petra skapa ett tillfälligt kravunderlag utan avtal.
Tilldela Signe som medförfattare och anteckna underlagets adress. Ta bort
underlaget efter provet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
tilldelade ansvarige. Den andra testpersonen nekas. Testpersonen kan inte
registrera det första avtalet.
[12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
”chromium > AUTHZ-16: reviewer cannot register the first agreement”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
    "caseId": "AUTHZ-16",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas. Testpersonen kan inte registrera det första avtalet."
  },
  "reference": "Låt Petra skapa ett tillfälligt kravunderlag utan avtal. Tilldela Signe som medförfattare och anteckna underlagets adress. Ta bort underlaget efter provet.",
  "outcomes": [
    "Kontot kan läsa kravunderlaget. Avtalsväljaren visar **None** och åtgärden **Register agreement** saknas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Byt till engelska och öppna det tillfälliga kravunderlaget.
1. Om du kan läsa sidhuvudet, välj **Expand header** och läs avtalsväljaren.
   Kontrollera om åtgärden **Register agreement** finns.

**Förväntat resultat:**

- Kontot kan läsa kravunderlaget. Avtalsväljaren visar **None** och åtgärden
  **Register agreement** saknas.

<a id="authz-17"></a>

### AUTHZ-17: Neka administratör utan tilldelning att registrera avtal

**Syfte:** Neka administratör utan tilldelning att registrera avtal.

**Användare:** `only.admin`.

**Förutsättningar:** Låt Petra skapa ett tillfälligt kravunderlag utan avtal.
Tilldela Signe som medförfattare och anteckna underlagets adress. Ta bort
underlaget efter provet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
tilldelade ansvarige. Den andra testpersonen nekas. Testpersonen kan inte
registrera det första avtalet.
[12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
”chromium > AUTHZ-17: adminOnly cannot register the first agreement”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
    "caseId": "AUTHZ-17",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas. Testpersonen kan inte registrera det första avtalet."
  },
  "reference": "Låt Petra skapa ett tillfälligt kravunderlag utan avtal. Tilldela Signe som medförfattare och anteckna underlagets adress. Ta bort underlaget efter provet.",
  "outcomes": [
    "Kontot kan läsa kravunderlaget. Avtalsväljaren visar **None** och åtgärden **Register agreement** saknas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Byt till engelska och öppna det tillfälliga kravunderlaget.
1. Om du kan läsa sidhuvudet, välj **Expand header** och läs avtalsväljaren.
   Kontrollera om åtgärden **Register agreement** finns.

**Förväntat resultat:**

- Kontot kan läsa kravunderlaget. Avtalsväljaren visar **None** och åtgärden
  **Register agreement** saknas.

<a id="authz-18"></a>

### AUTHZ-18: hindra användare utan roll från att registrera det första avtalet

**Syfte:** hindra användare utan roll från att registrera det första avtalet.

**Användare:** `noah.noroles`.

**Förutsättningar:** Låt Petra skapa ett tillfälligt kravunderlag utan avtal.
Tilldela Signe som medförfattare och anteckna underlagets adress. Ta bort
underlaget efter provet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
tilldelade ansvarige. Den andra testpersonen nekas. Testpersonen kan inte
registrera det första avtalet.
[12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
”chromium > AUTHZ-18: noRoles cannot register the first agreement”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
    "caseId": "AUTHZ-18",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas. Testpersonen kan inte registrera det första avtalet."
  },
  "reference": "Låt Petra skapa ett tillfälligt kravunderlag utan avtal. Tilldela Signe som medförfattare och anteckna underlagets adress. Ta bort underlaget efter provet.",
  "outcomes": [
    "Sidan visar ”You do not have access to this requirements specification”. Åtgärden **Register agreement** saknas."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna det tillfälliga kravunderlaget via den engelska adressen. Läs
   huvudrubriken och kontrollera vilka avtalsåtgärder som visas.

**Förväntat resultat:**

- Sidan visar ”You do not have access to this requirements specification”.
  Åtgärden **Register agreement** saknas.

<a id="auth-20"></a>

### AUTH-20: Led en utloggad besökare till inloggningen

**Syfte:** Led en utloggad besökare till inloggningen.

**Användare:** Utloggad besökare.

**Förutsättningar:** Använd ett privat fönster i den produktionslika
testmiljön.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · användarflöde. Den skyddade sidan leder en anonym
besökare till inloggning.
[security.spec.ts](../../tests/integration/authentication/security.spec.ts)
”chromium > signed-out auth boundary > AUTH-20: protected page paths redirect
signed-out browsers to login”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/security.spec.ts",
    "caseId": "AUTH-20",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Den skyddade sidan leder en anonym besökare till inloggning."
  },
  "reference": "Använd ett privat fönster i den produktionslika testmiljön.",
  "outcomes": [
    "Båda adresserna leder till inloggning."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna `/sv/requirements` och kontrollera vilken sida som visas.
1. Öppna `/sv/requirements/policy.v2` i ett nytt privat fönster. Kontrollera
   sidan igen.

**Förväntat resultat:**

- Båda adresserna leder till inloggning.

<a id="auth-18"></a>

### AUTH-18: Logga in på mobil och öppna kravbiblioteket från menyn

**Syfte:** Logga in på mobil och öppna kravbiblioteket från menyn.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd ett utloggat webbläsarfönster i mobilbredd, cirka
375 pixlar.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · användarflöde. Inloggningen med Keycloak ger tillgång till
kravbiblioteket på mobilen.
[mobile-smoke.spec.ts](../../tests/integration/navigation/mobile-smoke.spec.ts)
”chromium > AUTH-18: mobile sign-in, navigation, and requirements-library
access”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/navigation/mobile-smoke.spec.ts",
    "caseId": "AUTH-18",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Inloggningen med Keycloak ger tillgång till kravbiblioteket på mobilen."
  },
  "reference": "Använd ett utloggat webbläsarfönster i mobilbredd, cirka 375 pixlar.",
  "outcomes": [
    "Efter inloggning visas listan över krav. Länken i mobilmenyn öppnar samma kravbibliotek och listan är tillgänglig."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Öppna `/sv/requirements` och logga in. Vänta tills listan över krav syns.
1. Välj **Öppna meny** och sedan **Kravbibliotek**. Kontrollera listan igen.

**Förväntat resultat:**

- Efter inloggning visas listan över krav. Länken i mobilmenyn öppnar samma
  kravbibliotek och listan är tillgänglig.

<a id="auth-19"></a>

### AUTH-19: Återuppta inloggningen när sessionskakans namn ändras

**Syfte:** Återuppta inloggningen när sessionskakans namn ändras.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd den produktionslika HTTPS-miljön med testprofiler
för en påbörjad inloggning och en tidigare session från före namnbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · användarflöde. Efter byte av sessionskaka kan
användaren logga in på nytt. Den avbrutna inloggningen går att försöka igen.
[login.spec.ts](../../tests/integration/authentication/login.spec.ts)
”chromium > login flow > AUTH-19: secure cookie cutover requires fresh login
and retries interrupted login”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/login.spec.ts",
    "caseId": "AUTH-19",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Efter byte av sessionskaka kan användaren logga in på nytt. Den avbrutna inloggningen går att försöka igen."
  },
  "reference": "Använd den produktionslika HTTPS-miljön med testprofiler för en påbörjad inloggning och en tidigare session från före namnbytet.",
  "outcomes": [
    "Det avbrutna försöket visar en väg till ny inloggning. Den tidigare sessionskakan ger ingen åtkomst. Ny inloggning återställer åtkomsten, och den äldre kakan löper ut vid sin ursprungliga tidpunkt."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Fortsätt inloggningen som startades före namnbytet. Läs felkoden
   `login_state_cookie_missing` på felsidan. Välj **Försök logga in igen** och
   slutför inloggningen.
2. Öppna kravbiblioteket med profilen som bara har den gamla sessionskakan.
   Följ den nya inloggningen och kontrollera att kravbiblioteket öppnas.
3. Kontrollera i webbläsarens lagringspanel att inloggningen använde det nya
   namnet och att den äldre kakans giltighetstid är densamma som före
   namnbytet.

**Förväntat resultat:**

- Det avbrutna försöket visar en väg till ny inloggning. Den tidigare
  sessionskakan ger ingen åtkomst. Ny inloggning återställer åtkomsten, och
  den äldre kakan löper ut vid sin ursprungliga tidpunkt.

<a id="auth-22"></a>

### AUTH-22: Öppna offentliga filer och API-dokumentation före inloggning

**Syfte:** Öppna offentliga filer och API-dokumentation före inloggning.

**Användare:** Utloggad besökare.

**Förutsättningar:** Använd ett privat fönster i den produktionslika miljön.
Öppna nätverksfliken i webbläsarens utvecklarverktyg.

**Kräver mänsklig observation:** Öppna de offentliga resurserna i ett privat
fönster och kontrollera vilket innehåll webbläsaren visar före inloggning.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Öppna de offentliga resurserna i ett privat fönster och kontrollera vilket innehåll webbläsaren visar före inloggning."
  },
  "reference": "Använd ett privat fönster i den produktionslika miljön. Öppna nätverksfliken i webbläsarens utvecklarverktyg.",
  "outcomes": [
    "De offentliga adresserna visar avsett innehåll före inloggning. Dokumentationen går att läsa och felsidan visas med sina tillhörande resurser."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "caseId": "AUTH-22",
      "kind": "api",
      "coverage": "partial",
      "purpose": "De särskilt granskade publika resurserna kan hämtas anonymt."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · API-kontroll. De särskilt granskade publika
  resurserna kan hämtas anonymt.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-out auth boundary > AUTH-22: reviewed public assets and
  Next.js framework resources stay anonymous”.

**Steg:**

1. Öppna `/build.json`, `/logo-small.png`, `/robots.txt` och `/sitemap.xml` i
   ett privat fönster. Läs byggversionen och kontrollera innehållet i varje
   fil.
2. Öppna `/api-docs/hsa-person-lookup/` och se att adressen leder vidare till
   `/api-docs/hsa-person-lookup/index.html`. Läs rubriken **Kravhantering HSA
   Person Lookup Facade** och öppna en del av specifikationen.
3. Läs i nätverkspanelen att skript och stilfiler laddades. Öppna också
   `/auth/error?locale=sv&code=invalid_callback_request` och kontrollera att
   webbläsaren visar felsidan.

**Förväntat resultat:**

- De offentliga adresserna visar avsett innehåll före inloggning.
  Dokumentationen går att läsa och felsidan visas med sina tillhörande
  resurser.

<a id="auth-23"></a>

### AUTH-23: Kontrollera sidans säkerhetspolicy för en adress med punkt

**Syfte:** Kontrollera sidans säkerhetspolicy för en adress med punkt.

**Användare:** `ada.admin`.

**Förutsättningar:** Logga in i den produktionslika miljön och öppna
nätverksfliken i webbläsarens utvecklarverktyg.

**Kräver mänsklig observation:** Kontrollera i nätverkspanelen att svaret för
den öppna sidan har samma säkerhetspolicy som granskades i den produktionslika
körningen.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Kontrollera i nätverkspanelen att svaret för den öppna sidan har samma säkerhetspolicy som granskades i den produktionslika körningen."
  },
  "reference": "Logga in i den produktionslika miljön och öppna nätverksfliken i webbläsarens utvecklarverktyg.",
  "outcomes": [
    "Adressen behåller `policy.v2`. Dokumentets svar innehåller en skriptregel med ett engångsvärde och en regel som hindrar andra sidor från att bädda in dokumentet."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "caseId": "AUTH-23",
      "kind": "technical",
      "coverage": "partial",
      "purpose": "Även en sidadress med punkt passerar säkerhetskontrollerna för den inloggade användaren."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · teknisk kontroll. Även en sidadress med punkt
  passerar säkerhetskontrollerna för den inloggade användaren.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-in auth boundary > AUTH-23: authenticated dotted page
  paths receive proxy security processing”.

**Steg:**

1. Öppna `/sv/requirements/policy.v2`. Kontrollera adressen efter att sidan
   har laddats.
1. Välj dokumentets svar i nätverksfliken och läs `Content-Security-Policy`.
   Kontrollera reglerna `script-src` och `frame-ancestors`.

**Förväntat resultat:**

- Adressen behåller `policy.v2`. Dokumentets svar innehåller en skriptregel
  med ett engångsvärde och en regel som hindrar andra sidor från att bädda in
  dokumentet.

<a id="auth-24"></a>

### AUTH-24: Kontrollera att en ändring från en annan webbplats nekas

**Syfte:** Kontrollera att en ändring från en annan webbplats nekas.

**Användare:** Granskare med åtkomst till testresultaten.

**Förutsättningar:** Öppna den senaste testrapporten från den produktionslika
miljön för versionen som granskas.

**Kräver mänsklig observation:** Läs kontrollens utfall i den färdiga
testrapporten. Bekräfta att tjänsten avvisade ändringen på grund av att den
kom från en annan webbplats.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "humanObservation": {
    "kind": "manual-check",
    "observation": "Läs kontrollens utfall i den färdiga testrapporten. Bekräfta att tjänsten avvisade ändringen på grund av att den kom från en annan webbplats."
  },
  "reference": "Öppna den senaste testrapporten från den produktionslika miljön för versionen som granskas.",
  "outcomes": [
    "Den produktionslika kontrollen godkänns när tjänsten svarar 403 och uttryckligen anger att begäran från den andra webbplatsen nekades."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "caseId": "AUTH-24",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Tjänsten avvisar ändringen när begäran saknar rätt avsändaruppgifter."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · API-kontroll. Tjänsten avvisar ändringen när begäran
  saknar rätt avsändaruppgifter.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-in auth boundary > AUTH-24: cross-origin mutating REST
  requests are rejected”.

**Steg:**

1. Sök efter AUTH-24 i rapporten.
1. Läs utfallet för försöket att ändra en post från en annan webbplats.
   Anteckna rapportens version och om scenariot godkändes, misslyckades eller
   saknas.

**Förväntat resultat:**

- Den produktionslika kontrollen godkänns när tjänsten svarar 403 och
  uttryckligen anger att begäran från den andra webbplatsen nekades.

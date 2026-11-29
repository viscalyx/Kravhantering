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

Produktionslik miljö · del av användarflödet. Inloggningen sätter
sessionskakan som gäller för den produktionslika miljön.
[login.spec.ts](../../tests/integration/authentication/login.spec.ts)
”chromium > login flow > AUTH-01/AUTH-02: signs in with the effective cookies
and clears the session on logout”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/login.spec.ts",
    "title": "chromium > login flow > AUTH-01/AUTH-02: signs in with the effective cookies and clears the session on logout",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Inloggningen sätter sessionskakan som gäller för den produktionslika miljön."
  },
  "reference": "Ha en utloggad webbläsarprofil tillgänglig. Starta den lokala inloggningstjänsten enligt områdets förberedelser.",
  "outcomes": [
    "Kravbiblioteket visas och användarmenyn visar Admin-behörighet. I HTTP-utveckling används `kravhantering_session` eller ett giltigt eget namn. I säkra byggen används `__Host-` för både sessionen och inloggningsläget; inloggningsläget förbrukas när inloggningen slutförs. Kontrollera även ett eget konfigurerat namn."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/navigation/mobile-smoke.spec.ts",
      "title": "chromium > AUTH-01/NAV-01/REQ-01: mobile sign-in, navigation, and requirements-library access",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Inloggningen med Keycloak ger tillgång till kravbiblioteket på mobilen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/login.spec.ts",
      "title": "chromium > login flow > AUTH-01/AUTH-09: secure cookie cutover requires fresh login and retries interrupted login",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Efter byte av sessionskaka kan användaren logga in på nytt."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Inloggningen med Keycloak ger tillgång till
  kravbiblioteket på mobilen.
  [mobile-smoke.spec.ts](../../tests/integration/navigation/mobile-smoke.spec.ts)
  ”chromium > AUTH-01/NAV-01/REQ-01: mobile sign-in, navigation, and
  requirements-library access”.
- Produktionslik miljö · användarflöde. Efter byte av sessionskaka kan
  användaren logga in på nytt.
  [login.spec.ts](../../tests/integration/authentication/login.spec.ts)
  ”chromium > login flow > AUTH-01/AUTH-09: secure cookie cutover requires fresh
  login and retries interrupted login”.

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

Vid byte av effektivt cookienamn: öppna applikationen med enbart den äldre
sessionscookien och bekräfta att ny inloggning krävs. Slutför inloggningen
och kontrollera att åtkomsten återställs. Äldre cookies behåller sin
ursprungliga livslängd och löper ut naturligt.

<a id="auth-02"></a>

### AUTH-02: logga ut och kräv inloggning på skyddade sidor

**Syfte:** Säkerställa att utloggning tar bort åtkomst till skyddade vyer.

**Användare:** `ada.admin`.

**Förutsättningar:** Ha en utloggad webbläsarprofil tillgänglig. Starta den
lokala inloggningstjänsten enligt områdets förberedelser.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · del av användarflödet. Efter utloggning från
Admincenter kräver skyddade sidor ny inloggning.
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
  "reference": "Ha en utloggad webbläsarprofil tillgänglig. Starta den lokala inloggningstjänsten enligt områdets förberedelser.",
  "outcomes": [
    "Popupen förblir öppen när pekaren förs från navigeringslisten över mellanrummet till popupen. Sessionen är borttagen och både vanliga skyddade arbetsytor och skyddade dynamiska sökvägar med punkter skickar användaren till inloggning innan ny åtkomst ges. Den effektiva sessionscookien tas bort vid utloggning även i säkra byggen och med eget namn."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/login.spec.ts",
      "title": "chromium > login flow > AUTH-01/AUTH-02: signs in with the effective cookies and clears the session on logout",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Utloggningen tar bort den giltiga sessionen."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "title": "chromium > signed-out auth boundary > AUTH-02: browser navigation to /sv/requirements reaches the login flow",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den skyddade sidan leder en anonym besökare till inloggning."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "title": "chromium > signed-out auth boundary > AUTH-02: browser navigation to /sv/requirements/policy.v2 reaches the login flow",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den skyddade sidan leder en anonym besökare till inloggning."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "title": "chromium > signed-in auth boundary > AUTH-02: authenticated dotted page paths receive proxy security processing",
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

- Produktionslik miljö · användarflöde. Utloggningen tar bort den giltiga
  sessionen.
  [login.spec.ts](../../tests/integration/authentication/login.spec.ts)
  ”chromium > login flow > AUTH-01/AUTH-02: signs in with the effective cookies
  and clears the session on logout”.
- Produktionslik miljö · användarflöde. Den skyddade sidan leder en anonym
  besökare till inloggning.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-out auth boundary > AUTH-02: browser navigation to
  /sv/requirements reaches the login flow”.
- Produktionslik miljö · användarflöde. Den skyddade sidan leder en anonym
  besökare till inloggning.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-out auth boundary > AUTH-02: browser navigation to
  /sv/requirements/policy.v2 reaches the login flow”.
- Produktionslik miljö · teknisk kontroll. Även en sidadress med punkt passerar
  säkerhetskontrollerna för den inloggade användaren.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-in auth boundary > AUTH-02: authenticated dotted page paths
  receive proxy security processing”.

**Steg:**

1. Logga in och öppna `/sv/admin`.
1. För pekaren över användarmenyn i navigeringslisten så att popupen
   **Kontouppgifter** öppnas.
1. För pekaren till popupen och klicka på **Logga ut**.
1. Öppna en skyddad arbetsyta, till exempel `/sv/requirements`.
1. Öppna en skyddad dynamisk sökväg som innehåller en punkt, till exempel
   `/sv/requirements/policy.v2`.

**Förväntat resultat:**

- Popupen förblir öppen när pekaren förs från
  navigeringslisten över mellanrummet till popupen. Sessionen är borttagen och
  både vanliga skyddade arbetsytor och skyddade dynamiska sökvägar med punkter
  skickar användaren till inloggning innan ny åtkomst ges. Den effektiva
  sessionscookien tas bort vid utloggning även i säkra byggen och med eget namn.

<a id="auth-03"></a>

### AUTH-03: anonym API-begäran ger JSON 401

**Syfte:** Bekräfta att skyddade API:er returnerar maskinläsbart 401-svar
samtidigt som granskade publika resurser förblir tillgängliga.

**Användare:** Ingen inloggad användare.

**Förutsättningar:** Ha en utloggad webbläsarprofil tillgänglig. Starta den
lokala inloggningstjänsten enligt områdets förberedelser.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · API-kontroll. Skyddade anrop ger 401 i JSON.
Sessionskontrollen lämnar bara uppgift om anonym status.
[security.spec.ts](../../tests/integration/authentication/security.spec.ts)
”chromium > signed-out auth boundary > AUTH-03: protected API requests return
401 JSON while auth/me stays a safe anonymous probe”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/security.spec.ts",
    "title": "chromium > signed-out auth boundary > AUTH-03: protected API requests return 401 JSON while auth/me stays a safe anonymous probe",
    "kind": "api",
    "coverage": "partial",
    "purpose": "Skyddade anrop ger 401 i JSON. Sessionskontrollen lämnar bara uppgift om anonym status."
  },
  "reference": "Ha en utloggad webbläsarprofil tillgänglig. Starta den lokala inloggningstjänsten enligt områdets förberedelser.",
  "outcomes": [
    "`/api/auth/me` svarar HTTP 200 med `{ \"authenticated\": false }`. Skyddade API:er svarar HTTP 401 med JSON-body. Ingen HTML-login returneras från API-anropet. De granskade publika resurserna returnerar sina avsedda JSON-, bild-, text-, XML- och HTML-innehåll utan inloggningsomdirigering. Swagger-sidan visar en läsbar och navigerbar specifikation. Auth-felsidan renderas med sina Next.js-resurser."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "title": "chromium > signed-out auth boundary > AUTH-03: reviewed public assets and Next.js framework resources stay anonymous",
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

- Produktionslik miljö · API-kontroll. De särskilt granskade publika resurserna
  kan hämtas anonymt.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-out auth boundary > AUTH-03: reviewed public assets and
  Next.js framework resources stay anonymous”.

**Steg:**

1. Logga ut ur applikationen.
1. Kör `scripts/dev-curl.sh /api/auth/me -i -H 'Cookie:'` och bekräfta att
   sessionskontrollen är maskinläsbar utan HTML-redirect.
1. Kör `scripts/dev-curl.sh /api/requirements -i -H 'Cookie:'`.
1. Hämta `/build.json`, `/logo-small.png`, `/robots.txt`, `/sitemap.xml` och
   `/api-docs/hsa-person-lookup/` utan sessionscookie. Bekräfta att
   Swagger-sökvägen omdirigerar till
   `/api-docs/hsa-person-lookup/index.html`.
1. Öppna Swagger-sidan och bekräfta att rubriken
   **Kravhantering HSA Person Lookup Facade** visas och att specifikationen går
   att läsa och navigera utan inloggning.
1. Öppna `/auth/error?locale=sv&code=invalid_callback_request` i den utloggade
   webbläsarsessionen.

**Förväntat resultat:**

- `/api/auth/me` svarar HTTP 200 med
  `{ "authenticated": false }`. Skyddade API:er svarar HTTP 401 med JSON-body.
  Ingen HTML-login returneras från API-anropet. De granskade publika resurserna
  returnerar sina avsedda JSON-, bild-, text-, XML- och HTML-innehåll utan
  inloggningsomdirigering. Swagger-sidan visar en läsbar och navigerbar
  specifikation. Auth-felsidan renderas med sina Next.js-resurser.

<a id="auth-04"></a>

### AUTH-04: sessionsprojektion döljer råa tokenvärden

**Syfte:** Kontrollera att `/api/auth/me` bara visar säkra sessionsfält.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · API-kontroll. Sessionssvaret innehåller bara de
uppgifter som får lämnas ut.
[security.spec.ts](../../tests/integration/authentication/security.spec.ts)
”chromium > signed-in auth boundary > AUTH-04: auth/me returns only the safe
session projection”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/security.spec.ts",
    "title": "chromium > signed-in auth boundary > AUTH-04: auth/me returns only the safe session projection",
    "kind": "api",
    "coverage": "partial",
    "purpose": "Sessionssvaret innehåller bara de uppgifter som får lämnas ut."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Svaret visar autentisering, HSA-id och roller men inte råa access-, refresh- eller id-tokenvärden."
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Steg:**

1. Logga in som `ada.admin`.
1. Kör `DEV_LOGIN_USER=ada.admin scripts/dev-curl.sh /api/auth/me`.
1. Kontrollera svarets fält.

**Förväntat resultat:**

- Svaret visar autentisering, HSA-id och roller men inte
  råa access-, refresh- eller id-tokenvärden.

<a id="auth-05"></a>

### AUTH-05: Admin kommer åt Admincenter

**Syfte:** Bekräfta positiv behörighet för global roll `Admin`.

**Användare:** `ada.admin`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Administratören ser sidrubriken på det
valda språket.
[entrypoint.spec.ts](../../tests/integration/admin/entrypoint.spec.ts)
”chromium > AUTH-05: admin page loads for sv”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/entrypoint.spec.ts",
    "title": "chromium > AUTH-05: admin page loads for sv",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Administratören ser sidrubriken på det valda språket."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Admincenter laddar och Admin-flikar är användbara."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/admin/entrypoint.spec.ts",
      "title": "chromium > AUTH-05: admin page loads for en",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Administratören ser sidrubriken på det valda språket."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/admin/entrypoint.spec.ts",
      "title": "chromium > admin entrypoint (desktop) > AUTH-05: side navigation settings link opens the Swedish admin center",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Inställningslänken i navigationen öppnar svenska Admincenter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/admin/entrypoint.spec.ts",
      "title": "chromium > admin entrypoint (mobile) > AUTH-05: side navigation settings link opens the Swedish admin center",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Inställningslänken i navigationen öppnar svenska Admincenter."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Administratören ser sidrubriken på det valda
  språket.
  [entrypoint.spec.ts](../../tests/integration/admin/entrypoint.spec.ts)
  ”chromium > AUTH-05: admin page loads for en”.
- Utveckling · användarflöde. Inställningslänken i navigationen öppnar svenska
  Admincenter.
  [entrypoint.spec.ts](../../tests/integration/admin/entrypoint.spec.ts)
  ”chromium > admin entrypoint (desktop) > AUTH-05: side navigation settings
  link opens the Swedish admin center”.
- Utveckling · användarflöde. Inställningslänken i navigationen öppnar svenska
  Admincenter.
  [entrypoint.spec.ts](../../tests/integration/admin/entrypoint.spec.ts)
  ”chromium > admin entrypoint (mobile) > AUTH-05: side navigation settings link
  opens the Swedish admin center”.

**Steg:**

1. Logga in som `ada.admin`.
1. Öppna `/sv/admin`.
1. Välj fliken `Taxonomi`.
1. Gör en ofarlig kontroll, till exempel att statusar och taxonomier listas.

**Förväntat resultat:**

- Admincenter laddar och Admin-flikar är användbara.

<a id="auth-06"></a>

### AUTH-06: Admin utan dataskyddsroll kan inte använda dataskyddsflikar

**Syfte:** Kontrollera att `Admin` inte automatiskt ger dataskyddsbehörighet.

**Användare:** `only.admin`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Administratören når
administrationsflikarna. Dataskyddsflikarna är dolda för kontot.
[entrypoint.spec.ts](../../tests/integration/admin/entrypoint.spec.ts)
”chromium > admin entrypoint (desktop) > admin-only permissions > AUTH-06:
keeps Swedish Admin tabs reachable while privacy tabs are hidden”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/entrypoint.spec.ts",
    "title": "chromium > admin entrypoint (desktop) > admin-only permissions > AUTH-06: keeps Swedish Admin tabs reachable while privacy tabs are hidden",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Administratören når administrationsflikarna. Dataskyddsflikarna är dolda för kontot."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Admin-ytor fungerar. Flikarna `Arkivering` och `Dataskydd` visas inte."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "title": "chromium > AUTHZ-08/AUTH-06/AUTH-10/AUTH-11/ADMIN-10: Admin keeps admin powers without PrivacyOfficer or Reviewer powers",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Kontot med enbart Admin kan administrera men saknar dataskyddshandläggarens och granskarens befogenheter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "title": "chromium > AUTHZ-08/AUTH-06/AUTH-11: Admin Center tab permissions for Admin-only users > AUTHZ-08/AUTH-06/AUTH-11: shows Admin tabs while PrivacyOfficer-only tabs stay hidden",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Administrationsflikarna visas för kontot med enbart Admin. Dataskyddsflikarna är dolda."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · API-kontroll. Kontot med enbart Admin kan administrera men saknar
  dataskyddshandläggarens och granskarens befogenheter.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08/AUTH-06/AUTH-10/AUTH-11/ADMIN-10: Admin keeps admin
  powers without PrivacyOfficer or Reviewer powers”.
- Utveckling · användarflöde. Administrationsflikarna visas för kontot med
  enbart Admin. Dataskyddsflikarna är dolda.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08/AUTH-06/AUTH-11: Admin Center tab permissions for
  Admin-only users > AUTHZ-08/AUTH-06/AUTH-11: shows Admin tabs while
  PrivacyOfficer-only tabs stay hidden”.

**Steg:**

1. Logga in som `only.admin`.
1. Öppna `/sv/admin`.
1. Kontrollera att vanliga Admin-flikar visas.
1. Försök öppna dataskydds- eller gallringsytor som kräver
   `PrivacyOfficer`.

**Förväntat resultat:**

- Admin-ytor fungerar. Flikarna `Arkivering` och
  `Dataskydd` visas inte.

<a id="auth-07"></a>

### AUTH-07: Dataskyddshandläggare utan Adminbehörighet

**Syfte:** Kontrollera att `PrivacyOfficer` inte ger Adminbehörighet.

**Användare:** `disa.privacy`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Dataskyddshandläggaren kan förhandsgranska
och exportera en annan persons uppgifter.
[10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
”chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can run the
cross-user privacy flow > AUTHZ-10/AUTH-07/AUTH-11: previews and exports
another person from Admin Center privacy”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
    "title": "chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can run the cross-user privacy flow > AUTHZ-10/AUTH-07/AUTH-11: previews and exports another person from Admin Center privacy",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Dataskyddshandläggaren kan förhandsgranska och exportera en annan persons uppgifter."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "`Behörighetsöversyn` är startflik. `Arkivering` och `Dataskydd` visas och fungerar. Admin-only-flikar visas inte. En direktlänk till en Admin-only-flik ersätts med startfliken och visar att behörighet saknas."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "title": "chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can use privacy and access review without action log",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Dataskyddshandläggaren når dataskydd och åtkomstöversyn. Åtgärdsloggen är skyddad."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "title": "chromium > AUTHZ-10/AUTH-07/AUTH-11: Admin Center tab permissions for PrivacyOfficer users > AUTHZ-10/AUTH-07/AUTH-11: shows privacy tabs while Admin-only tabs stay hidden",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dataskyddsflikarna visas för handläggaren. Flikar som kräver Admin är dolda."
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
  ”chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can use privacy and
  access review without action log”.
- Utveckling · användarflöde. Dataskyddsflikarna visas för handläggaren. Flikar
  som kräver Admin är dolda.
  [10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
  ”chromium > AUTHZ-10/AUTH-07/AUTH-11: Admin Center tab permissions for
  PrivacyOfficer users > AUTHZ-10/AUTH-07/AUTH-11: shows privacy tabs while
  Admin-only tabs stay hidden”.

**Steg:**

1. Logga in som `disa.privacy`.
1. Öppna `/sv/admin` och kontrollera vilken flik som väljs först.
1. Öppna `/sv/admin?tab=privacy`.
1. Kör en förhandsgranskning av personuppgifter för ett känt HSA-id.
1. Försök öppna Admincenter-flikar som `Åtgärdslogg` eller `Taxonomi`.

**Förväntat resultat:**

- `Behörighetsöversyn` är startflik. `Arkivering` och
  `Dataskydd` visas och fungerar. Admin-only-flikar visas inte. En direktlänk
  till en Admin-only-flik ersätts med startfliken och visar att behörighet
  saknas.

<a id="auth-08"></a>

### AUTH-08: användare utan roll nekas privilegierat arbete

**Syfte:** Kontrollera negativ behörighet för användare utan global roll eller
ansvarstilldelning.

**Användare:** `noah.noroles`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. En användare utan global roll nekas
tillträde till Admincenter.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification
surface > AUTHZ-01/AUTH-08/AUTH-10/AUTH-11: denies Admin Center to users
without global roles”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "title": "chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification surface > AUTHZ-01/AUTH-08/AUTH-10/AUTH-11: denies Admin Center to users without global roles",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "En användare utan global roll nekas tillträde till Admincenter."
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

Produktionslik miljö · del av användarflödet. Den avbrutna inloggningen går
att försöka igen.
[login.spec.ts](../../tests/integration/authentication/login.spec.ts)
”chromium > login flow > AUTH-01/AUTH-09: secure cookie cutover requires fresh
login and retries interrupted login”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/login.spec.ts",
    "title": "chromium > login flow > AUTH-01/AUTH-09: secure cookie cutover requires fresh login and retries interrupted login",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Den avbrutna inloggningen går att försöka igen."
  },
  "reference": "Ha en utloggad webbläsarprofil tillgänglig. Starta den lokala inloggningstjänsten enligt områdets förberedelser.",
  "outcomes": [
    "Callback-sidan visar ett tydligt fel och användaren måste logga in på nytt."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/authentication/security.spec.ts",
      "title": "chromium > signed-out auth boundary > AUTH-09: invalid auth callback shows an error and leaves protected routes signed out",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Felaktigt inloggningssvar ger ett fel och de skyddade sidorna förblir stängda."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Produktionslik miljö · användarflöde. Felaktigt inloggningssvar ger ett fel
  och de skyddade sidorna förblir stängda.
  [security.spec.ts](../../tests/integration/authentication/security.spec.ts)
  ”chromium > signed-out auth boundary > AUTH-09: invalid auth callback shows an
  error and leaves protected routes signed out”.

**Steg:**

1. Öppna auth-callback med saknade eller felaktiga parametrar.
1. Kontrollera sidan som visas.
1. Öppna `/sv/requirements` efteråt.

**Förväntat resultat:**

- Callback-sidan visar ett tydligt fel och användaren måste
  logga in på nytt.

Vid byte av cookienamn under pågående inloggning: slutför en inloggning
som startats med det äldre inloggningslägets cookie. Bekräfta felet
`login_state_cookie_missing` och använd **Försök logga in igen**. Ny
inloggning ska lyckas utan att den äldre cookiens livslängd förlängs.

<a id="auth-10"></a>

### AUTH-10: behörighetsmatris för ansvarstilldelningar

**Syfte:** Köra en riktad manuell kontroll mot behörighetsmatrisens viktigaste
positiva och negativa gränser.

**Användare:** Alla roll- och ansvarspersoner i
[kontolistan](./forberedelser.md#konfigurerade-användare).

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Granskaren ser sidan för nekad åtkomst
till Admincenter.
[permissions.spec.ts](../../tests/integration/admin/permissions.spec.ts)
”chromium > admin center permissions > AUTHZ-09/AUTH-10/AUTH-11: reviewer-only
users get the Admin Center access-denied surface”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/permissions.spec.ts",
    "title": "chromium > admin center permissions > AUTHZ-09/AUTH-10/AUTH-11: reviewer-only users get the Admin Center access-denied surface",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren ser sidan för nekad åtkomst till Admincenter."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Varje fas visar att användaren bara får göra det som rollen eller ansvarstilldelningen uttryckligen medger. Otillåtna åtgärder på kravets detaljsida saknas eller är inaktiva redan i UI:t, och API:t nekar samma åtgärd där API-kontroll finns."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification surface > AUTHZ-01/AUTH-10/AUTH-11: shows responsible contact without content on desktop",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan tilldelning ser ansvarig kontaktperson utan att få tillgång till innehållet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification surface > AUTHZ-01/AUTH-10/AUTH-11: shows published requirement detail as read-only without lifecycle controls",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den publicerade versionen går att läsa utan åtgärder för att ändra dess status."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification surface > AUTHZ-01/AUTH-08/AUTH-10/AUTH-11: denies Admin Center to users without global roles",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan global roll nekas tillträde till Admincenter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/02-requirement-area-owner.spec.ts",
      "title": "chromium > AUTHZ-02/AUTH-10/AUTH-11/ADMIN-13: requirement area owners can manage their area and co-authors",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravområdesägaren kan hantera sitt område och dess medförfattare."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
      "title": "chromium > AUTHZ-03/AUTH-10/AUTH-11: requirement area co-authors can create requirements in assigned areas",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren kan skapa krav i det tilldelade området."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
      "title": "chromium > AUTHZ-03/AUTH-10/AUTH-11/ADMIN-13: requirement area co-authors cannot delegate area access",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravområdesmedförfattaren får inte delegera åtkomst till området."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/04-specification-responsible.spec.ts",
      "title": "chromium > NAV-02/AUTHZ-04/AUTH-10/AUTH-11: specification responsible users can manage assignments",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den ansvarige kan ändra tilldelningen och fliktiteln följer åtkomsten."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/05-specification-coauthor.spec.ts",
      "title": "chromium > AUTHZ-05/AUTH-10/AUTH-11: specification co-authors can edit content but not delegate access",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren kan ändra innehållet men saknar rätt att delegera åtkomst."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/06-requirement-package-lead.spec.ts",
      "title": "chromium > AUTHZ-06/AUTH-10/AUTH-11: requirement package leads can update packages but not archive them",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravpaketsansvarig får ändra paketet. Arkivering nekas."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/07-requirement-package-coauthor.spec.ts",
      "title": "chromium > AUTHZ-07/AUTH-10/AUTH-11: requirement package co-authors are exported but cannot manage packages",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren finns med i exporten och saknar rätt att administrera paketet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "title": "chromium > AUTHZ-08/AUTH-06/AUTH-10/AUTH-11/ADMIN-10: Admin keeps admin powers without PrivacyOfficer or Reviewer powers",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Kontot med enbart Admin kan administrera men saknar dataskyddshandläggarens och granskarens befogenheter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/09-reviewer.spec.ts",
      "title": "chromium > AUTHZ-09/AUTH-10/AUTH-11: Reviewers can read broadly without privileged admin tabs",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan läsa innehållet och saknar åtkomst till privilegierade administrationsflikar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/00-report-pdf/authorization-boundaries.spec.ts",
      "title": "chromium > REQ-10/LIFE-11/SPEC-10d/AUTH-10/AUTH-11: report PDFs enforce published and history boundaries",
      "kind": "api",
      "coverage": "partial",
      "purpose": "PDF-tjänsten tillämpar åtkomstgränser för publicerade versioner och historik."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. En användare utan tilldelning ser ansvarig
  kontaktperson utan att få tillgång till innehållet.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification
  surface > AUTHZ-01/AUTH-10/AUTH-11: shows responsible contact without content
  on desktop”.
- Utveckling · användarflöde. Den publicerade versionen går att läsa utan
  åtgärder för att ändra dess status.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification
  surface > AUTHZ-01/AUTH-10/AUTH-11: shows published requirement detail as
  read-only without lifecycle controls”.
- Utveckling · användarflöde. En användare utan global roll nekas tillträde till
  Admincenter.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification
  surface > AUTHZ-01/AUTH-08/AUTH-10/AUTH-11: denies Admin Center to users
  without global roles”.
- Utveckling · användarflöde. Kravområdesägaren kan hantera sitt område och dess
  medförfattare.
  [02-requirement-area-owner.spec.ts](../../tests/integration/authorization/02-requirement-area-owner.spec.ts)
  ”chromium > AUTHZ-02/AUTH-10/AUTH-11/ADMIN-13: requirement area owners can
  manage their area and co-authors”.
- Utveckling · användarflöde. Medförfattaren kan skapa krav i det tilldelade
  området.
  [03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
  ”chromium > AUTHZ-03/AUTH-10/AUTH-11: requirement area co-authors can create
  requirements in assigned areas”.
- Utveckling · användarflöde. Kravområdesmedförfattaren får inte delegera
  åtkomst till området.
  [03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
  ”chromium > AUTHZ-03/AUTH-10/AUTH-11/ADMIN-13: requirement area co-authors
  cannot delegate area access”.
- Utveckling · användarflöde. Den ansvarige kan ändra tilldelningen och
  fliktiteln följer åtkomsten.
  [04-specification-responsible.spec.ts](../../tests/integration/authorization/04-specification-responsible.spec.ts)
  ”chromium > NAV-02/AUTHZ-04/AUTH-10/AUTH-11: specification responsible users
  can manage assignments”.
- Utveckling · användarflöde. Medförfattaren kan ändra innehållet men saknar
  rätt att delegera åtkomst.
  [05-specification-coauthor.spec.ts](../../tests/integration/authorization/05-specification-coauthor.spec.ts)
  ”chromium > AUTHZ-05/AUTH-10/AUTH-11: specification co-authors can edit
  content but not delegate access”.
- Utveckling · användarflöde. Kravpaketsansvarig får ändra paketet. Arkivering
  nekas.
  [06-requirement-package-lead.spec.ts](../../tests/integration/authorization/06-requirement-package-lead.spec.ts)
  ”chromium > AUTHZ-06/AUTH-10/AUTH-11: requirement package leads can update
  packages but not archive them”.
- Utveckling · användarflöde. Medförfattaren finns med i exporten och saknar
  rätt att administrera paketet.
  [07-requirement-package-coauthor.spec.ts](../../tests/integration/authorization/07-requirement-package-coauthor.spec.ts)
  ”chromium > AUTHZ-07/AUTH-10/AUTH-11: requirement package co-authors are
  exported but cannot manage packages”.
- Utveckling · API-kontroll. Kontot med enbart Admin kan administrera men saknar
  dataskyddshandläggarens och granskarens befogenheter.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08/AUTH-06/AUTH-10/AUTH-11/ADMIN-10: Admin keeps admin
  powers without PrivacyOfficer or Reviewer powers”.
- Utveckling · användarflöde. Granskaren kan läsa innehållet och saknar åtkomst
  till privilegierade administrationsflikar.
  [09-reviewer.spec.ts](../../tests/integration/authorization/09-reviewer.spec.ts)
  ”chromium > AUTHZ-09/AUTH-10/AUTH-11: Reviewers can read broadly without
  privileged admin tabs”.
- Produktionslik miljö · API-kontroll. PDF-tjänsten tillämpar åtkomstgränser för
  publicerade versioner och historik.
  [authorization-boundaries.spec.ts](../../tests/integration/00-report-pdf/authorization-boundaries.spec.ts)
  ”chromium > REQ-10/LIFE-11/SPEC-10d/AUTH-10/AUTH-11: report PDFs enforce
  published and history boundaries”.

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

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Granskaren ser sidan för nekad åtkomst
till Admincenter.
[permissions.spec.ts](../../tests/integration/admin/permissions.spec.ts)
”chromium > admin center permissions > AUTHZ-09/AUTH-10/AUTH-11: reviewer-only
users get the Admin Center access-denied surface”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/permissions.spec.ts",
    "title": "chromium > admin center permissions > AUTHZ-09/AUTH-10/AUTH-11: reviewer-only users get the Admin Center access-denied surface",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren ser sidan för nekad åtkomst till Admincenter."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Manual, fasdokument och spec-filer beskriver samma behörighetsrisker även när flera manuella påståenden täcks av en riktad Playwright-scenarios titel."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > AUTHZ-00/AUTH-11: authorization fixture seed > AUTHZ-00/AUTH-11: seeded AUTHZ objects and identities are visible",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Förberedda testpersoner och objekt för behörighetsproven finns i testmiljön."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification surface > AUTHZ-01/AUTH-10/AUTH-11: shows responsible contact without content on desktop",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan tilldelning ser ansvarig kontaktperson utan att få tillgång till innehållet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification surface > AUTHZ-01/AUTH-10/AUTH-11: shows published requirement detail as read-only without lifecycle controls",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den publicerade versionen går att läsa utan åtgärder för att ändra dess status."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification surface > AUTHZ-01/AUTH-08/AUTH-10/AUTH-11: denies Admin Center to users without global roles",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan global roll nekas tillträde till Admincenter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/02-requirement-area-owner.spec.ts",
      "title": "chromium > AUTHZ-02/AUTH-10/AUTH-11/ADMIN-13: requirement area owners can manage their area and co-authors",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravområdesägaren kan hantera sitt område och dess medförfattare."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
      "title": "chromium > AUTHZ-03/AUTH-10/AUTH-11: requirement area co-authors can create requirements in assigned areas",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren kan skapa krav i det tilldelade området."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
      "title": "chromium > AUTHZ-03/AUTH-10/AUTH-11/ADMIN-13: requirement area co-authors cannot delegate area access",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravområdesmedförfattaren får inte delegera åtkomst till området."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/04-specification-responsible.spec.ts",
      "title": "chromium > NAV-02/AUTHZ-04/AUTH-10/AUTH-11: specification responsible users can manage assignments",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den ansvarige kan ändra tilldelningen och fliktiteln följer åtkomsten."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/05-specification-coauthor.spec.ts",
      "title": "chromium > AUTHZ-05/AUTH-10/AUTH-11: specification co-authors can edit content but not delegate access",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren kan ändra innehållet men saknar rätt att delegera åtkomst."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/06-requirement-package-lead.spec.ts",
      "title": "chromium > AUTHZ-06/AUTH-10/AUTH-11: requirement package leads can update packages but not archive them",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravpaketsansvarig får ändra paketet. Arkivering nekas."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/07-requirement-package-coauthor.spec.ts",
      "title": "chromium > AUTHZ-07/AUTH-10/AUTH-11: requirement package co-authors are exported but cannot manage packages",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Medförfattaren finns med i exporten och saknar rätt att administrera paketet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "title": "chromium > AUTHZ-08/AUTH-06/AUTH-10/AUTH-11/ADMIN-10: Admin keeps admin powers without PrivacyOfficer or Reviewer powers",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Kontot med enbart Admin kan administrera men saknar dataskyddshandläggarens och granskarens befogenheter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "title": "chromium > AUTHZ-08/AUTH-11: Admin users with PrivacyOfficer can reach both Admin and privacy surfaces > AUTHZ-08/AUTH-11: Ada can use Admin tabs and PrivacyOfficer-only tabs",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Ada har tillgång till både administrationsflikar och dataskyddsflikar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "title": "chromium > AUTHZ-08/AUTH-06/AUTH-11: Admin Center tab permissions for Admin-only users > AUTHZ-08/AUTH-06/AUTH-11: shows Admin tabs while PrivacyOfficer-only tabs stay hidden",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Administrationsflikarna visas för kontot med enbart Admin. Dataskyddsflikarna är dolda."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/09-reviewer.spec.ts",
      "title": "chromium > AUTHZ-09/AUTH-10/AUTH-11: Reviewers can read broadly without privileged admin tabs",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan läsa innehållet och saknar åtkomst till privilegierade administrationsflikar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "title": "chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can use privacy and access review without action log",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Dataskyddshandläggaren når dataskydd och åtkomstöversyn. Åtgärdsloggen är skyddad."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "title": "chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can run the cross-user privacy flow > AUTHZ-10/AUTH-07/AUTH-11: previews and exports another person from Admin Center privacy",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dataskyddshandläggaren kan förhandsgranska och exportera en annan persons uppgifter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "title": "chromium > AUTHZ-10/AUTH-07/AUTH-11: Admin Center tab permissions for PrivacyOfficer users > AUTHZ-10/AUTH-07/AUTH-11: shows privacy tabs while Admin-only tabs stay hidden",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dataskyddsflikarna visas för handläggaren. Flikar som kräver Admin är dolda."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "prodlike",
      "spec": "tests/integration/00-report-pdf/authorization-boundaries.spec.ts",
      "title": "chromium > REQ-10/LIFE-11/SPEC-10d/AUTH-10/AUTH-11: report PDFs enforce published and history boundaries",
      "kind": "api",
      "coverage": "partial",
      "purpose": "PDF-tjänsten tillämpar åtkomstgränser för publicerade versioner och historik."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Förberedda testpersoner och objekt för
  behörighetsproven finns i testmiljön.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > AUTHZ-00/AUTH-11: authorization fixture seed > AUTHZ-00/AUTH-11:
  seeded AUTHZ objects and identities are visible”.
- Utveckling · användarflöde. En användare utan tilldelning ser ansvarig
  kontaktperson utan att få tillgång till innehållet.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification
  surface > AUTHZ-01/AUTH-10/AUTH-11: shows responsible contact without content
  on desktop”.
- Utveckling · användarflöde. Den publicerade versionen går att läsa utan
  åtgärder för att ändra dess status.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification
  surface > AUTHZ-01/AUTH-10/AUTH-11: shows published requirement detail as
  read-only without lifecycle controls”.
- Utveckling · användarflöde. En användare utan global roll nekas tillträde till
  Admincenter.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification
  surface > AUTHZ-01/AUTH-08/AUTH-10/AUTH-11: denies Admin Center to users
  without global roles”.
- Utveckling · användarflöde. Kravområdesägaren kan hantera sitt område och dess
  medförfattare.
  [02-requirement-area-owner.spec.ts](../../tests/integration/authorization/02-requirement-area-owner.spec.ts)
  ”chromium > AUTHZ-02/AUTH-10/AUTH-11/ADMIN-13: requirement area owners can
  manage their area and co-authors”.
- Utveckling · användarflöde. Medförfattaren kan skapa krav i det tilldelade
  området.
  [03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
  ”chromium > AUTHZ-03/AUTH-10/AUTH-11: requirement area co-authors can create
  requirements in assigned areas”.
- Utveckling · användarflöde. Kravområdesmedförfattaren får inte delegera
  åtkomst till området.
  [03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
  ”chromium > AUTHZ-03/AUTH-10/AUTH-11/ADMIN-13: requirement area co-authors
  cannot delegate area access”.
- Utveckling · användarflöde. Den ansvarige kan ändra tilldelningen och
  fliktiteln följer åtkomsten.
  [04-specification-responsible.spec.ts](../../tests/integration/authorization/04-specification-responsible.spec.ts)
  ”chromium > NAV-02/AUTHZ-04/AUTH-10/AUTH-11: specification responsible users
  can manage assignments”.
- Utveckling · användarflöde. Medförfattaren kan ändra innehållet men saknar
  rätt att delegera åtkomst.
  [05-specification-coauthor.spec.ts](../../tests/integration/authorization/05-specification-coauthor.spec.ts)
  ”chromium > AUTHZ-05/AUTH-10/AUTH-11: specification co-authors can edit
  content but not delegate access”.
- Utveckling · användarflöde. Kravpaketsansvarig får ändra paketet. Arkivering
  nekas.
  [06-requirement-package-lead.spec.ts](../../tests/integration/authorization/06-requirement-package-lead.spec.ts)
  ”chromium > AUTHZ-06/AUTH-10/AUTH-11: requirement package leads can update
  packages but not archive them”.
- Utveckling · användarflöde. Medförfattaren finns med i exporten och saknar
  rätt att administrera paketet.
  [07-requirement-package-coauthor.spec.ts](../../tests/integration/authorization/07-requirement-package-coauthor.spec.ts)
  ”chromium > AUTHZ-07/AUTH-10/AUTH-11: requirement package co-authors are
  exported but cannot manage packages”.
- Utveckling · API-kontroll. Kontot med enbart Admin kan administrera men saknar
  dataskyddshandläggarens och granskarens befogenheter.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08/AUTH-06/AUTH-10/AUTH-11/ADMIN-10: Admin keeps admin
  powers without PrivacyOfficer or Reviewer powers”.
- Utveckling · användarflöde. Ada har tillgång till både administrationsflikar
  och dataskyddsflikar.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08/AUTH-11: Admin users with PrivacyOfficer can reach both
  Admin and privacy surfaces > AUTHZ-08/AUTH-11: Ada can use Admin tabs and
  PrivacyOfficer-only tabs”.
- Utveckling · användarflöde. Administrationsflikarna visas för kontot med
  enbart Admin. Dataskyddsflikarna är dolda.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08/AUTH-06/AUTH-11: Admin Center tab permissions for
  Admin-only users > AUTHZ-08/AUTH-06/AUTH-11: shows Admin tabs while
  PrivacyOfficer-only tabs stay hidden”.
- Utveckling · användarflöde. Granskaren kan läsa innehållet och saknar åtkomst
  till privilegierade administrationsflikar.
  [09-reviewer.spec.ts](../../tests/integration/authorization/09-reviewer.spec.ts)
  ”chromium > AUTHZ-09/AUTH-10/AUTH-11: Reviewers can read broadly without
  privileged admin tabs”.
- Utveckling · API-kontroll. Dataskyddshandläggaren når dataskydd och
  åtkomstöversyn. Åtgärdsloggen är skyddad.
  [10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
  ”chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can use privacy and
  access review without action log”.
- Utveckling · användarflöde. Dataskyddshandläggaren kan förhandsgranska och
  exportera en annan persons uppgifter.
  [10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
  ”chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can run the
  cross-user privacy flow > AUTHZ-10/AUTH-07/AUTH-11: previews and exports
  another person from Admin Center privacy”.
- Utveckling · användarflöde. Dataskyddsflikarna visas för handläggaren. Flikar
  som kräver Admin är dolda.
  [10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
  ”chromium > AUTHZ-10/AUTH-07/AUTH-11: Admin Center tab permissions for
  PrivacyOfficer users > AUTHZ-10/AUTH-07/AUTH-11: shows privacy tabs while
  Admin-only tabs stay hidden”.
- Produktionslik miljö · API-kontroll. PDF-tjänsten tillämpar åtkomstgränser för
  publicerade versioner och historik.
  [authorization-boundaries.spec.ts](../../tests/integration/00-report-pdf/authorization-boundaries.spec.ts)
  ”chromium > REQ-10/LIFE-11/SPEC-10d/AUTH-10/AUTH-11: report PDFs enforce
  published and history boundaries”.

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

**Automatiskt motsvarande test (integration eller webbläsare):**

Produktionslik miljö · API-kontroll. Tjänsten avvisar ändringen när begäran
saknar rätt avsändaruppgifter.
[security.spec.ts](../../tests/integration/authentication/security.spec.ts)
”chromium > signed-in auth boundary > AUTH-12: mutating REST requests without
X-Requested-With are rejected”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "prodlike",
    "spec": "tests/integration/authentication/security.spec.ts",
    "title": "chromium > signed-in auth boundary > AUTH-12: mutating REST requests without X-Requested-With are rejected",
    "kind": "api",
    "coverage": "partial",
    "purpose": "Tjänsten avvisar ändringen när begäran saknar rätt avsändaruppgifter."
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
      "title": "chromium > signed-in auth boundary > AUTH-12: cross-origin mutating REST requests are rejected",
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
  ”chromium > signed-in auth boundary > AUTH-12: cross-origin mutating REST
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

Utveckling · del av användarflödet. Förberedda testpersoner och objekt för
behörighetsproven finns i testmiljön.
[01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
”chromium > AUTHZ-00/AUTH-11: authorization fixture seed > AUTHZ-00/AUTH-11:
seeded AUTHZ objects and identities are visible”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
    "title": "chromium > AUTHZ-00/AUTH-11: authorization fixture seed > AUTHZ-00/AUTH-11: seeded AUTHZ objects and identities are visible",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Förberedda testpersoner och objekt för behörighetsproven finns i testmiljön."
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

Utveckling · del av användarflödet. Versionsvalet skyddar den opublicerade
versionen under utkast och granskning.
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
    "purpose": "Versionsvalet skyddar den opublicerade versionen under utkast och granskning."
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
      "title": "chromium > NAV-02/AUTHZ-01: version controls enforce access during review",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Versionsvalet skyddar den opublicerade versionen under utkast och granskning."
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
      "title": "chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification surface > AUTHZ-01/AUTH-10/AUTH-11: shows responsible contact without content on desktop",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan tilldelning ser ansvarig kontaktperson utan att få tillgång till innehållet."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification surface > AUTHZ-01/AUTH-10/AUTH-11: shows published requirement detail as read-only without lifecycle controls",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den publicerade versionen går att läsa utan åtgärder för att ändra dess status."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts",
      "title": "chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification surface > AUTHZ-01/AUTH-08/AUTH-10/AUTH-11: denies Admin Center to users without global roles",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "En användare utan global roll nekas tillträde till Admincenter."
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
  ”chromium > NAV-02/AUTHZ-01: version controls enforce access during review”.
- Utveckling · användarflöde. Versionsval och fliktitel följer den publicerade
  efterföljaren och ändras när ett utkast tas bort.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > NAV-02/AUTHZ-01: version controls follow the published successor
  and draft deletion”.
- Utveckling · användarflöde. En användare utan tilldelning ser ansvarig
  kontaktperson utan att få tillgång till innehållet.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification
  surface > AUTHZ-01/AUTH-10/AUTH-11: shows responsible contact without content
  on desktop”.
- Utveckling · användarflöde. Den publicerade versionen går att läsa utan
  åtgärder för att ändra dess status.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification
  surface > AUTHZ-01/AUTH-10/AUTH-11: shows published requirement detail as
  read-only without lifecycle controls”.
- Utveckling · användarflöde. En användare utan global roll nekas tillträde till
  Admincenter.
  [01-no-global-roles-no-assignments.spec.ts](../../tests/integration/authorization/01-no-global-roles-no-assignments.spec.ts)
  ”chromium > AUTHZ-01/AUTH-10/AUTH-11: forbidden requirement specification
  surface > AUTHZ-01/AUTH-08/AUTH-10/AUTH-11: denies Admin Center to users
  without global roles”.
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

Utveckling · del av användarflödet. Kravområdesägaren kan hantera sitt område
och dess medförfattare.
[02-requirement-area-owner.spec.ts](../../tests/integration/authorization/02-requirement-area-owner.spec.ts)
”chromium > AUTHZ-02/AUTH-10/AUTH-11/ADMIN-13: requirement area owners can
manage their area and co-authors”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/02-requirement-area-owner.spec.ts",
    "title": "chromium > AUTHZ-02/AUTH-10/AUTH-11/ADMIN-13: requirement area owners can manage their area and co-authors",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Kravområdesägaren kan hantera sitt område och dess medförfattare."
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

Utveckling · del av användarflödet. Medförfattaren kan skapa krav i det
tilldelade området.
[03-requirement-area-coauthor.spec.ts](../../tests/integration/authorization/03-requirement-area-coauthor.spec.ts)
”chromium > AUTHZ-03/AUTH-10/AUTH-11: requirement area co-authors can create
requirements in assigned areas”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/03-requirement-area-coauthor.spec.ts",
    "title": "chromium > AUTHZ-03/AUTH-10/AUTH-11: requirement area co-authors can create requirements in assigned areas",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Medförfattaren kan skapa krav i det tilldelade området."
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
      "title": "chromium > AUTHZ-03/AUTH-10/AUTH-11/ADMIN-13: requirement area co-authors cannot delegate area access",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Kravområdesmedförfattaren får inte delegera åtkomst till området."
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
  ”chromium > AUTHZ-03/AUTH-10/AUTH-11/ADMIN-13: requirement area co-authors
  cannot delegate area access”.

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

Utveckling · del av användarflödet. Den ansvarige kan ändra tilldelningen och
fliktiteln följer åtkomsten.
[04-specification-responsible.spec.ts](../../tests/integration/authorization/04-specification-responsible.spec.ts)
”chromium > NAV-02/AUTHZ-04/AUTH-10/AUTH-11: specification responsible users
can manage assignments”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/04-specification-responsible.spec.ts",
    "title": "chromium > NAV-02/AUTHZ-04/AUTH-10/AUTH-11: specification responsible users can manage assignments",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Den ansvarige kan ändra tilldelningen och fliktiteln följer åtkomsten."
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
      "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: specificationCoauthor cannot register the first agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: reviewer cannot register the first agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: adminOnly cannot register the first agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: noRoles cannot register the first agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslutet om ett första avtal är förbehållet den tilldelade ansvarige. Den andra testpersonen nekas."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/12-specification-agreements.spec.ts",
      "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: co-authors prepare whole agreements and cancel pending cases while the assigned responsible person confirms",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Den tilldelade ansvarige kan bekräfta det förberedda avtalet."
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
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: specificationCoauthor cannot register
  the first agreement”.
- Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
  tilldelade ansvarige. Den andra testpersonen nekas.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: reviewer cannot register the first
  agreement”.
- Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
  tilldelade ansvarige. Den andra testpersonen nekas.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: adminOnly cannot register the first
  agreement”.
- Utveckling · användarflöde. Beslutet om ett första avtal är förbehållet den
  tilldelade ansvarige. Den andra testpersonen nekas.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: noRoles cannot register the first
  agreement”.
- Utveckling · användarflöde. Den tilldelade ansvarige kan bekräfta det
  förberedda avtalet.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: co-authors prepare whole agreements and
  cancel pending cases while the assigned responsible person confirms”.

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

Utveckling · del av användarflödet. Medförfattaren kan ändra innehållet men
saknar rätt att delegera åtkomst.
[05-specification-coauthor.spec.ts](../../tests/integration/authorization/05-specification-coauthor.spec.ts)
”chromium > AUTHZ-05/AUTH-10/AUTH-11: specification co-authors can edit
content but not delegate access”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/05-specification-coauthor.spec.ts",
    "title": "chromium > AUTHZ-05/AUTH-10/AUTH-11: specification co-authors can edit content but not delegate access",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Medförfattaren kan ändra innehållet men saknar rätt att delegera åtkomst."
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
      "title": "chromium > AUTHZ-04/AUTHZ-05/SPEC-24: specificationCoauthor cannot register the first agreement",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Testpersonen kan inte registrera det första avtalet."
    },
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
      "purpose": "Medförfattaren kan förbereda hela avtalet och avbryta ett väntande ärende."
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
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: specificationCoauthor cannot register
  the first agreement”.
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
- Utveckling · användarflöde. Medförfattaren kan förbereda hela avtalet och
  avbryta ett väntande ärende.
  [12-specification-agreements.spec.ts](../../tests/integration/authorization/12-specification-agreements.spec.ts)
  ”chromium > AUTHZ-04/AUTHZ-05/SPEC-24: co-authors prepare whole agreements and
  cancel pending cases while the assigned responsible person confirms”.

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

Utveckling · del av användarflödet. Kravpaketsansvarig får ändra paketet.
Arkivering nekas.
[06-requirement-package-lead.spec.ts](../../tests/integration/authorization/06-requirement-package-lead.spec.ts)
”chromium > AUTHZ-06/AUTH-10/AUTH-11: requirement package leads can update
packages but not archive them”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/06-requirement-package-lead.spec.ts",
    "title": "chromium > AUTHZ-06/AUTH-10/AUTH-11: requirement package leads can update packages but not archive them",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Kravpaketsansvarig får ändra paketet. Arkivering nekas."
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

Utveckling · del av användarflödet. Medförfattaren finns med i exporten och
saknar rätt att administrera paketet.
[07-requirement-package-coauthor.spec.ts](../../tests/integration/authorization/07-requirement-package-coauthor.spec.ts)
”chromium > AUTHZ-07/AUTH-10/AUTH-11: requirement package co-authors are
exported but cannot manage packages”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/07-requirement-package-coauthor.spec.ts",
    "title": "chromium > AUTHZ-07/AUTH-10/AUTH-11: requirement package co-authors are exported but cannot manage packages",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Medförfattaren finns med i exporten och saknar rätt att administrera paketet."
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

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Ada har tillgång till både
administrationsflikar och dataskyddsflikar.
[08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
”chromium > AUTHZ-08/AUTH-11: Admin users with PrivacyOfficer can reach both
Admin and privacy surfaces > AUTHZ-08/AUTH-11: Ada can use Admin tabs and
PrivacyOfficer-only tabs”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/08-admin.spec.ts",
    "title": "chromium > AUTHZ-08/AUTH-11: Admin users with PrivacyOfficer can reach both Admin and privacy surfaces > AUTHZ-08/AUTH-11: Ada can use Admin tabs and PrivacyOfficer-only tabs",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Ada har tillgång till både administrationsflikar och dataskyddsflikar."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Ada har både Admin och dataskydd. Only har Admin men nekas dataskydd. Only kan läsa underresurser efter att föräldern har slagits upp, men fel föräldrakombination ger 403 även för `Admin`."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "title": "chromium > AUTHZ-08/AUTH-06/AUTH-10/AUTH-11/ADMIN-10: Admin keeps admin powers without PrivacyOfficer or Reviewer powers",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Kontot med enbart Admin kan administrera men saknar dataskyddshandläggarens och granskarens befogenheter."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/08-admin.spec.ts",
      "title": "chromium > AUTHZ-08/AUTH-06/AUTH-11: Admin Center tab permissions for Admin-only users > AUTHZ-08/AUTH-06/AUTH-11: shows Admin tabs while PrivacyOfficer-only tabs stay hidden",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Administrationsflikarna visas för kontot med enbart Admin. Dataskyddsflikarna är dolda."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · API-kontroll. Kontot med enbart Admin kan administrera men saknar
  dataskyddshandläggarens och granskarens befogenheter.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08/AUTH-06/AUTH-10/AUTH-11/ADMIN-10: Admin keeps admin
  powers without PrivacyOfficer or Reviewer powers”.
- Utveckling · användarflöde. Administrationsflikarna visas för kontot med
  enbart Admin. Dataskyddsflikarna är dolda.
  [08-admin.spec.ts](../../tests/integration/authorization/08-admin.spec.ts)
  ”chromium > AUTHZ-08/AUTH-06/AUTH-11: Admin Center tab permissions for
  Admin-only users > AUTHZ-08/AUTH-06/AUTH-11: shows Admin tabs while
  PrivacyOfficer-only tabs stay hidden”.

**Steg:**

1. Logga in som `ada.admin` och öppna `/sv/admin`.
1. Kontrollera Admin-flikar, åtgärdslogg och åtkomstöversyn.
1. Kontrollera att Ada även kan använda dataskyddsytor.
1. Logga ut och logga in som `only.admin`.
1. Upprepa Admin-kontrollen, försök använda dataskyddsflikar, läs ett enskilt
   kravunderlagsavsteg via dess direkta API-identifierare och försök kombinera
   ett lokalt krav med fel befintligt kravunderlag.

**Förväntat resultat:**

- Ada har både Admin och dataskydd. Only har Admin men
  nekas dataskydd. Only kan läsa underresurser efter att föräldern har slagits
  upp, men fel föräldrakombination ger 403 även för `Admin`.

<a id="authz-09"></a>

### AUTHZ-09: Reviewer

**Syfte:** Kontrollera att `Reviewer` kan granska men inte administrera.

**Användare:** `rita.reviewer`.

**Förutsättningar:** Använd testkontonas förberedda tilldelningar. Kontrollera
kontot i varje session före rollbytet.

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Granskaren ser sidan för nekad åtkomst
till Admincenter.
[permissions.spec.ts](../../tests/integration/admin/permissions.spec.ts)
”chromium > admin center permissions > AUTHZ-09/AUTH-10/AUTH-11: reviewer-only
users get the Admin Center access-denied surface”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/admin/permissions.spec.ts",
    "title": "chromium > admin center permissions > AUTHZ-09/AUTH-10/AUTH-11: reviewer-only users get the Admin Center access-denied surface",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Granskaren ser sidan för nekad åtkomst till Admincenter."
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
      "spec": "tests/integration/authorization/09-reviewer.spec.ts",
      "title": "chromium > AUTHZ-09/AUTH-10/AUTH-11: Reviewers can read broadly without privileged admin tabs",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan läsa innehållet och saknar åtkomst till privilegierade administrationsflikar."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a library requirement deviation after review is requested",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan registrera beslut men saknar författarens åtgärd för att återföra till utkast."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-05/DEV-06/AUTHZ-09: can reject a library requirement deviation after review is requested",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan registrera beslut men saknar författarens åtgärd för att återföra till utkast."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a specification-local requirement deviation after review is requested",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan registrera beslut men saknar författarens åtgärd för att återföra till utkast."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/deviations/lifecycle.spec.ts",
      "title": "chromium > Deviation lifecycle — desktop (1440×1200) > DEV-07/AUTHZ-09: specification coauthors can request review but only reviewers can decide deviations",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Beslut nekas för medförfattaren och användaren utan roll. Granskaren får besluta."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/lifecycle.spec.ts",
      "title": "chromium > Requirement lifecycle manual cases > LIFE-04/AUTHZ-09: requirement in review can be returned to draft from the UI by a Reviewer",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan återföra en kravversion till utkast."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/requirements/lifecycle.spec.ts",
      "title": "chromium > Requirement lifecycle manual cases > LIFE-05/AUTHZ-09: requirement in review can be published from the UI by a Reviewer",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Granskaren kan publicera en kravversion som väntar på granskning."
    }
  ]
}
```
-->
<!-- markdownlint-enable MD013 -->

**Ytterligare underlag:**

- Utveckling · användarflöde. Granskaren kan läsa innehållet och saknar åtkomst
  till privilegierade administrationsflikar.
  [09-reviewer.spec.ts](../../tests/integration/authorization/09-reviewer.spec.ts)
  ”chromium > AUTHZ-09/AUTH-10/AUTH-11: Reviewers can read broadly without
  privileged admin tabs”.
- Utveckling · användarflöde. Granskaren kan registrera beslut men saknar
  författarens åtgärd för att återföra till utkast.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) >
  DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a library requirement
  deviation after review is requested”.
- Utveckling · användarflöde. Granskaren kan registrera beslut men saknar
  författarens åtgärd för att återföra till utkast.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) >
  DEV-01/DEV-02/DEV-05/DEV-06/AUTHZ-09: can reject a library requirement
  deviation after review is requested”.
- Utveckling · användarflöde. Granskaren kan registrera beslut men saknar
  författarens åtgärd för att återföra till utkast.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) >
  DEV-01/DEV-02/DEV-04/DEV-06/AUTHZ-09: can approve a specification-local
  requirement deviation after review is requested”.
- Utveckling · användarflöde. Beslut nekas för medförfattaren och användaren
  utan roll. Granskaren får besluta.
  [lifecycle.spec.ts](../../tests/integration/deviations/lifecycle.spec.ts)
  ”chromium > Deviation lifecycle — desktop (1440×1200) > DEV-07/AUTHZ-09:
  specification coauthors can request review but only reviewers can decide
  deviations”.
- Utveckling · användarflöde. Granskaren kan återföra en kravversion till
  utkast.
  [lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
  ”chromium > Requirement lifecycle manual cases > LIFE-04/AUTHZ-09: requirement
  in review can be returned to draft from the UI by a Reviewer”.
- Utveckling · användarflöde. Granskaren kan publicera en kravversion som väntar
  på granskning.
  [lifecycle.spec.ts](../../tests/integration/requirements/lifecycle.spec.ts)
  ”chromium > Requirement lifecycle manual cases > LIFE-05/AUTHZ-09: requirement
  in review can be published from the UI by a Reviewer”.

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

**Automatiskt motsvarande test (integration eller webbläsare):**

Utveckling · del av användarflödet. Dataskyddshandläggaren kan förhandsgranska
och exportera en annan persons uppgifter.
[10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
”chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can run the
cross-user privacy flow > AUTHZ-10/AUTH-07/AUTH-11: previews and exports
another person from Admin Center privacy”.

<!-- markdownlint-disable MD013 -->
<!--
```manual-mapping
{
  "counterpart": {
    "runner": "playwright",
    "suite": "integration",
    "environment": "dev",
    "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
    "title": "chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can run the cross-user privacy flow > AUTHZ-10/AUTH-07/AUTH-11: previews and exports another person from Admin Center privacy",
    "kind": "overlap",
    "coverage": "partial",
    "purpose": "Dataskyddshandläggaren kan förhandsgranska och exportera en annan persons uppgifter."
  },
  "reference": "Använd testkontonas förberedda tilldelningar. Kontrollera kontot i varje session före rollbytet.",
  "outcomes": [
    "Disa kan köra dataskyddsflöden men nekas Admin och produktansvar som hon inte har."
  ],
  "evidence": [
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "title": "chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can use privacy and access review without action log",
      "kind": "api",
      "coverage": "partial",
      "purpose": "Dataskyddshandläggaren når dataskydd och åtkomstöversyn. Åtgärdsloggen är skyddad."
    },
    {
      "runner": "playwright",
      "suite": "integration",
      "environment": "dev",
      "spec": "tests/integration/authorization/10-privacy-officer.spec.ts",
      "title": "chromium > AUTHZ-10/AUTH-07/AUTH-11: Admin Center tab permissions for PrivacyOfficer users > AUTHZ-10/AUTH-07/AUTH-11: shows privacy tabs while Admin-only tabs stay hidden",
      "kind": "overlap",
      "coverage": "partial",
      "purpose": "Dataskyddsflikarna visas för handläggaren. Flikar som kräver Admin är dolda."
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
  ”chromium > AUTHZ-10/AUTH-07/AUTH-11: PrivacyOfficer users can use privacy and
  access review without action log”.
- Utveckling · användarflöde. Dataskyddsflikarna visas för handläggaren. Flikar
  som kräver Admin är dolda.
  [10-privacy-officer.spec.ts](../../tests/integration/authorization/10-privacy-officer.spec.ts)
  ”chromium > AUTHZ-10/AUTH-07/AUTH-11: Admin Center tab permissions for
  PrivacyOfficer users > AUTHZ-10/AUTH-07/AUTH-11: shows privacy tabs while
  Admin-only tabs stay hidden”.

**Steg:**

1. Logga in som `disa.privacy`.
1. Öppna `/sv/admin?tab=privacy`.
1. Förhandsgranska personuppgifter för `SE5560000001-linneab`.
1. Exportera eller granska resultatet enligt dataskyddsflödet.
1. Försök öppna Admincenter och ändra krav-/paketansvar.

**Förväntat resultat:**

- Disa kan köra dataskyddsflöden men nekas Admin och
  produktansvar som hon inte har.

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

- Enhetstest · teknisk kontroll. En nekad fältändring stoppas före skrivningen.
  [requirements-specification-items-route.test.ts](../../tests/unit/requirements-specification-items-route.test.ts)
  ”requirements-specifications/[id]/items route > denies a bulk field update
  before the route workflow starts”.
- Enhetstest · teknisk kontroll. Policyn nekar ändringen när kravet hör till ett
  annat underlag.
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

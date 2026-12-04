<!-- cSpell:words AUTHZ CSRF MCP areaco DevTools KUF noroles pkglead -->
<!-- cSpell:words PkgCoAuthor RetentionFresh RetentionLinked -->
<!-- cSpell:words RetentionOrphan specco -->
<!-- markdownlint-disable MD033 -->

# Förbered ett manuellt prov

Testfallen beskriver webbläsarsteg och uttryckliga API-kontroller. Använd
`scripts/dev-curl.sh` för API-kontroller i terminalen; exemplen med `fetch`
körs i webbläsarens utvecklarkonsol på applikationens sida.

Terminalverktyget använder en egen session, inte webbläsarens. Ange därför
testperson med `DEV_LOGIN_USER`, till exempel:

```bash
DEV_LOGIN_USER=noah.noroles scripts/dev-curl.sh /api/auth/me -i
```

Utan variabeln används `ada.admin`. Verktyget tar vanliga curl-argument:
GET är standard och andra metoder anges med `-X`. För anonym kontroll används
`-H 'Cookie:'` för att utelämna sessionscookien. Vid muterande API-kontroller
krävs både `-H 'X-Requested-With: XMLHttpRequest'` och
`-H 'Origin: http://localhost:3000'`; anpassa ursprunget till testmiljön.
Undantaget är AUTH-12, som uttryckligen prövar felaktiga CSRF-anrop.

## Konfigurerade användare

Alla konton använder lösenordet `devpass`. Kontona är endast för lokal
utveckling och test.

<!-- markdownlint-disable MD013 -->
| Användare | Visningsnamn | Roller | `employeeHsaId` | Testsyfte |
| --- | --- | --- | --- | --- |
| `olle.areaowner` | Olle AreaOwner | _(ingen)_ | `SE5560000001-areaowner1` | Kravområdesansvarig. |
| `cora.coauthor` | Cora CoAuthor | _(ingen)_ | `SE5560000001-areaco1` | Kravområdesmedförfattare. |
| `linnea.areaowner` | Linnéa AreaOwner | _(ingen)_ | `SE5560000001-linneab` | Bred dataskyddsyta och data för kravområden. |
| `petra.specresp` | Petra specresp | _(ingen)_ | `SE5560000001-specresp1` | Kravunderlagsansvarig. |
| `signe.speccoauthor` | Signe SpecCoAuthor | _(ingen)_ | `SE5560000001-specco1` | Kravunderlagsmedförfattare. |
| `leo.pkglead` | Leo PackageLead | _(ingen)_ | `SE5560000001-pkglead1` | Kravpaketsansvarig. |
| `paul.pkgcoauthor` | Paul PkgCoAuthor | _(ingen)_ | `SE5560000001-pkgco1` | Kravpaketsmedförfattare. |
| `rita.reviewer` | Rita Reviewer | `Reviewer` | `SE5560000001-reviewer1` | Granskningsflöden utan Admin. |
| `ada.admin` | Ada Admin | `Admin`, `PrivacyOfficer` | `SE5560000001-admin1` | Full Admin och dataskydd. |
| `only.admin` | Only Admin | `Admin` | `SE5560000001-admin2` | Admin utan dataskydd. |
| `disa.privacy` | Disa PrivacyOfficer | `PrivacyOfficer` | `SE5560000001-privacy1` | Dataskydd utan Admin. |
| `kalle.one` | Kalle Svensson | _(ingen)_ | `SE5560000001-kalle1` | Dubblettnamn och behörighetsöversyn. |
| `kalle.two` | Kalle Svensson | _(ingen)_ | `SE5560000001-kalle2` | Dubblettnamn. |
| `noah.noroles` | Noah NoRoles | _(ingen)_ | `SE5560000001-noroles1` | Negativa behörighetstester. |
<!-- markdownlint-enable MD013 -->

## Allmän förberedelse

1. Starta lokal IdP vid behov: `npm run idp:up`.
1. Återställ databas när testet kräver ren seed: `npm run db:setup`.
   Kommandot raderar och återskapar den konfigurerade databasen. Använd bara
   en lokal testdatabas vars innehåll får försvinna; se
   [SQL Server-arbetsflödet](../development/sql-server-developer-workflow.md).
1. Starta applikationen: `npm run dev`.
1. Öppna `http://localhost:3000`.
1. Logga ut mellan rollkänsliga testfall.
1. Om Keycloak-data verkar gammal, återställ IdP enligt
   [auth-developer-workflow.md](../development/auth-developer-workflow.md).

Adresser och testdata i den förberedda databasen:

- Kravbibliotek: `/sv/requirements`.
- Nytt krav: `/sv/requirements/new`.
- Kravunderlag: `/sv/specifications`.
- Seedat kravunderlag: `/sv/specifications/910400` eller
  `/sv/specifications/AUTHZ-SPEC-2026`.
- Avsteg/livscykel: `/sv/specifications/11` eller `/sv/specifications/PLAYWRIGHT-LIFECYCLE-2026`.
- Admincenter: `/sv/admin`.
- Dataskydd: `/sv/privacy`.
- Seedat kravområde för behörighet: `AUTHZ-AREA-2026` med prefix `AUTHZ`.
- Seedat kravpaket för behörighet: `AUTHZ kravpaket`.

Behörighetsmatrisen finns i [behörigheter.md](../governance/behörigheter.md).

## Efter provet

Anteckna fall-ID, commit, konto, språk, tema, webbläsare och resultat.
Skriv ned vad du gjorde och såg i varje provad variant. Vid ett API-prov,
anteckna även svarets statuskod och kontrollera vad som faktiskt sparades.
Markera de varianter och mänskliga observationer som återstår.

Ta bort tillfälliga poster som du skapade för provet. Återställ ändrade
inställningar, filter och tilldelningar till de värden du antecknade. Om
ett beslut eller en gallring inte kan ångras, börja nästa prov med nya
testdata i den lokala testdatabasen. Logga ut från testkontona.

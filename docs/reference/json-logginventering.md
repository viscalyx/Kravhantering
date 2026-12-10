# JSON-loggar och räkning av försök och utfall

Den här inventeringen är för förvaltare och drift som behöver bedöma vilka
loggposter som besvarar en incidentfråga och vilka som kan bilda en tidsserie.
Den avser Kravhanterings egen kod, driftjobb samt projektets komponenter
för HSA och Azure. Exempel använder syntetiska värden. Åtkomst till driftdata
följer respektive miljös behörigheter.

| Granskat underlag | Revision |
| --- | --- |
| Huvudgrenen | [`f69d407db9d0091e1f7fc41625d75e6ffa882360`][main] |
| OpenTelemetry-arbetet, PR 215 | [`5a022be9f5d180286d17db7685edab63021b5a27`][otel] |

Inventeringen följer serialisering till processlogg eller lokal loggfil och
spårar anropen bakåt till respektive villkor. Den tar också upp närliggande
varningar med objektargument, HTTP- och jobbutfall samt maskinläsbara
driftbevis när de behövs för att förstå en lucka i signalen. HTTP-svar,
strömmande AI-svar, filer för internt tillstånd, CI-artefakter och appens
SQL-lagrade
åtgärdslogg har egna kontrakt. Infrastrukturloggar från exempelvis Keycloak,
SQL Server och externa leverantörer omfattas där projektets kod formaterar
eller korrelerar dem. [Åtgärdsloggen][action-log] ·
[Driftplattformens ansvar][adr]

## Mottagare och åtkomst

- `capacity-observability` skrivs som en JSON-rad till stdout eller stderr.
  Huvudgrenen lämnar insamling, åtkomst, larm och retention till plattformen.
  OpenTelemetry-arbetet kan dessutom skicka samma händelse över OTLP.
  [Loggskrivare][cap] · [Driftinstruktion][capacity] · [OTLP-koppling][otel-cap]
- `ai-run-observability` skrivs som innehållsbegränsade JSON-rader till
  appens stdout eller stderr. Drift ansvarar för åtkomst, vy och larmväg.
  [Loggskrivare][ai-log] · [Driftinstruktion][ai-alerts]
- `security-audit` skrivs till stdout och hör hemma i det skyddade
  plattformsflödet till SIEM. Drift/säkerhetsfunktionens åtkomst omfattar
  potentiellt identifierande aktörs- och anropsfält. Åtgärdsloggen har egen
  lagring, behörighet och export. Lokal forensisk evidens har egen
  behörighetskontroll och egen livscykel. [Loggskrivare][sec] ·
  [Säkerhetsflöde][sec-doc] · [Åtgärdsloggen][action-log] ·
  [Forensisk evidens][forensic]
- Huvudgrenen skriver flera JSON-format utan `channel` till den ordinarie
  processloggen. Använd den befintliga begränsade driftåtkomsten för dessa
  format. HSA-tjänsterna skriver i sina respektive processer. Städjobbet
  använder tjänstens journal där den levererade systemd-konfigurationen
  används. Azure-utvecklingsmiljön skriver vissa poster lokalt på
  arbetsstationen. [SQL-felreferenser][sql-doc] · [HSA-flöde][hsa-app] ·
  [Städtjänstens konfiguration][cleanup-unit] · [Azure-loggar][azure-doc]

I tabellerna anger **Uppslag** vad en enstaka post kan förklara, och
**Över tid** vad som förutsätter en följd av observationer. Grafana- och
larmkolumnen nedan anger kod och dokumenterat användningsområde.
Leveransbevisen gäller miljöerna som beskrivs i avsnittet om Grafana.

## Kapacitet

Gemensamma fält när de finns är `event_id`, `request_id`,
`correlation_id`, `operation`, `source`, `outcome`, `status_code`,
`duration_ms` och `capacity_reason`. Räkna `event_id` en gång när samma
händelse når flera mottagare. Ett anrop kan ge flera unika händelse-id:n för
olika steg. Korrelations-id sammanför ett flöde och kan delas mellan steg och
anrop. Inkommande id:n kan vara klientstyrda. Fält som saknas ska redovisas
som okända. [Fält och loggskrivare][cap] · [Korrelationsfält][request-ids]

<!-- markdownlint-disable MD013 -->

| Händelse och kod | Enhet och täckning | Fält och räkneregel | Driftfråga och visning |
| --- | --- | --- | --- |
| `capacity.operation.completed` och `capacity.operation.failed` för `ai.generate-requirement-import`. [Genereringsrutt][generate] | En slutpost per instrumenterad anrop, inklusive hanterade fel. Den kan få en separat långsamhetsvarning. Tidiga avvisningar av autentisering, CSRF, nyttolast och policy kan ligga utanför mätningen. | Felandel för uppmätta utfall för anrop = `failed / (completed + failed)`. `duration_ms` mäter arbetet i rutten. `image_count`, `image_bytes` och ibland `token_count`; PR 215 matar även `cost` för tillgänglig leverantörskostnad i USD. | Uppslag av status för anropet. Ett avbrott kan registreras som fel med `status_code=499`. Efter öppnad ström beskriver loggad status själva utfallet i strömmen. Över tid felandel, p95, bildvolym, token och kostnad. Vy för kapacitet i PR 215 och rekommenderade AI-larm. |
| `capacity.operation.completed` och `capacity.operation.failed` för `ai.repair-requirement-import-json`. [Reparationsrutt][repair] | Instrumenterat slut för svaret eller den hanterade felvägen. Ett avbrott kan registreras som fel med `status_code=499` och leverantörens strypning som fel med `status_code=429`. Tidiga avvisningar kan saknas. Underliggande AI-försök har egna händelser. | Samma nämnare som för generering, med separat `operation`; `duration_ms`, `status_code`, ibland `token_count` och i PR 215 `cost`. | Uppslag av reparationsutfall. Över tid felandel och p95 för reparationsrutten. Vy för kapacitet i PR 215. |
| `capacity.threshold_exceeded` utan `capacity_reason` för AI-generering. [Långsamhetsvarning][generate] | Varning när genereringen når 30 sekunder. Återger den uppmätta sluttiden och samma utfall. Hjälparen `observeCapacity` kan också skriva denna varning när en tröskel skickas in. PDF-anropet i PR 215 anger ingen tröskel. | Räkna separat som tröskelträff. Exkludera från försök, felandel, svarstidspercentil, token och kostnad. [Hjälpare][otel-helper] | Uppslag av långsamhet. Över tid antal tröskelträffar och p95 från slutposter. PR 215 räknar varningen som en händelse. |
| `capacity.throttled` i AI-rutternas förkontroll. [Spärr i rutten][ai-throttle] | Ett HTTP 429 per lokalt avvisat anrop. Tröskeln gäller per aktör, rutt och process. Ett senare klientförsök är ett nytt anrop. | `status_code`, `retry_after_seconds`, `throttled`. Andel bland kända utfall = `throttled / (throttled + completed + failed)` per rutt. För samtliga anrop behövs ingressräkning. | Uppslag av återförsökstid. Över tid antal 429 per rutt. Vy för kapacitet i PR 215 och rekommenderat larm vid strypning. |
| `capacity.operation.completed` och `capacity.operation.failed` kring tjänsten för krav. [Tjänsteomslag][service] | En post per omsluten tjänsteoperation. Samma operation ger en ordinarie `requirements.*`-post. Ett HTTP/MCP-anrop kan anropa flera tjänster eller även skapa en post för en sida. | `duration_ms`, `status_code`, `source`, `surface`, ibland mått per sida. `failed / (completed + failed)` inom samma operation och yta. Filter på `status_code` skiljer klientfel från serverfel. | Uppslag av tjänsteutfall. Över tid felandel och p95 per tjänsteoperation. Vy för kapacitet i PR 215. |
| Samma två sluttyper för `requirements.library_page.list` och `requirements.library_page.search`. [Fråga för en sida][library] | En instrumenterad sida för en angiven yta, exempelvis förladdning, REST eller MCP. Yttre `requirements.query_catalog` kan logga samma arbete. Specifikationssidor mäts i tjänsteomslaget som `requirements.get_specification_items`. [Specifikationssidor][spec-service] | `returned_count`, `page_limit`, `continuation_available`, `capacity_surface` i tjänsteanropet blir `surface` i kapacitet. `cursor_failure_category=invalid_cursor` vid klassificerade fel. Räkna utfall för sidor per yta och operation. | Uppslag av ogiltig markör eller sidstorlek. Över tid svarstid per sida och p95. Vy för kapacitet i PR 215. |
| `capacity.throttled` för `requirements.import.execute` när importens samtidighetsgräns nås. [Importspärr][import-cap] | En avvisning i delsteget. Omslutande `requirements.manage_import` rapporterar också ett tjänsteförsök. | `retry_after_seconds`, `throttled`, `active_count`, `concurrency_limit` när de finns. För en andel krävs bara `execute`-utfall i samma population. Den rena kapacitetssignalen för `requirements.import.execute` saknar lyckade anrop. | Uppslag av kapacitetsgränsen. Över tid antal samtidighetsavvisningar. Vy för kapacitet i PR 215. |
| `capacity.throttled` och `capacity.operation.failed` för `requirements.hsa_verification`. [Verifieringsrutt][hsa-verify] | Kvotavslag 429 respektive fel vid kvotsamordning 503. Samma fall skriver även säkerhetslogg och ibland en SQL-felreferens. Genomförda verifieringar har sitt utfall i säkerhetsloggen. | `status_code`; 429 har `retry_after_seconds`. Kapacitetsströmmen räcker för antal kvotfel och avslag. Andel för hanterarens utfall kräver nämnare från `requirements.hsa_verification.completed` i skyddad logg eller HTTP-underlag. Responstid saknas här. | Uppslag av kvotavslag kontra otillgänglig samordning. Över tid antal och felandel med korrekt nämnare. Varje 503 ska uppmärksammas enligt driftinstruktionen. |
| `capacity.operation.completed`, `capacity.throttled` och `capacity.operation.failed` för `generated_output.actor_admission`. [Delad exportkvot][admission] | Godkänd betyder tilldelad kvot. 429 avser aktörens start- eller samtidighetsgräns. Samma anrop kan ge först 200 för tilldelning och sedan ett 503-märkt fel under arbetet eller frisläppningen. `quota_check_unavailable` kan komma från frisläppning och från lokalt avvisad identitet utöver SQL-fel när kvoten ska tilldelas. 503 på loggen motsvarar då inte nödvändigtvis HTTP-svaret. | `capacity_reason`, `status_code`, eventuell `retry_after_seconds`; varaktighet och fas saknas. Räkna kvotavslag och feltillfällen. En tillförlitlig andel fel vid tilldelning kräver att skilja tilldelning från efterföljande fel. | Uppslag av varför kvotsamordningen signalerade fel. Över tid kvotfel och avvisningar. Rekommendation om larm för varje `quota_check_unavailable`. |
| `capacity.operation.completed`, `capacity.operation.failed`, `capacity.operation.cancelled`, `capacity.throttled` och `capacity.threshold_exceeded` med gränsorsak för genererad fil. [Terminalskrivare][output] · [CSV][csv] · [List-PDF][list-pdf] · [Dataskyddsexport][privacy-file] | Ett terminalt utfall per påbörjad mätning i de instrumenterade formaten. 422 för gränsen för rader eller byte är ett terminalt fel, 429 kan vara lokal samtidighet, 499 avbrott. Misslyckad kvottilldelning kan ligga före inspelningen. När appen skickar filen som en ström skrivs slutposten vid fullföljd, avbrott eller fel. Det är appens observation. | `outcome`, `capacity_reason` (t.ex. `item_limit_exceeded`, `temporary_storage_unavailable`, `worker_failed`, `client_cancelled`), `duration_ms`, `item_count`, `byte_count` och gränsfält. Felandel = `outcome=failure / alla terminaler`; visa avbrott och strypning separat. För komplett nedladdning behövs överföringsunderlag. | Uppslag av lokal begränsning, lagring eller arbetarfel. Över tid p95, avbrottsandel och lagringsfel. Rekommenderat larm för återkommande lagringsfel. |
| `capacity.operation.completed` och `capacity.operation.failed` för `reports.specification_pdf_render`, tillkommer i PR 215. [PDF-rutt på PR-huvudet][otel-report] | En rendering efter behörighetskontroll, kvot och insamling av data. Omfattar profilrutten för upphandling, förvaltning och framdrift där profilen är tillämplig. Tiden omfattar modellbygge och rendering. Fel vid tidigare datainsamling och överföring av svaret täcks inte. | `duration_ms`, `item_count`, `outcome`; `failed / (completed + failed)` för renderingar. `status_code` hämtas från PDF-svaret vid lyckad rendering och sätts till 500 vid kastat fel i omslaget. Den yttre rutten kan översätta felet till en annan HTTP-status. | Uppslag av renderingsutfall. Över tid renderings-p95 och volym i PR 215. |

<!-- markdownlint-enable MD013 -->

De sex operationer med en egen terminalskrivare använder
`admin.action_log_csv_export`, `privacy.data_subject_json_export`,
`privacy.data_subject_pdf_export`, `requirements.library_csv_export`,
`requirements.list_pdf_report` och `requirements.specification_csv_export`.
Andra synkrona rapportvägar använder aktörs- och kapacitetsgränser.
I huvudgrenen finns funktionen `observeCapacity` utan produktionsanrop.
För dessa vägar behöver uppgiften om rapportmätning läsas tillsammans med
kodens logganrop. Det saknas exempelvis en självständig
`reports.specification_pdf_render`-post på huvudgrenen.
[Formatregister][output] · [Synkron generering][sync-pdf] ·
[Profilrutt på huvudgrenen][main-report] · [Driftinstruktion][capacity] ·
[Test av kapacitetsloggen][cap-test] · [Test av filöverföring][output-test] ·
[Test av kvotens livscykel][admission-test]

## AI-körningar, försök och återhämtning

`ai-run-observability` gäller AI-integrationslagret. `application_run_id`
binder ihop mätpunkterna. `event_id` identifierar en logghändelse, och
`attempt` identifierar ett leverantörsförsök inom körningen.
`run_type`, `adapter_type`, `adapter_version`, `failure_category` och
`cancellation_reason` hjälper drift att gruppera utan att läsa körinnehållet.
Kapacitetsloggen kan beskriva den omslutande HTTP-rutten. PR 215 förmedlar
kapacitetsloggen över OTLP och lämnar AI-körningsloggen i processströmmen.
Vyn för kapacitet har därför ingen automatisk vy för raderna nedan.
[AI-skrivare][ai-log] · [Koordinator][ai-run] · [OTLP-koppling][otel-cap]

<!-- markdownlint-disable MD013 -->

| Händelse och kod | Enhet och täckning | Fält och räkneregel | Driftfråga och visning |
| --- | --- | --- | --- |
| `ai_run_started`. [Körstart][ai-start] | En start i koordinatorn före beslut om kö. Tidiga spärrar i integrationslagret kan avvisa före start. | Räkna distinkta `application_run_id` som observerade starter; jämför efter väntetid med terminaler för att hitta oavslutade observationer. | Uppslag av om körningen nådde koordinatorn. Över tid starttakt och starter som saknar slut. |
| `ai_run_terminal`. [Körslut][ai-end] | Ett slut per körning som lämnar koordinatorn. `completed`, `failed` eller `cancelled`. Avslag vid full kö kan ge slut utan leverantörsförsök. Processbortfall kan lämna en start utan slut. | `duration_ms` avser koordinatorns körning, `retry_count`, `queue_depth`, `queue_wait_ms`, `active_concurrency`, token och `cost_amount`/`cost_currency` när tillgängliga. Andel misslyckade körningar = `failed / (completed + failed + cancelled)`. Separera avbrott och använd olika serier för olika valutor. | Uppslag av felkategori, köläge eller avbrottsorsak. Över tid p95, kötryck, utfall och användning. AI-driftinstruktionen föreskriver en miljökonfigurerad vy. |
| `ai_attempt_terminal`. [Försöksslut][ai-attempt] | Ett avslutat leverantörsförsök. Samma körning kan misslyckas första gången och lyckas efter återförsök. | Räkna `(application_run_id, attempt)`; andelsnämnare är samtliga observerade försöksslut. Täljare för fel är `outcome=failed`. Andel försök som är återförsök har täljaren `attempt > 1`. För andel körningar som behövde återförsök, använd `retry_count > 0` bland körningarnas slutposter. `time_to_first_delta_ms` samt analys- och utdatafält mäter olika tidpunkter. Summera aldrig samma token/kostnad över både försöks- och körningsnivå eller över kapacitetsloggen. | Uppslag av ett leverantörsförsök. Över tid andel återförsök och tid till första delta per adapter. |
| `ai_health_probe_started` och `ai_health_probe_terminal`. [Automatiska och manuella prov][ai-probe] | Start för automatiska och manuella återhämtningsprov efter tilldelat lås. Den automatiska slutposten skrivs även om rapporteringen av provresultatet till SQL misslyckas. | Använd `probe_kind`, kör-id när tillgängligt, `outcome`, `failure_category` och `duration_ms`. Automatisk andel provfel bland terminaler = `failed / (completed + failed)`. | Uppslag av återhämtningsprovets fel. Över tid provutfall och tid till återhämtning, separat från användarkörningar. |
| `admin_health_check`. [Manuellt prov][ai-manual] | Manuellt återhämtningsprovs terminal efter tilldelning och samordning. Samma prov kan ge provstart, övergång och larm. | `probe_kind=manual`, `outcome`, `duration_ms`, `failure_category` och eventuella usage-fält. Felandel = `failed / (completed + failed)` för loggade manuella terminaler. | Uppslag av ett manuellt hälsoprovs resultat. Över tid utfall för manuella prov. |
| `ai_health_state_changed`. [Tillståndsövergångar][ai-probe] · [Körslut][ai-end] | En ändring av hälsa/kretsbrytare, inklusive halvöppet läge vid automatiskt prov. Samma förlopp kan ge både provpost och larm. | `health_status`, `breaker_status`, opaka anslutnings- och modellrevisions-id:n. Räkna övergångar, andel körningsfel kräver körsluten. | Uppslag av övergång. Över tid täta tillståndsväxlingar och tid i respektive tillstånd kräver en komplett sekvens eller ett separat tillståndsunderlag. |
| `ai_alarm_authentication_failed`. [Larm vid körslut][ai-end] | Extra larmpost när terminalt leverantörsfel har kategorin `authentication_failed`. | En larmobservation och samma körslut. Andel misslyckade körningar från `ai_run_terminal`. | Omedelbart till AI-tjänsteägare och ägare av autentiseringsuppgiften enligt driftinstruktionen. |
| `ai_alarm_breaker_opened`. [Prov][ai-probe] · [Körslut][ai-end] | En observerad övergång till öppen brytare, från prov eller körning. | Räkna övergångsposter som larm. Deduplicera larm med den nyckel driftinstruktionen anger. | Omedelbart till AI-tjänsteägare. Över tid antal öppningar och tid till återhämtning. |
| `ai_alarm_active_profile_blocked`. [Förkontroll][ai-blocked] | Larm när integrationslagret stöter på en blockerad aktiv körprofil. Upprepade anrop kan ge nya larmposter, utan start i koordinatorn. | Använd konfigurationsversion och opaka id:n för larmdeduplicering. Full felandel före koordinatorn saknar denna nämnare. | Omedelbart till produktadministratör och tjänsteägare. Över tid ihållande blockering behöver tillstånd eller en följd av observationer. |

<!-- markdownlint-enable MD013 -->

[Driftinstruktionen för AI][ai-alerts] knyter larmen till händelsenamn plus
opaka anslutnings-, modellrevisions- och profil-id:n samt profilens fångade
konfigurationsversion. Den anger också vyer för kö, fördröjning, utfall,
tillstånd och användning. Testerna omfattar bland annat återförsök,
avbrott, kretsbrytare och loggens fälturval.
[Test av koordinatorn][ai-run-test] · [Loggtest][ai-log-test]

## Säkerhetsloggen

Fälten `event`, `outcome`, `ts`, `actor`, `request` och eventuellt
`detail` bär identitet, underlag och utfall inom det skyddade flödet.
Anropare kan producera flera säkerhetshändelser och ändra åtgärdsloggen under
samma HTTP-anrop. `request.requestId` är valfri. Här finns ingen generell
svarstid, startpost eller nämnare. Åtkomsten är säkerhetsflödets för alla
rader nedan. Vyn för kapacitet i PR 215 omfattar ingen av dessa rader.
[Schema och serialisering][sec] · [Säkerhetsflöde][sec-doc]

<!-- markdownlint-disable MD013 -->

| Händelse och kod | Enhet och täckning | Fält och räkneregel | Driftfråga |
| --- | --- | --- | --- |
| `auth.login.succeeded`, `auth.login.failed`. [Callback][login] | Ett observerat utfall från den återanropade inloggningsrutten där rutten loggar. Tjänsten ser exempelvis ingen fullständig nämnare för användare som aldrig återvänder från identitetsleverantören. | `outcome`, `detail.reason` när tillgänglig, `request.requestId` när satt. Andel = `failed / (succeeded + failed)` för observerade utfall från återanrop. | Uppslag av misslyckat steg. Över tid observerad felandel för återanrop. |
| `auth.roles.changed`. [Callback efter inloggning][role-change] | Extra ändringshändelse vid upptäckt rollskillnad. Samma återanrop kan även logga lyckad inloggning. | Fält för rollskillnad i `detail`. Räkna upptäckta ändringar för sig. | Uppslag av när nya roller återspeglades i sessionen. |
| `auth.logout`. [Utloggningsrutt][logout] | Terminalt lokalt sessionsutträde där anropsplatsen nås. Senare fel i OIDC-metadata loggas som console-varning och identitetsleverantörens utloggning har eget sammanhang. | `request`, `outcome`, `detail`. Volym för lokalt loggade utträden, ingen fullständig andel för OIDC-utloggning. | Uppslag av om appens kod för utloggning kördes. |
| `auth.session.expired`, `auth.session.rejected`. [Proxy][session] | Ett anrop avvisas efter kontroll av en befintlig session. Samma session kan ge flera poster vid flera anrop. | `event`, `detail`, `request`. Räkna avvisade anrop per typ, använd HTTP-underlag för alla kontroller. | Uppslag av utgången kontra avvisad session. Över tid volym av avvisade anrop. |
| `auth.token.rejected` och `auth.mcp.token.accepted`. [MCP-token][token] · [MCP-rutt][mcp] · [MCP-transport][mcp-http] | Bedömning av token eller avvisning i ingång/transport. Godkänd token kan följas av nekat verktygsanrop. | `event`, `detail.reason`, `request`. Begränsa en andelsberäkning till en identifierad tokenkontroll med båda utfallen. Hela MCP-anropets nämnare kräver transportunderlag. | Uppslag av var MCP avvisades. Över tid återkommande problem med token. |
| `auth.csrf.rejected`. [CSRF][csrf] | Avvisningspost där muterande anrop inte passerar CSRF-kontrollen. | `detail.reason` och `request`; antal avslag. Godkända CSRF-kontroller har ingen motsvarande post här. | Uppslag av avvisningsorsak. Över tid mängd avvisningar. |
| `auth.authorization.denied` och `auth.authorization.denied.audit_failed`. [Policy för krav][requirements-security] · [Behörighetsgranskning][access-policy] | Avslag vid tillämpad policy. Vid fel när avslaget ska införas i åtgärdsloggen kan en andra post beskriva loggningsfelet. | `detail` beskriver åtgärd och diagnos. Räkna avslaget och loggningsfelet separat. Varken alla godkännanden eller alla avslag i alla policyer har ett gemensamt underlag här. | Uppslag av nekat åtkomstförsök och eventuellt bortfall i åtgärdsloggen. |
| `admin.privileged_action.succeeded`, `delegated.privileged_action.succeeded`, `requirements.sensitive_mutation.succeeded`. [Privilegierade åtgärder][privileged] · [Ändringar av krav][requirements-security] | Loggat genomförande av en utvald privilegierad eller känslig åtgärd. Åtgärdsloggen kan innehålla samma åtgärd. | `event`, aktörs- och åtgärdsfält. Räkna genomföranden per typ, ingen generell felandel. | Uppslag vid granskning av vem som gjorde vad och när. |
| `access_review.created`, `access_review.item_decided`, `access_review.completed`, `access_review.cancelled`, `access_review.exported`. [Rutter för behörighetsgranskning][access-routes] | En skapad granskning, ett beslut på en post, ett avslut, en avbruten granskning eller en export som registreras. En granskning kan ge många beslut. | `event` och referenser i `detail`. Räkna övergångar per typ; summering av alla typer ger antal händelser. För andel misslyckade anrop behövs annat underlag. | Uppslag av granskningssteg eller export. |
| `admin.archiving.previewed`, `admin.archiving.executed`, `admin.archiving.exported`, `admin.archiving.exception.created`, `admin.archiving.exception.deleted`. [Arkiveringsrutter][archiving] | Observerade förhandsgranskningar, gallringskörningar, exporter och livscykel för undantag. | `event` och åtgärdsfält. Räkna volym per typ, policy- och exekveringsfel har ingen enhetlig nämnare här. | Uppslag av arkiveringsåtgärd och dess omfattning. |
| `privacy.data_subject_export.generated`, `privacy.erasure.previewed`, `privacy.erasure.executed`. [Dataskyddsrutter][privacy-routes] | Observerad skapad export eller raderingsåtgärd. Mätning av generering av fil och överföring kan ge egna kapacitetsposter. | `event`, `outcome`, begränsade detaljfält. Räkna säkerhetshändelser per åtgärd. För andel misslyckade exporter välj terminalerna för respektive format och gräns. | Uppslag av skyddad dataskyddsåtgärd. |
| `requirements.hsa_verification.completed`. [Verifieringsrutt][hsa-verify] | Ett skyddat utfall för hanterad verifiering. Inbegriper kvotavslag eller kvotfel, samt verifieringsutfall efter tilldelning. Åtgärdsloggen kan innehålla utfallet efter tilldelning. | `detail.outcome`, `detail.mode`, `detail.purpose`. Täljare är vald kategori, nämnare är alla dessa poster inom vald population. Håll isär lyckad verifiering, ej funnen, konflikt, kvotavslag och tekniskt fel enligt kodens kategorier. | Uppslag av vilken del av fallspecifik verifiering som gav utfallet. Över tid andel kvotfel med skyddad nämnare. |
| `security.csp.violation_reported`. [CSP-hanterare][csp] | En syntaktiskt accepterad och loggad delrapport. En sändning kan innehålla flera rapporter; inställning, begränsningar, upprepningar och fel påverkar täckningen. | `detail` med begränsade CSP-fält. `outcome=success` betyder att en giltig överträdelsesignal loggades. Räkna loggade överträdelser per direktiv, HTTP-underlag krävs för andel rapportanrop. | Uppslag av berört direktiv. Över tid mönster och repetitioner enligt CSP-driftinstruktionen. |
| `ai.input_safety.blocked`, `ai.output_safety.blocked`, `ai.safety_filter.failed`. [AI-säkerhet][safety] | Blockerad indata, blockerad utdata eller fel i säkerhetsfiltret. Samma körning kan även ge en rutt- eller AI-terminal. | Fält för riktning, fas och klassificering i `detail`. Räkna blockeringar per fas. Andel bland alla filterkontroller kräver en separat nämnare för passerade kontroller. | Uppslag av vilken kontroll som blockerade. Forensiskt innehåll kräver godkänd insamling och separat åtkomst. |
| `ai.forensic_capture.requested`, `ai.forensic_capture.enabled`, `ai.forensic_capture.disabled`, `ai.forensic_capture.expired`, `ai.forensic_evidence.accessed`, `ai.forensic_evidence.purged`. [Insamling och åtkomst][forensic] · [Schemalagd rensning][forensic-job] | Förfrågan, aktivering, stopp, utgång, läsåtkomst eller en rensning. En ändring och städjobbets målsummering kan båda skapa poster. | Fönsterreferens och åtgärdsfält i `detail`; räkna övergångar per typ och fönster. `deletedRows` när tillgängligt beskriver arbete. Den uppgiften kan även ingå i städjobbets räkning. | Uppslag av om insamling aktiverades, lästes eller rensades. Över tid kontroll av att perioder stängs och data tas bort. |
| `breadcrumb=detail-key-redacted`, utan `event`. [Redigeringspost][sec] | En extra post per borttaget namn på detaljfält efter huvudposten. Fel i själva loggningen har separat textdiagnostik. | `auditEvent`, `actorSource`, `detailKey`, `ts`. Räkna borttagna fält, filtrera på `event` för verksamhetsutfall. | Uppslag av vilket fält som utlöste redigering. Över tid återkommande oväntade fältnamn. |

<!-- markdownlint-enable MD013 -->

Testerna visar händelser vid inloggning, utloggning och redigering av känsliga
detaljfält. Mottagning i en viss SIEM-instans styrks av driftens eget prov.
[Test av säkerhetsloggen][sec-test] · [Test av återanrop][callback-test] ·
[Utloggningstest][logout-test] · [CSP-drift][csp-doc]

## Övriga processloggar och driftjobb

Fältet `channel` kan saknas även när en post har ett stabilt `event`
eller en annan typnyckel. En console-varning kan kombinera ett
textprefix med ett objekt utan att hela raden är JSON. Båda fallen behöver
korrekt extraktion.
Ingen av raderna nedan matas in i PR 215:s vy för kapacitet av applikationen.

<!-- markdownlint-disable MD013 -->

| Händelse och kod | Mottagare, enhet och täckning | Fält och räkneregel | Driftfråga |
| --- | --- | --- | --- |
| `requirements.<operation>` och motsvarande `.failed`, utan kanal. [Loggskrivare][req-log] · [Tjänsteomslag][service] | Appens ordinarie skyddade processlogg. Ett omslutet tjänsteanrop skriver information om resultat eller fel. Samma arbete kan även ge en kapacitetspost och ett SQL-fel. Felnivån är info för vissa klientfel. | `duration_ms`, `source`, anrops- och skrivarens tidsfält, vid fel `status_code`. För omslutna operationer: `<operation>.failed / (<operation> + <operation>.failed)`. Använd enbart en ström för samma mätning. | Uppslag av ett tjänstefel. Över tid svarstid och felandel inom samma tjänsteoperation. |
| `requirements.manage_import.budget_resolution`, `.budget_stale`, `.validation_session_quota`, `.validation_session_diagnostic` under samma prefix. [Budget][import-budget] · [Importtjänst][import] | Ordinarie skyddad processlogg. Delsteg för budgetläsning, avvikande budgetversion, begränsning av valideringssessioner och diagnostik vid sessionsläsning/-lagring. Flera delsteg kan tillhöra samma importerande anrop. | `event`, `level`, `timestamp` och ruttens `operation`, budget-/kvot- eller diagnosfält. Räkna delsteg per typ. Andel fel i budgetläsning = `outcome=failed / alla budget_resolution` inom respektive fas. `duration_ms` mäter budgetläsningen. För andel misslyckade importer används omslagets slutposter. | Uppslag av budget- eller sessionsproblem. Över tid kvottryck och upprepade diagnoser. |
| `sql.operation.failed`, utan kanal. [Felskrivare][sql] · [Driftinstruktion][sql-doc] | Skyddad stderr. Ett identifierat SQL-fel i applikationen där felreferens begärs. Samma felobjekt under flera fångster dedupliceras inom processen. Distinkta felobjekt, kapacitetsfel och drivrutinsdiagnostik kan samvariera. | `correlation_id`, ibland `request_id`, `operation`, `tool_name`, `source`, `timestamp`, `code` och sanerad `error`. Antal felreferenser över tid går att räkna. Felandel och SQL-latens saknar nämnare respektive varaktighet här. | Uppslag från en användares SQL-felreferens. Över tid upprepade fel per operation. |
| `sql.driver.failed`, utan kanal. [TypeORM-loggning][sql-driver] · [Runtimekonfiguration][sql-config] | Skyddad stderr vid aktiverad felloggning i drivrutinen. Skyddade AI-frågor och vissa skyddade SQL-operationer undantas. Samma fel kan samtidigt leda till `sql.operation.failed`. | `event` och sanerat `error`; inget gemensamt försök-id eller duration. Räkna drivrutinsdiagnoser med känd insamlingsinställning. | Uppslag av felklass i databasanropet. Över tid volym per relevant felklass, med känd loggnivå. |
| `hsa_app_lookup_started`, `hsa_app_lookup_completed` utan kanal. [Strikt klient][hsa-app] | Appens stdout. Start efter konfigurationskontroll men före eventuell hämtning av token. Slut endast när svaret och återlämnad identitet validerats. | `correlation_id`; antal starter och andel observerade lyckade uppslag = parade framgångar/distinkta starter efter avvaktan. En start utan slutpost betyder att ett lyckat uppslag inte har observerats, vilket även kan bero på avbrott eller loggbortfall. Inbyggd duration/felterminal saknas. | Uppslag av om uppslaget nådde slutpost i appen. Över tid andel parade poster och fördelning av felorsaker från andra källor. |
| `hsa_adapter_lookup_forwarded`, `hsa_mock_lookup_handled`, utan kanal. [Adapter][hsa-adapter] · [Katalogmock][hsa-mock] | Adapter respektive katalogmock i utveckling och test skriver egna processposter. Posten beskriver SOAP-vidarebefordran före svar respektive ett behandlingssteg i mocken. Kong kan skriva korrelationen som text. | `correlation_id` och i mock `handling_count` inom processens begränsade cache. Följ en kedja, räkna skilda uppslag med appens startpost. Summering av steg överskattar antalet försök. | Uppslag av vilket led som nåddes. Över tid frekvens av uteblivna steg kräver observation från varje led. [Kongs loggkonfiguration][kong] |
| `hsa_adapter_strict_startup_failed`, `hsa_mock_strict_startup_failed`, utan kanal. [Adapterstart][hsa-adapter-start] · [Start av mock][hsa-mock-start] | Tjänstens stderr vid startfel i strikt profil. Posten gäller en misslyckad komponentstart. | `event` och avgränsade diagnosfält. Andel felstarter kräver tjänstehanterarens alla starter. | Uppslag av komponentens startproblem. Över tid omstarter. |
| `[readiness] check failed` och `[readiness] evaluation failed`. [Readiness-rutt][ready] · [Samordnare][ready-coord] | Appens stderr via console med text och objekt. En misslyckad faktisk kontrollkedja stannar vid första felet. Samtidiga probe-anrop samordnas per process och resultat återanvänds i fem sekunder. Avvisning i Nginx kan sakna händelse i appen. | `check`, `diagnostic`, `reason`, redigerade anrops-id:n, ibland SQL-verifieringsfält. Räkna varningar som misslyckade utvärderingar. Andel misslyckade prober = misslyckade prober / alla observerade prober i extern mätning. | Uppslag av t.ex. SQL, OIDC eller temporär lagring. Över tid tillgänglighet och pendlingsmönster från extern 200/503-kontroll. [Driftgräns][ready-doc] |
| `[sql-runtime-verification] passed`. [Kontroll av applikationens SQL-roll][runtime-verify] | Appens stdout via text och objekt. Lyckad verifiering av SQL-identitet och behörigheter; återanvänds för samma anslutningsobjekt och förväntade användare. Readiness loggar fel separat. | Skyddade verifieringsfält för drift, bland annat `manifestDigest` och behörighetsräknare. Räkna verifieringar, inga underlag för andel lyckade HTTP-prober. | Uppslag av kontrollbevis för en driftsättning. |
| `[generated-output] stale cleanup failed` samt `logSanitizedError` med olika prefix och objekt. [Varning vid rensning][spool] · [Loggskrivare för fel][sql] | Skyddad stderr via text och objekt. Varnar om misslyckad engångsrensning av gamla arbetskataloger eller kompletterar fel i bl.a. kvot, AI och rapportvägar. Den kan följa en separat JSON-felpost. | Prefix, sanerad `error`, ibland `code`, `correlation_id`, `timestamp`, `detail`. Räkna diagnoser per prefix. Använd respektive terminal eller jobbsignal för andelar. | Uppslag av varför en lokal kontroll eller rensning misslyckades. Över tid återkommande problem. |
| `CSP report logging unavailable: settings read failed`. [CSP-hanterare][csp] | Tidsbegränsad textvarning på stderr vid fel när inställningen läses. Tillhörande HTTP-svar får 503. | Prefix och tid. Varningen kan undertryckas för senare anrop i samma fönster. Använd ingressens HTTP 503 för andel misslyckade CSP-anrop. | Uppslag av möjlig lucka i CSP-loggen. Över tid frekvens för observerade varningar. |
| `transient_cleanup.target.completed` på `transient-cleanup`. [Städmoment][cleanup-run] · [Serialisering][cleanup-cli] | Jobbets stdout till skyddad journal i levererad konfiguration. En målsummering efter kontroll/batcher, med `success`, `failure` eller `not_applicable`. Kvarvarande kö kan vara stor även vid lyckat begränsat arbete. | `kind`, `duration_ms`, `expired_row_count`, `expired_stored_bytes`, `oldest_expired_age_ms`, `remaining_expired_row_count`, `deleted_rows`, `deletion_count_status`, eventuellt `target_execution_failed`. Andel per tillämpligt mål = `failure / (success + failure)` när täckningen är känd. Summera inte med körningens aggregerade `deleted_rows`. | Uppslag av fel i en måltyp eller osäker radering. Växande kö kräver tidsserie för samma `kind` och ålder. |
| `transient_cleanup.run.completed` på `transient-cleanup`. [Körning][cleanup-run] · [CLI][cleanup-cli] | Jobbets stdout. Summering för flera mål. CLI kan också syntetisera samma typ med `runner_execution_failed` vid konfiguration, anslutning, kontrakt, ursprungligt körfel eller sent stängningsfel. En körning kan ge två slutposter eller sakna slutpost vid rapporteringsbortfall. | `outcome`, `reporting_outcome`, `duration_ms`, `failure_code`, `deleted_rows`, `deletion_count_status`. För tillförlitlig andel använd misslyckade körningar enligt tjänstens slutstatus/alla observerade tjänstestarter. Använd schemat plus start-/körhistorik för uteblivna körningar. Gruppera journalen per tjänsteaktivering, eftersom JSON saknar eget körnings-id. | Uppslag av utfört arbete och rapporteringsfel. Över tid larma om felstatus, utebliven körning eller växande arbetskö enligt driftrutin. |
| `transient_cleanup.contract.verified`, `transient_cleanup.schema.verified`, utan kanal. [Bevislägen][cleanup-cli] · [Bevisverktyg][cleanup-evidence] | Städkörarens stdout i särskilt läge för kontroll. Kontraktsfel kan ge `runner_execution_failed`; schemaverifiering kan följa genomförd städning i bevisläget. | `outcome` och för schemabevis `schemaVersion`, `schemaFingerprint`, `targets`. Räkna separat per kommando; jämför schema och måltillämplighet med releaseunderlag. | Uppslag vid uppgradering. Över tid jämförbarhet mellan versioner kräver bevarade körbevis. |
| Azure-kommandoposter utan händelsenamn eller kanal. [Skrivare][azure-log] · [Anrop][azure-commands] | Lokala filer per dygn under kontextens loggkatalog för tillåtna operatörer. En åtgärd eller ett kommandoutfall, ibland flera poster per kommando. | `timestamp`, `command`, `actionCategory`, `result`, `targetType`, sanerade feluppgifter och miljö-/resursfält. Inget generellt körnings-id eller duration. Gruppera åtgärdstyper utan att behandla dem som antal kommandon. | Uppslag av åtgärd och resultat. En komplett felandel kräver en fast population av kommandoanrop. |
| Livscykelloggpost för Azure-utvecklingsmiljö (`recordType=azure-development-environment-lifecycle`). [Lokal skrivare][azure-life] | Lokal `.azure/logs`-fil. Ett tillgängligt terminalt start- eller stoppförsök. Loggningen kan misslyckas oberoende av livscykelutfallet. | `command`, `terminalResult`, `failurePhase`, `observedState`, `action`, `mutationAccepted`, `elapsedMilliseconds`. Andel observerade fel = poster med `failurePhase`/alla giltiga poster av denna typ. | Uppslag om VM-operation begärdes, vilket tillstånd som observerades och var ett försök stannade. Över tid varaktighet per kommando/utfall. |
| Databasjobbens `migrate --json`, `seed:required --json` och `seed:optional --json`. [Kommando och utfall][db-cli] · [Driftkontrakt][db-job] | Versionerade resultatdokument på stdout och separata diagnoser på stderr. Pipeline eller operatör behåller ett dokument per försök i skyddat driftunderlag. Delstegsresultat och enskilda standardposter ingår i samma dokument. | `runId`, `release`, `operation`, `startedAt`, `completedAt`, `status`, `phase`, transaktionsstatus, bekräftade delsteg. Andel misslyckade = `status=failed / distinkta runId` per operation, under förutsättning att alla försök bevaras. `completed_with_omissions` redovisas separat. | Uppslag av fas, genomförd transaktion och eventuellt senare fel. Över tid andel, duration och återkörningar per release. |
| Jobbens strukturerade statussvar och verifieringar, däribland `migration-status`, `permission-status`, `permission-reconcile`, kontroll och rotation av rotnycklar, återställningskontroller, AI-driftsättningsbevis och staging-liveprov. [Databasjobb][db-job] · [AI-driftsättningsgrind][ai-gate] · [Staging-liveprov][ai-staging] | CLI-resultat eller verifieringsartefakter. Rapportering kan bestå av flera delsteg och ett terminalt processutfall. Skyddad pipeline-/operatörsåtkomst enligt respektive driftinstruktion. | Använd kommando, status, processens slutstatus, release- eller miljöreferens och relevanta bevisfält. Ingen gemensam loggbaserad nämnare eller tidsserie för varaktighet. | Uppslag av om en release eller en avsedd sökväg uppfyller verifieringsvillkoren. Leverans till en vy för drift kräver egen insamling. |
| HSA-testtopologins `hsa_wrong_server_decoy_ready`, `hsa_wrong_server_decoy_connection`, `hsa_wrong_server_decoy_tls_rejected`, `hsa_wrong_server_decoy_request` och `hsa_runtime_inspection_verified`. [Testserver][hsa-decoy] · [Inspektion][hsa-inspect] | Respektive testcontainers stdout, i test- eller utvecklingsmiljön. Start, anslutnings- och TLS-/HTTP-steg, eller verifierat inspektionsresultat. | `event`, `role` eller kontrollräknare. En anslutning kan ge flera delsteg. Använd ett isolerat test och förväntade poster som provbevis. | Uppslag av om ett test nådde avsedd kontrollpunkt. Produktionens HSA-volym kräver produktionens egna observationer. |

<!-- markdownlint-enable MD013 -->

Städjobbet kan tappa sin sista post när loggmottagaren fallerar. Vid
`deletion_count_status=uncertain` kan en batch ha hunnit verkställas utan
kvittens. Jobbets slutstatus anger resultatet. Publicerade rader anger känd
framdrift och timerns nästa körning anger förväntad fortsatt städning.
[Test av rapporteringsfel][cleanup-test] · [Driftinstruktion][cleanup-doc] ·
[Test av readiness][ready-test]

Appens HTTP-mottagare diagnostiseras också via Nginx. Den levererade
produktionsloggen är text med status och upstream, utan inbyggd
`request_time` i loggformatet. En observatör kan räkna ingressanrop per status
med komplett insamling. För klientens fulla svarstid, timeout, utebliven probe
eller överföring behövs andra mätpunkter. Rena JSON-utdata från
konfigurationsrendering, provisionering av certifikat, testverktyg och
skannrar har sina egna kommandokontrakt. [Nginx][nginx] ·
[Åtkomst och klient-IP][edge-doc] ·
[Provisionering av certifikat][hsa-provision]

### Tjänsteoperationer med dubbla loggformat

Tjänsteomslaget mäter följande operationer. För varje namn finns en ordinarie
post och en kapacitetspost för det omslutna arbetet. Tjänstens
auktoriseringskontroller kan ligga före omslaget.

<!-- markdownlint-disable MD013 -->

| Tjänst | Operationer |
| --- | --- |
| [Krav][req-service] och [applikationskoppling][apps-service] | `requirements.query_catalog`, `requirements.get_requirement`, `requirements.manage_requirement`, `requirements.transition_requirement`, `requirements.manage_requirement_applications` |
| [Kravspecifikationer][spec-service] | `requirements.list_specifications`, `requirements.get_available_specification_requirements`, `requirements.get_specification_items`, `requirements.list_graduation_target_areas`, `requirements.graduate_specification_local_requirement`, `requirements.add_to_specification` |
| [Import][import] | `requirements.manage_import`, `requirements.get_import_schema`, `requirements.get_import_instruction`, `requirements.get_import_ai_request_template`, `requirements.get_import_reference_data` |
| [Avvikelser][deviation] och [förbättringsförslag][suggestions] | `requirements.list_deviations`, `requirements.manage_deviation`, `requirements.list_suggestions`, `requirements.manage_suggestion` |
| [Behovsreferenser][needs] och [normreferenser][norms] | `requirements.manage_needs_reference`, `requirements.manage_norm_reference` |

<!-- markdownlint-enable MD013 -->

## Räkneregler i ett syntetiskt fall

Anta att genereringsrutten registrerar ett misslyckat strömslut efter 34
sekunder med `status_code=503`. HTTP-svaret kan redan ha fått status 200
när strömmen öppnas. Kodens gräns för långsamma anrop är 30 sekunder.
Samma `request_id` och `operation` får en slutpost och en tröskelvarning.
Båda har `outcome=failure`. Här visas ett urval av fälten från JSON.
[Slutpost][generate] · [Strömsvar][generate-stream] · [Tidsgräns][ai-limit]

```text
event                        event_id  request_id  outcome  duration_ms
capacity.operation.failed    post-A    req-1       failure        34000
capacity.threshold_exceeded  post-B    req-1       failure        34000
```

Med båda transporterna kan fyra loggrader observeras. Samma `event_id`
representerar samma post över JSON och OTLP. Efter deduplicering finns två
händelser. Filtrering på terminalhändelser för den här operationen ger ett
uppmätt försök, ett fel, en tidsobservation på 34 sekunder och en
långsamhetsvarning i den separata varningsserien. Om nio andra försök
lyckas i samma intervall är felandelen `1 / (9 + 1) = 10 %`. Eventuella
429-avslag redovisas separat. Leverantörens återförsök räknas via
`ai_attempt_terminal`, med separat nämnare. [OTLP-koppling][otel-cap] ·
[Försöksslut][ai-attempt]

Vid radgränsen för en export skickas en ensam `capacity.threshold_exceeded`
med `capacity_reason=item_limit_exceeded` och `status_code=422`. Räkna den
som ett avslutat försök med kapacitetsavvisning. Ett anrop kan ge både lyckad
tilldelning av
exportkvot och senare fel vid frisläppning, med samma `operation` och utan
fält för fas. Där räcker det att räkna felposter för driftlarm. En separat
nämnare behövs för att beräkna felandel för SQL-tilldelning.
[Terminalskrivare][output] · [Kvotens kod][admission]

## Grafana, dokumenterade larm och verifierad leverans

- **Huvudgrenen.** Kapacitet, AI-körningar och säkerhetslogg har separata
  processflöden. Driftinstruktionerna föreskriver insamling. Huvudgrenen
  levererar ingen förkonfigurerad Grafana-vy för dem. Appen emitterar de tre
  föreskrivna
  AI-larmen. Direkt leverans till respektive jour och granskning av
  mottagaråtkomst kräver prov i målmiljön. Driftinstruktionen för kapacitet
  anger även AI-fel över 5 % på 15 minuter, över 20 strypningar på 10 minuter,
  larm vid kvotfel för export, HSA-kvotfel eller upprepade temporära
  lagringsfel,
  p95 över 30 s för AI-generering, p95 över 10 s för rapportdata samt
  ökande daglig kostnad eller antal använda token. Använd de avgränsade
  nämnarna och skilj datahämtning från rendering.
  [Kapacitetslarm][capacity-alerts] ·
  [Föreskrivna AI-larm][ai-alerts]
- **PR 215.** Node.js registrerar privata leverantörer när
  `OTEL_SDK_ENABLED=true` och minst en OTLP-slutpunkt finns. Allmän eller
  signalspecifik slutpunkt styr vilka signaler som exporteras. En giltig
  inkommande `traceparent` följer med där anropsplatsen skickar sitt
  request-objekt till skrivaren.
  `CAPACITY_JSON_LOGS_ENABLED=false` stänger av kapacitetsradens JSON-utskrift.
  Kapacitetshändelser skickas som räknare, eventuella histogram, ett span
  och en till spanet kopplad loggpost. Det finns ingen generell insamling av
  övriga console-loggar eller automatisk instrumentering av alla HTTP-anrop.
  Exportören tillämpar SHA-256 på `request_id` och `correlation_id` i
  godkänt format. `event_id` är gemensamt för transporterna. Biblioteken
  grupperar loggar och span i batcher och exporterar mätvärden periodiskt.
  Insamling och beständig lagring behöver verifieras per miljö.
  [Registrering][otel-config] · [Inställning][otel-settings] ·
  [Transport][otel-providers] · [Signalattribut][otel-signals]
- **Vyn för utveckling på PR-huvudet.** Collector tar emot OTLP och matar
  Prometheus, Loki och Tempo. Grafana har paneler för händelsevolym, fel och
  strypning, p50/p95/p99, status, objekt- och bildvolym, token, kostnad,
  de senaste loggraderna och spår. Den levererade Compose-konfigurationen
  binder ingångsportar till loopback och Grafana tillåter anonym
  läsåtkomst där. Azure-guiden beskriver separata rootless Quadlet-tjänster,
  lokala volymer och SSH-vidarebefordran. Sådan åtkomst beskriver
  vyn för utveckling. PR-huvudets lokala förval slår på OTLP mot loopback,
  medan det produktionslika förvalet stänger av SDK:n. Produktionens
  åtkomst, retention och larmleverans avgörs
  av produktionsplattformen. [Collector][collector] · [Paneler][dashboard] ·
  [Compose][compose] · [Azure-guide][otel-azure] ·
  [Lokala förval][otel-dev-env] · [Produktionslikt förval][otel-test-env]
- **Tolka panelerna efter mätpunkt.** Händelseräknaren ökar för varje post,
  inklusive långsamhetsvarningar. Felpanelen filtrerar på
  `outcome=failure|throttled` och visar händelsetakt, vilket kan inkludera
  både AI-felet och dess varning. För histogram och volymer utesluter
  exportören tröskelvarningar utan `capacity_reason`; andra terminaler och
  gränsavslag med mätvärden ingår. En godtycklig mätserie per operation har
  därför varken universell fördelning av svarstider eller allmän
  HTTP-nämnare. Filtrera på mätpunkt, utfall och relevant tidsfönster.
  [Exportörens mätregler][otel-signals] · [Panelernas frågor][dashboard]
- **Verifierat under arbetet med PR 215.** PR-beskrivningen redovisar två
  autentiserade upphandlingsrapporter som gav giltig PDF. Ett isolerat
  prov med JSON på respektive av fann inkommande trace-id i Tempo, kopplad
  logg i Loki och renderingstid i Prometheus. Terminalen visade en
  renderingsrad med JSON på och noll med JSON av. Det dokumenterade provet
  föregår den nu granskade uppdelningen i fem tjänster.
  På PR-huvudet finns kod, konfiguration och automatiserade tester för
  signalerna, inklusive återgång vid fel i initiering. De granskade
  beläggen omfattar ingen bekräftad leverans
  från hela Azure-topologin med fem tjänster eller produktionsplattformen till
  Grafana, SIEM eller jour. [Rapporterad provkörning][pr] ·
  [Test av transport][otel-test] · [Test av leverantörer][providers-test] ·
  [Verifieringsinstruktion][otel-azure]

## Underlag för nästa driftbeslut

Utgå från de dokumenterade AI-mottagarna när aviseringarna provas. För
varje prioriterad signal behöver drift kunna följa ett syntetiskt exempel
från källan via insamling och vy till avsedd mottagares första åtgärd.
Utebliven körning, växande kö, andel och p95 kräver observationer över tid.
Där tabellen anger okänd nämnare behövs en kompletterande källa som ingress,
timer eller tjänstens slutstatus innan en andel visas. Skyddade fält stannar i
respektive kanal.
[AI-incidentrutin][ai-alerts] · [Readiness-gräns][ready-doc] ·
[Städövervakning][cleanup-doc]

[main]: https://github.com/viscalyx/Kravhantering/commit/f69d407db9d0091e1f7fc41625d75e6ffa882360
[otel]: https://github.com/viscalyx/Kravhantering/commit/5a022be9f5d180286d17db7685edab63021b5a27
[action-log]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/security-privacy/audit-log.md
[adr]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/adr/0020-kapacitetsobserverbarhet-via-plattformen.md
[cap]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/observability/capacity.ts#L124-L220
[capacity]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/operations/capacity-management.md
[otel-cap]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/lib/observability/capacity.ts#L126-L224
[ai-log]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/observability/ai-runs.ts#L39-L151
[ai-alerts]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/operations/ai-connections.md#L603-L653
[sec]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/auth/audit.ts#L200-L255
[sec-doc]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/security-privacy/auth-how-it-works.md#L309-L384
[forensic]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/ai/forensic-capture.ts#L130-L548
[sql-doc]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/operations/sql-error-references.md
[hsa-app]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/hsa/strict-person-lookup.ts#L425-L511
[cleanup-unit]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/production/bin/kravhantering-cleanup.sh#L40-L96
[azure-doc]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/development/azure-vm-remote-ssh-internals.md#L147-L181
[request-ids]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/observability/request-ids.ts
[generate]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/ai/generate-requirement-import/route.ts#L104-L400
[repair]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/ai/repair-requirement-import-json/route.ts#L106-L364
[otel-helper]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/lib/observability/capacity.ts#L230-L283
[ai-throttle]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/ai/requirement-import-shared.ts#L402-L454
[service]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/service-shared.ts#L215-L301
[library]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/list-query.ts#L322-L358
[spec-service]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/service-specifications.ts#L220-L701
[import-cap]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/import-capacity.ts#L29-L52
[hsa-verify]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/requirement-responsibility-people/verify/route.ts#L196-L349
[admission]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/generated-output/actor-quota.ts#L35-L197
[output]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/generated-output/operation.ts#L44-L238
[csv]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/generated-output/csv-runner.ts#L51-L155
[list-pdf]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/%5Blocale%5D/requirements/reports/pdf/list/route.ts#L249-L371
[privacy-file]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/privacy/data-subject-export-output.ts#L156-L230
[otel-report]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/app/%5Blocale%5D/specifications/%5BspecificationId%5D/reports/pdf/%5Bprofile%5D/route.ts#L77-L118
[sync-pdf]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/pdf/synchronous-generation.ts#L103-L111
[main-report]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/%5Blocale%5D/specifications/%5BspecificationId%5D/reports/pdf/%5Bprofile%5D/route.ts#L77-L107
[ai-run]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/ai/run-coordinator.ts#L156-L202
[ai-start]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/ai/run-coordinator.ts#L655-L745
[ai-end]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/ai/run-coordinator.ts#L1163-L1239
[ai-attempt]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/ai/run-coordinator.ts#L1050-L1105
[ai-probe]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/ai/run-coordinator.ts#L470-L652
[ai-manual]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/ai/run-coordinator.ts#L580-L652
[ai-blocked]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/ai/integration-layer.ts#L515-L554
[ai-run-test]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/__tests__/ai-run-coordinator.test.ts
[ai-log-test]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/tests/unit/ai-run-observability.test.ts
[login]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/auth/callback/route.ts#L87-L106
[role-change]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/auth/callback/route.ts#L490-L523
[logout]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/auth/logout/route.ts#L44-L93
[session]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/proxy.ts#L320-L363
[token]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/auth/mcp-token.ts#L148-L323
[mcp]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/mcp/route.ts#L10-L36
[mcp-http]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/mcp/http.ts#L122-L158
[csrf]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/auth/csrf.ts#L29-L60
[requirements-security]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/security-audit.ts#L444-L624
[access-policy]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/access-review/route-audit.ts#L72-L108
[privileged]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/admin/privileged-audit.ts#L228-L291
[access-routes]: https://github.com/viscalyx/Kravhantering/tree/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/admin/access-reviews
[archiving]: https://github.com/viscalyx/Kravhantering/tree/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/admin/archiving
[privacy-routes]: https://github.com/viscalyx/Kravhantering/tree/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/privacy
[csp]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/security/csp-reports.ts#L247-L323
[safety]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/ai/safety.ts#L598-L715
[forensic-job]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/transient-cleanup/ai-forensic-evidence.ts
[sec-test]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/tests/unit/auth-audit.test.ts
[callback-test]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/tests/unit/auth-callback-audit.test.ts
[logout-test]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/tests/unit/auth-logout-audit.test.ts
[csp-doc]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/operations/csp-reporting.md
[req-log]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/logging.ts
[import-budget]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/import-service.ts#L540-L583
[import]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/import-service.ts#L2670-L3418
[sql]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/http/safe-errors.ts#L187-L264
[sql-driver]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/typeorm/ai-verification-sql-logger.ts
[sql-config]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/typeorm/sqlserver-config.ts#L182-L205
[hsa-adapter]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/hsa-person-lookup-adapter/src/strict-server.mjs#L280-L338
[hsa-mock]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/hsa-directory-mock/src/strict-server.mjs#L78-L110
[kong]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/kong/strict-runtime.env
[hsa-adapter-start]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/hsa-person-lookup-adapter/src/strict-server.mjs#L397-L409
[hsa-mock-start]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/hsa-directory-mock/src/strict-server.mjs#L217-L229
[ready]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/ready/route.ts#L173-L267
[ready-coord]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/readiness/coordinator.ts
[ready-doc]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/operations/readiness-probe-boundary.md
[spool]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/generated-output/spool.ts#L281-L317
[cleanup-run]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/transient-cleanup/runner.ts#L100-L230
[cleanup-cli]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/transient-cleanup/cli.ts#L113-L282
[cleanup-evidence]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/production/bin/kravhantering-cleanup-evidence.sh
[azure-log]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/scripts/azure-dev/AzureDev.Logging.psm1#L215-L264
[azure-commands]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/scripts/azure-dev.ps1#L773-L898
[azure-life]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/scripts/azure-dev/AzureDev.Lifecycle.psm1#L429-L625
[db-cli]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/scripts/db-sqlserver-admin.mjs#L2220-L2415
[db-job]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/db-job/README.md
[ai-gate]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/scripts/release/ai-deployment-gate.mjs#L504-L578
[ai-staging]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/scripts/release/ai-staging-live-probe.mjs#L430-L461
[hsa-decoy]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/hsa-mtls-topology/wrong-server-decoy.mjs
[hsa-inspect]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/hsa-mtls-topology/runtime-inspection.sh
[cleanup-test]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/__tests__/transient-state-cleanup-cli.test.ts#L518-L542
[cleanup-doc]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/operations/transient-state-cleanup.md#L178-L229
[nginx]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/production/nginx/nginx.conf#L16-L22
[edge-doc]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/operations/access-log-and-client-ip-trust.md
[hsa-provision]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/containers/hsa-mtls-provisioner/src/cli.mjs#L150-L173
[req-service]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/service-requirements.ts
[apps-service]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/requirement-application-mutations.ts#L204-L235
[deviation]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/service.ts#L650-L741
[suggestions]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/service-suggestions.ts
[needs]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/service-needs-references.ts#L117-L146
[norms]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/requirements/service-norm-references.ts#L206-L239
[capacity-alerts]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/docs/operations/capacity-management.md#L219-L265
[otel-config]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/instrumentation.ts
[otel-settings]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/lib/observability/otel-config.ts
[otel-providers]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/lib/observability/capacity-providers.ts
[otel-signals]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/lib/observability/capacity-signals.ts
[collector]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/dev/otel/collector.yml
[dashboard]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/dev/grafana/provisioning/dashboards/kravhantering-capacity-observability.json
[compose]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/docker-compose.otel.yml
[otel-azure]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/docs/development/azure-vm-remote-ssh-development.md#browse-the-capacity-dashboard
[pr]: https://github.com/viscalyx/Kravhantering/pull/215
[otel-test]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/lib/__tests__/capacity-otel.test.ts
[providers-test]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/lib/__tests__/capacity-providers.test.ts
[ai-limit]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/ai/requirement-import-shared.ts#L49-L55
[generate-stream]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/app/api/ai/generate-requirement-import/route.ts#L297-L403
[runtime-verify]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/typeorm/runtime-verification.ts#L193-L232
[cap-test]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/tests/unit/capacity-observability.test.ts
[output-test]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/tests/unit/generated-output-operation.test.ts
[admission-test]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/lib/__tests__/export-actor-quota.test.ts
[ready-test]: https://github.com/viscalyx/Kravhantering/blob/f69d407db9d0091e1f7fc41625d75e6ffa882360/tests/unit/ready-route.test.ts
[otel-dev-env]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/.env.development#L46-L52
[otel-test-env]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/.env.prodlike#L18-L22

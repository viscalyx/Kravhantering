# Loggning för Kravhanterings arbetsflöden

Den här inventeringen hjälper support, förvaltare och drift att avgöra vilken
källa de ska använda när en åtgärd misslyckas, går långsamt eller ger ett
oklart besked. Den utgår från sidor och klientflöden, REST, MCP,
integrationsgränser och bakgrundsarbete. Bedömningen avser
[huvudgrenen `f69d407d`][main] och jämför den med
[OpenTelemetry-arbetet `5a022be9`][otel]. Händelsernas fält och exakta
räkneregler finns i [JSON-logginventeringen `7cd43800`][json].

## Områden i korthet

- **Täckt för den angivna frågan:** tid till åtkomstbesked vid inloggning,
  publicering av kravversion, sparande av kravunderlagets egna uppgifter,
  readiness, schemalagd städning och extern loggleverans.
- **Delvis täckt:** övriga kravändringar, import, rapporter och exporter,
  AI-körning och AI-hälsa, HSA-verifiering, MCP-verktyg, Admin Center,
  CSP-rapportering och bakgrundsarbete.
- **Inget särskilt beslut:** utloggning och befintlig session, allmänt
  klientarbete, läsning och sökning, övriga ändringar i kravunderlag
  inklusive ändringar av flera krav och avtal, förvaltning inklusive
  RFI-låsning,
  avsteg och förbättringsförslag, AI-säkerhet och övrig AI-konfiguration,
  åtkomstgranskning, dataskydd och verksamhetsgallring.

Tabellen nedan anger befintligt underlag, ansvar och prov per område.

## Så läses täckningen

- **Täckt** betyder att ett beslut ger ett konkret uppdrag för den angivna
  drift- eller supportfrågan. Kolumnen för befintligt underlag visar hur
  långt koden räcker.
- **Delvis täckt** betyder att beslutet gäller en del av flödet eller bara
  ett av flera möjliga utfall.
- **Inget särskilt beslut** betyder att en områdesspecifik driftfråga är
  öppen. De gemensamma besluten om SQL-fel och loggströmmar gäller där de
  är tillämpliga. En ny signal behöver en fråga som påverkar vad någon gör.

Koden visar var en observation kan skapas. Ett beslut anger vilket
besked verksamheten behöver. Leverans är ett separat prov i en namngiven
miljö och omfattar den faktiska mottagaren, läsbehörigheten och eventuell
notifiering till jouren. För ett generellt mått på HTTP-trafik kan den
konfigurerade kantens åtkomstlogg ge metod, sökväg, status och svarsstorlek.
Ett sådant mått visar kantens anrop, inklusive anrop som avvisas innan
applikationens mätpunkter. Det anger varken användarens avsikt eller
transaktionens utfall. [Åtkomstloggens kontrakt](../operations/access-log-and-client-ip-trust.md)
· [Skydd av REST-ingångar][rest-policy]

### Beslut som styr jämförelsen

1. **Publicering av granskad kravversion.** Räkna varje identifierat
   publiceringsförsök en gång över REST och MCP. Mät hela servertiden från
   mottagning till besked, inklusive behörighet, skrivning och återläsning.
   Avbruten arkivering hör till en egen övergång och okänd avsikt till
   oklassificerad statusövergång. Håll svarsutfall och känt skrivutfall
   åtskilda. Jourgräns sätts i målmiljön för återkommande tekniska fel eller
   varaktig långsamhet som behöver åtgärdas.
   [Tjänstens övergång][transition]
2. **Sparande av kravunderlagets egna uppgifter.** Räkna varje `PUT` eller
   `PATCH` vid den gemensamma REST-ingången, även avslag och accepterade
   oförändrade värden. Mät hela serverns svarstid. Registrera förväntat
   avslag, lyckat svar eller tekniskt svarsfel och vad som är känt om
   skrivningen: ej påbörjad, bekräftat återställd, bekräftat slutförd eller
   okänd. En bekräftad skrivning omfattar även Åtgärdsloggen. Byte av
   kravunderlagsansvarig, lokal validering och webbläsarens återläsning hör
   till andra steg. [REST-ingång][spec-update] · [Transaktion][spec-mutation]
3. **Support vid SQL-fel.** En begriplig feltext, felreferens och UTC-tid
   ska följa felet till användaren i alla användaråtgärder. Behörig personal
   använder samma referens i skyddad diagnostik utan att vara beroende av
   ett spår. Vid okänt skrivutfall kontrolleras sparat tillstånd och
   Åtgärdsloggen där den finns, före råd om nytt försök. För tekniska fel
   vid publicering och sparande behövs motsvarande uppslag även när
   orsaken ligger utanför SQL. Support återkopplar vad som är belagt och
   när åtgärden fungerar igen. [SQL-felreferenser](../operations/sql-error-references.md)
   · [SQL-felhantering][safe-sql] · [Svarstext][response]
4. **Räkning från JSON.** Räkna den observation som frågan gäller. En
   kapacitetsvarning kan vara en extra tröskelträff eller ett faktiskt
   terminalt gränsutfall. `event_id` identifierar kopior av samma händelse
   mellan JSON och OTLP. För felandel krävs alla utfall i samma avgränsning.
   En tjänsteobservation, en HTTP-begäran, en AI-körning, ett
   leverantörsförsök och en mottagen fil har var sin mätpunkt.
   [JSON-logginventering][json] · [Kapacitetshändelser][cap]
5. **Grafana och jour.** Visa miljö, pågående fel, start och återhämtning
   för de tre AI-larmen, kvotsamordning, rapportlagring, readiness och
   schemalagd städning. Uteblivna observationer ska ge **okänt**. Ordinarie
   JSON ska fortsätta med eller utan extern leverans. När en mottagare är
   konfigurerad behövs överlämningsprov vid start, varning vid första
   leveransfelet, återförsök, periodiska påminnelser och återhämtningspost.
   Leveransfel ska lämna readiness och användartrafik opåverkade.
   [Kapacitetshantering](../operations/capacity-management.md)
   · [Readiness](../operations/readiness-probe-boundary.md)
6. **Mottagare, åtkomst och retention.** Plattformen ansvarar för vart
   strömmarna skickas.
   Operatören har `Admin` i Kravhantering och separat läsbehörighet hos
   mottagarna. Fliken **Loggning** i Admin Center ska ge inställningar och
   syntetiska leveransprov med testreferens. Varje ström börjar med 30
   dagar. Operatören får ändra tiden per ström och ska se brytdatum före en
   förkortning. Minst en skyddad tidsordnad vy ska visa alla
   loggposter hos plattformen, även när kanal eller format saknas. Visa
   mottagningstid med tydlig markering om giltig händelsetid saknas.
   [Admin Center](../governance/admin-center.md)
   · [Ansvar för loggströmmarna][log-adr]
7. **Tid till åtkomstbesked vid interaktiv inloggning.** Mät från en giltig
   begäran till `/api/auth/login` till den första skyddade
   resursens besked om tillåten eller nekad åtkomst. Mät även från
   omdirigering till mottaget återanrop och använd värdet efter ordinarie
   validering. Sluttiden tas före utbytet av kod. Mät inloggningsrutt,
   återanrop och åtkomstkontroll var för sig. Utbytet av kod ingår i
   återanropets tid. Sparad session är en
   milstolpe. Mät MFA-svarstid separat om identitetsleverantören säkert kan
   tillhandahålla den, annars visas **MFA-tid saknas**. Försök utan matchat
   återanrop inom fem minuter får eget utfall och tider utan slutligt
   åtkomstbesked ligger utanför fördelningen till besked. En redan giltig
   applikationssession utgör inget nytt försök. Bortfall av mätningen får
   aldrig ändra åtkomstbeskedet.
   [Inloggningsflödet](../security-privacy/auth-how-it-works.md)
   · [Identitetsleverantörens gräns](../integrations/external-idp-handoff.md)

## Arbetsflöden och ansvar

I sista kolumnen anges vem som kan använda underlaget och ett prov som
visar om det räcker. Gör proven i en namngiven testmiljö med syntetiska
uppgifter. Tabellens signaler avser huvudgrenen om OpenTelemetry-arbetet
anges separat.

<!-- markdownlint-disable MD013 -->

| Område | Beslutstäckning och befintligt underlag | Fråga, ansvar och prov |
| --- | --- | --- |
| **Interaktiv inloggning, SSO och MFA** | **Täckt** för tiden till första åtkomstbeskedet. Inloggningsrutten skapar tillstånd och skickar vidare till leverantören. Återanropet loggar observerade inloggningsutfall i Säkerhetsloggen och sparar sessionen. Koden visar bara delsteg. [Login och callback][auth-routes] | Drift och identitetsleverantörens ägare jämför tillåten och nekad första åtkomst, SSO utan ny MFA, avsiktligt 20 sekunders längre MFA-svar och försök utan återanrop. Kontrollera en terminal per försök och testa telemetribortfall med samma behörighetsutfall. |
| **Utloggning, befintlig session, REST-åtkomst och MCP-token** | **Inget särskilt beslut** om tid eller tillgänglighet. Säkerhetslogg för bland annat utloggning, vissa avslag och avvisade token. `/api/auth/me` är en separat sessionsläsning och MCP har en egen transport- och behörighetsgräns. [Auth-rutter][auth-routes] · [MCP-ingång][mcp-route] · [REST-policy][rest-policy] | Support skiljer utloggad användare från nekad behörighet med godkända uppgifter. Drift och säkerhetsfunktionen provar utgången session respektive avvisad tjänsttoken och jämför klientbesked, status och skyddad händelse. |
| **Startsida, navigering och lokalt klientarbete** | **Inget särskilt beslut** för renderingsfel, uteblivna moduler eller lokala fel i språk, tema, filter, kolumnval, hjälp och osparade ändringar. Vyerna som visas vid fel erbjuder återhämtning och kan visa ett digest när ett sådant finns. Kantens logg gäller HTTP. Gemensamma SQL-felkrav gäller serveråtgärder som startas från vyn. [Felåterhämtning][recovery] · [Robusthet](../manual-tests/robusthet.md) · [Samarbete](../manual-tests/samarbete.md) | Support provar ett klientfel efter en lyckad laddning och ett separat serverfel. Skicka tid, vy, version, felreferens när den finns och observerat resultat till förvaltaren. Pröva om informationen skiljer ett lokalt problem från ett fel som kräver driftåtgärd. |
| **Kravbibliotek, sökning, kravdetalj och versionshistorik** | **Inget särskilt beslut** för lästid eller feltäckning. Kravlistans serverförladdning och instrumenterade listsidor i REST/MCP har avgränsade mätpunkter. Tjänsteomslaget loggar valda läsningar. Versions- och detaljsidor har också egna anrop och behörighetskontroller. [Kravlistans sida][library-page] · [Frågor per sida][library] · [Tjänstens kravhantering][transition] | Drift och kravbibliotekets förvaltare testar första listladdning, nästa sida och en långsam eller misslyckad sökning och skiljer dem från en direktladdad detalj. Använd sidans mätpunkt för p95 och en jämförbar population för felandel. |
| **Publicering av kravversion** | **Täckt** av ett särskilt försöksbeslut och SQL-stödet. `requirements.transition_requirement` mäter ett senare tjänstesteg för flera övergångar. Efter lyckad skrivning kan återläsningen ge 404. Målpunkten omfattar tidigare behörighetskontroll och ett bekräftat eller okänt skrivutfall. [REST-övergång][transition-route] · [Tjänsten för krav][transition] · [MCP-verktyg][mcp-tools] | Drift och förvaltaren av kravbiblioteket provar REST från UI, MCP, förväntat avslag, bekräftad återställning, fel efter bekräftad skrivning och okänt utfall. Avbruten arkivering ska ge noll publiceringsförsök. Support kontrollerar sparad version och Åtgärdsloggen vid oklarhet. Jouren följer återkommande tekniska fel i målmiljön. |
| **Skapa och redigera krav, granska, arkivera, återställa och ta bort utkast** | **Delvis täckt** genom SQL-stödet och räkning av de instrumenterade tjänsteoperationerna. Övriga statusövergångar har inget eget försöksbeslut. Kravformuläret visar feltext och tappar referens och tid från ett vanligt SQL-felsvar. [Tjänsten för krav][transition] · [Kravformuläret][requirement-form] · [Livscykeln](../governance/lifecycle-workflow.md) | Förvaltaren av kravbiblioteket och support provar skapa och redigera med kontrollerat SQL-fel hela vägen från svar till UI och skyddad post. Vid tidskonflikt eller okänt skrivutfall prövas om sparad version och Åtgärdsloggen ger besked utan en ny skrivning. |
| **Kravimport till biblioteket och lokala krav i kravunderlag** | **Delvis täckt** genom SQL-stödet och JSON-räknereglerna. Biblioteksimportens tjänstemätning omfattar `manage_import`, medan `requirements.import.execute` kan logga samtidighetsavslag. Förhandsgranskning, valideringssessioner och lokal import har egna vägar. AI-generering och reparation mäts som egna operationer. [Importtjänst][import] · [Importgräns][import-capacity] · [Lokala importer][local-import] | Importförvaltaren och drift provar en lyckad förhandsgranskning, kapacitetsavslag och avbruten eller misslyckad körning. Kontrollera om något sparades och om rätt session kan användas. Utgå från utförandets population för en andel, separat från förhandsgranskningar och AI-körningar. |
| **Kravunderlagets egna uppgifter** | **Täckt** av särskilt försöksbeslut och SQL-stödet. `PUT` och `PATCH` går genom samma uppdatering, med skrivning och Åtgärdslogg i samma transaktion. Den befintliga koden ger inget mått för hela ingången med båda utfallen. [REST-ingång][spec-update] · [Transaktion][spec-mutation] | Förvaltaren och drift provar båda metoderna, långsam behörighetskontroll, oförändrade värden, upptagen kod, behörighetsavslag, bekräftad återställning, svarsfel efter genomförd skrivning och okänt resultat. Support följer upp referens och UTC-tid. |
| **Kravunderlagets lista, detalj, kravtillämpningar och samarbete** | **Inget särskilt beslut** för skapande, borttagning, byte av ansvarig, medförfattare, tillämpningar, lokala krav och uppflyttning, avtal, behovskopplingar, urvalssvar, spårbarhet och lokala statusar. Vissa operationer mäts i tjänsten för krav, bland annat rader per sida i kravunderlaget. Övriga ändringar kan ha HTTP-utfall, SQL-diagnostik och Åtgärdslogg där rutten skriver en sådan. [Kravunderlagens API][spec-api] · [Tjänsten för krav][req-service] · [Kravunderlagens prov](../manual-tests/kravunderlag.md) | Förvaltaren och support provar till exempel ett avbrutet svar efter ändrad behovskoppling, byte av ansvarig eller uppflyttning av lokalt krav. Användarna och operatörerna får då kontrollera om det sparade tillståndet räcker för att ge råd om ett nytt försök. |
| **Förvaltning av normhänvisningar, kravpaket, urvalsfrågor och informationsförfrågningar** | **Inget särskilt beslut** för arbetsytorna, katalogunderhåll, RFI-frågor och förslag eller kravunderlagens RFI-lista. Vissa tjänsteanrop loggas. Övriga har egna CRUD- eller övergångsrutter med behörighetskontroller och, för angivna åtgärder, skyddat ändringsbevis. [Arbetsytor][stewardship] · [Tjänsten för krav][req-service] · [REST-policy][rest-policy] | Förvaltaren provar en nekad och en genomförd ändring av frågor, kravpaket eller normhänvisningar och ett avbrutet svar vid låsning av RFI-lista. Kontrollera att rätt användare kan avgöra vilket tillstånd som gäller. RFI-export bedöms även som export. |
| **Avsteg, förbättringsförslag och granskning** | **Inget särskilt beslut** för sändning till granskning, beslut, genomförande, lösning och återgång till utkast. Valda tjänsteoperationer loggas och ändringar har egna behörighetskontroller och ändringsbevis där koden skapar dem. [Tjänsten för krav][req-service] · [REST-policy][rest-policy] · [Kravunderlagens prov](../manual-tests/kravunderlag.md) | Förvaltaren och support provar nekad övergång och ett förlorat svar efter ett verifierat beslut. Jämför sparat tillstånd och tillgängligt ändringsbevis innan en ny skrivning övervägs. |
| **Rapporter och exporter: CSV, JSON, PDF och andra uttag** | **Delvis täckt**. Lagringsfel och delad aktörskvot har särskilt driftbeslut. Sex operationer har egna terminalutfall: kravbibliotekets CSV, kravlistans PDF, kravunderlagets CSV, Åtgärdsloggens CSV och registerutdragets JSON respektive PDF. Andra rapporter och uttag har olika skydd och mätpunkter. OpenTelemetry-arbetet lägger till renderingsmått för kravunderlagets profil-PDF efter datahämtning, utan egen tid för filöverföringen. [JSON-logginventering][json] · [PDF-rutt i OpenTelemetry-arbetet][otel-pdf] · [Exportgränser](../operations/export-report-admission.md) | Drift provar lagringsfel, kvotavslag, avbrott och fullföljt uttag för aktuellt format. Se första lagringsfelet, meddela drift vid upprepning och kontrollera utrymme, katalogåtkomst och readiness. Kontrollera kvotsamordning separat från normala avslag. Rapportförvaltaren prövar om mottagen giltig fil behöver egen verifiering. |
| **AI-assistering, leverantör och AI-hälsa** | **Delvis täckt**. De tre särskilda AI-larmen omfattas. Generering och reparation har kapacitetshändelser. AI-körning, kö, återförsök, leverantörsförsök och hälsoprov loggas i `ai-run-observability` vid egna mätpunkter. OpenTelemetry-arbetet exporterar kapacitetsposterna. [AI-drift](../operations/ai-connections.md#monitoring-and-incident-response) · [AI-händelser][ai-log] · [JSON-logginventering][json] | Prova alla tre larmen var för sig. Autentiseringsfel går omedelbart till AI-tjänsteägaren och ägaren av autentiseringsuppgifterna, öppnad brytare till AI-tjänsteägaren och blockerad aktiv profil till produktadministratör och AI-tjänsteägare. Följ upp mottagning och separat återhämtning. |
| **AI-konfiguration, AI-säkerhet och forensisk evidens** | **Inget särskilt beslut** för övriga administrationsåtgärder och AI-säkerhetshändelser. Verifiering av anslutning och körprofil, Säkerhetsloggen och det separat skyddade AI-forensiska evidenslagret har egna kontrakt. Larm för AI-säkerhetsblockeringar och filterfel hör till AI-säkerhetsarbetet. [Admin Center](../governance/admin-center.md) · [AI-drift](../operations/ai-connections.md) · [Forensisk evidens](../operations/ai-forensic-evidence.md) | AI-tjänsteägare och säkerhetsfunktionen provar misslyckat anslutningsprov respektive en syntetisk säkerhetsblockering i sina godkända kanaler. Kontrollera att körinnehåll och evidens hålls inom avsedd åtkomst. |
| **HSA-id, personverifiering och HSA-integrationen** | **Delvis täckt**. SQL-kvotens 429-avslag och samordningsfel har separat kapacitetssignal. Verifieringsutfall finns i Säkerhetsloggen. Det externa uppslaget har eget korrelations-id och flera transport- och leverantörsfel kan nå användaren som samma otillgänglighetsbesked. [Verifieringsrutt][hsa-verify] · [HSA-klient][hsa-client] · [HSA-kontrakt](../integrations/hsa-person-lookup-integration.md) | Drift provar normalt kvotavslag och SQL-fel separat för HSA och genererade filer. Första samordningsfelet meddelas drift, som kontrollerar SQL, lås som blockerar anrop, behörigheter och för HSA även migreringsstatus. Jouren agerar vid fortsatta användarblockeringar. För leverantörsfel provar drift och HSA-integrationsägaren om ett syntetiskt fel kan knytas till rätt gräns utan personuppgifter. |
| **MCP:s verktygsarbete utöver publicering** | **Delvis täckt** genom verktygens HTTP-gräns och de gemensamma mätningarna i tjänsten för krav. Verktygen omfattar katalog, import, krav, behovs- och normhänvisningar, kravunderlagens innehåll och förbättringsförslag. Ett verktygsresultat och HTTP-transportens utfall är olika observationer. [MCP-verktyg][mcp-tools] · [Tjänsteomslag][service-log] · [MCP-guide](../integrations/mcp-server-user-guide.md) | Integrationsägaren provar ett lyckat verktygsanrop, ett valideringsavslag och en misslyckad tjänsteoperation. Matcha verktygets besked med rätt mätpunkt innan felandel eller larm bedöms. |
| **Admin Center, katalog och referensdata** | **Delvis täckt** genom gemensamma mottagare av loggposter och SQL-felstödet. Fliken Loggning är ett beslutat krav. Övrig administration omfattar kolumner, identitet, inställningar, statusar och arbetsflöden, taxonomi och skyddad visning och export av Åtgärdsloggen. Vanliga svar, SQL-diagnostik och utvalda poster i Åtgärdsloggen finns där respektive rutt använder dem. [Admin Center](../governance/admin-center.md) · [Admin-rutter][admin-api] · [Åtgärdsloggen](../security-privacy/audit-log.md) | Produktadministratör och support provar ett avslag, en lyckad konfigurationsändring och en SQL-störning. Plattformens operatör provar Loggningsflikens leveranskrav separat mot godkända mottagare. |
| **Åtkomstgranskning, dataskydd, arkivering och verksamhetsgallring** | **Inget särskilt beslut** för granskningens steg, raderingsförhandsvisning, radering eller verksamhetsgallringskörningen. Godkända roller har olika åtkomst till utfall och ändringsbevis. Registerutdrag har därutöver kapacitetssignal för filen. Arkiveringskörningen via Admin Center är en annan åtgärd än värdens jobb för rensning av transient tillstånd. [Admin Center](../governance/admin-center.md) · [Dataskyddets API][privacy-api] · [Arkiveringskörning][archiving] · [Registerutdrag](../security-privacy/privacy-data-subject-access-export.md) | Produktadministratör eller dataskyddsfunktion provar en avbruten återkoppling efter en lyckad gallringskörning eller radering i testmiljö. Avgör om resultat och skyddat ändringsbevis räcker för besked. Behandla informationsuttag separat där filens mottagning behöver styrkas. |
| **Säkerhetssignaler från webbläsare och kant** | **Delvis täckt** genom beslutet om skyddad Säkerhetslogg och dess leverans. CSP-rutten tar emot anonyma rapporter och kan skriva `security.csp.violation_reported`. En CSP-rapport beskriver en observerad överträdelse. Allmänna klientfel och upptäcktsgrad har inget specifikt beslut. [CSP-mottagare][csp] · [CSP i drift](../operations/csp-reporting.md) | Drift och säkerhetsfunktionen följer ett syntetiskt webbläsarfall till den skyddade mottagaren och provar separat kantens anropsgräns. Läsare av delad vy för drift ska sakna tillgång till säkerhetsposten. |
| **Driftens prober och tekniska ingångar** | **Täckt** för readiness. `/api/ready` visar beroendeberedskap via HTTP och skyddad varningslogg. `/api/health` ger en enkel livsignal, schemastatus har eget svar och HSA-dokumentationsadressen har en omdirigeringsrutt. De senare har inget specifikt visnings- eller larmbeslut. [Readiness-rutt][ready] · [Readiness i drift](../operations/readiness-probe-boundary.md) · [HSA-dokumentationens kant](../operations/api-docs-edge-verification.md) | Driftsättningsoperatören provar 200, fel i beroendekontroll, kantens `503` med `Retry-After: 1` och uteblivna observationer. Jämför per instans. Håll ny instans utanför trafiken tills 200 och prova jourvägen när för få friska instanser återstår. |
| **Schemalagd rensning av transient tillstånd** | **Täckt**. Värdens timer och tjänstens start, status vid avslut och skyddade journal ger körningsunderlag. Städmålen finns i ett gemensamt register. En slutposts frånvaro kräver värdens underlag för att skilja sen eller utebliven start från fel eller utebliven rapportering. [Städjobb och mål][cleanup] · [Städning i drift](../operations/transient-state-cleanup.md#verification-and-monitoring) | Drift provar lyckad körning med poster kvar i kön, utebliven start och fel utan slutpost. Följ äldsta utgångna post och totalt antal kvarvarande över flera körningar. Drift meddelas vid fel eller utebliven körning, jour vid upprepade fel eller när den äldsta postens ålder överskrider miljöns gräns. |
| **Bakgrundsarbete i applikation och leveransmiljö** | **Delvis täckt**. AI-koordinatorns automatiska återhämtningsprov har AI-händelser, och vissa jobb för att ta fram filer körs i en arbetare under den begäran som startar dem. SQL-migrering, kontroll av databasens driftidentitet, releasejobb och utvecklingsmiljöns HSA-certifikatförnyelse har egna tekniska utfall och lokala loggvägar. Beslutet för det schemalagda städjobbet gäller det jobbet. [AI-koordinator][ai-coordinator] · [PDF-arbetare][pdf-worker] · [SQL-kontroll][runtime-sql] · [JSON-logginventering][json] | AI-tjänsteägaren skiljer automatisk prov av AI-hälsa från användarkörning och drift skiljer en arbetarkrasch från ett nekat export. Driftsättningsoperatören följer leveransjobbens status vid avslut och egna bevis vid releaseövergång. |
| **Extern loggleverans och driftöverlämning** | **Täckt** av besluten om kontinuitet, routning, åtkomst, retention och syntetiska leveransprov. OpenTelemetry-arbetet ger kapacitetsexport och en vy för utvecklingsmiljön. Fliken Loggning, komplett skyddad vy och hela förloppet för överlämningsprov, bortfall och återhämtning är krav på fortsatt implementation. [Admin-flikar][admin-tabs] · [OpenTelemetry-start][otel-start] · [Loggströmmarnas ansvar][log-adr] | Plattformens operatör äger godkännandet. Dokumentera källa, tillåtna fält, mottagare, roller med läsbehörighet, retention och policyägare. Följ testreferenser hela vägen till respektive mål och kontrollera jourleveransen separat. |

<!-- markdownlint-enable MD013 -->

### När ett befintligt besked behöver prövas

- **Ändringar av flera krav i samma kravunderlag.** Ett klick kan börja flera
  avstegsanrop, medan behovskopplingarna har atomära serveroperationer och
  kräver aktuellt underlag. Tjänsten kan ge ett kapacitetsutfall per
  operation. Klienten skiljer konflikter, osäkra kvittenser och fel vid
  omladdning efter en genomförd ändring. Förvaltaren och support provar
  delvis framgång och förlorat svar och bedömer om sparat tillstånd och
  befintliga kvittenser räcker för att råda om vilka delar som kan göras om.
  [Klientens ändringsflöde][bulk-ui] · [Tjänstens mätpunkt][bulk-service]
- **RFI-låsning och avtal.** RFI-låsning kan hinna sparas innan återläsning
  och Åtgärdslogg. Förvaltaren provar ett fel vid återläsning och jämför
  klientens besked, låsets sparade revisionsnummer och skyddad logg. Avtalets
  planerade aktivering kan verkställas först när kravunderlaget används. Förvaltaren
  provar ett förfallet aktiveringsdatum och första berörda läsning om
  support behöver förklara skillnaden mellan planerad och verkställd
  aktivering. [Låsningen][rfi-lock] ·
  [Revisionsnummer för lås och återläsning][rfi-dal]
  · [Avtalets aktivering][agreement-activation]
- **Gallring och dataskydd.** För verksamhetsgallring finns anvisning till
  support att stoppa efter förlorat svar och kontrollera sparad körning och
  Åtgärdsloggen. För radering finns egna besked om en inaktuell
  förhandsvisning och konkurrerande registerutdrag. Produktadministratören
  eller dataskyddsfunktionen provar befintlig väg innan en ny signal
  bedöms. [Admin Center](../governance/admin-center.md)
  · [Gallringskörning][archiving] · [Raderingsrutt][privacy-erase]
- **Personuppslag vid leverantörsfel.** HSA-klienten har ett separat
  korrelations-id. Drift och ägaren till HSA-integrationen jämför
  syntetiskt lyckat uppslag, utebliven träff, transportfel och tidsgräns i
  målmiljön. Underlaget ska räcka för att överlämna ärendet vid rätt
  gräns utan identifierande sökuppgifter. [Verifieringsrutt][hsa-verify]
  · [HSA-klient][hsa-client]

## Använd rätt källa vid en incident

- **Skyddad driftlogg.** Börja med den referens och UTC-tid användaren
  lämnar. En träff på `sql.operation.failed` anger SQL-fel. Bekräfta
  skrivutfallet i sparat tillstånd och Åtgärdsloggen när den är tillämplig.
  Behörig driftpersonal söker i den skyddade källan. Avsaknad av träff i
  Grafana ger inget skrivbesked.
  [SQL-felreferenser](../operations/sql-error-references.md)
- **Säkerhetsloggen.** Plattformen leder `security-audit` till ett
  godkänt SIEM eller en skyddad Säkerhetslogg. Behörig operatör och utsedd
  säkerhetsfunktion får godkända identitets- och anropsfält där. Vid
  utebliven eller röjd säkerhetshändelse följer operatören organisationens
  incidentrutin. [Säkerhetsloggen och Åtgärdsloggen][log-adr]
- **Åtgärdsloggen och AI-forensiskt evidenslager.** Åtgärdsloggen ligger i
  SQL och har egen läsning och export i Admin Center. AI-forensisk evidens
  kräver eget godkännande, egen begränsad insamlingsperiod och separat
  åtkomst. Behåll respektive bevis vid källan.
  [Åtgärdsloggen](../security-privacy/audit-log.md) ·
  [AI-forensisk evidens](../operations/ai-forensic-evidence.md)
- **Godkänd driftövervakning.** Kapacitets- och AI-körningsposter får
  lämna godkända operations-, utfalls-, tids- och larmfält.
  Städjournalens godkända sammanställningar kan visas där. Okänd kanal,
  okänt format och ursprungliga skyddade rader bevaras med källans
  åtkomst. Vidarebefordran kräver godkänd regel för källa, posttyp,
  fält och mottagare. Tider och antal för drift beskriver
  tjänsteoperationer. Verksamhetsstatistik följer sina egna
  statistikkontrakt. [JSON-logginventering][json] ·
  [Verksamhetsstatistik][stats]

## Leveransbevis och nästa prov

Huvudgrenen skriver kapacitetshändelser som JSON. OpenTelemetry-arbetet
tillför valbar OTLP-export av kapacitetsloggar, spår och mått samt en
vy för kapacitet i utvecklingsmiljön. Exporten begränsar attribut och
ersätter vissa anrops-id:n med en hash. JSON är på som standard och kan
stängas av med `CAPACITY_JSON_LOGS_ENABLED` på den granskade OpenTelemetry-revisionen.
Det avviker från kravet på fortsatt ordinarie JSON. Startfel vid
registrering kan loggas utan att stoppa applikationen. Den koden visar
ingen komplett verifiering med startprov, periodiska varningar och
återhämtningspost enligt leveransbeslutet.
[Kapacitetsskrivare i OpenTelemetry-arbetet][otel-cap]
· [Exportfält][otel-signals] · [Registrering vid start][otel-start] ·
[Vy för utvecklingsmiljön][otel-ui]

Det dokumenterade isolerade utvecklingsprovet gäller två anrop för
upphandlings-PDF, med kapacitets-JSON på respektive av. Tempo bevarar
spår-id, Loki visar postens koppling till spåret och Prometheus får
renderingens tidsmått. Provet gäller en tidigare uppställning än den
granskade konfigurationen med fem tjänster. Det ger underlag för just den
mätpunkten och den testade mottagningen. Grafana i en målmiljö,
Säkerhetslogg eller SIEM och jourkanaler behöver egna leveransbevis.
[Redovisat utvecklingsprov][otel-pr] ·
[Fem tjänster i utvecklingsmiljön][otel-stack]
· [Acceptansprov för rapportspår][otel-test]

Inför driftgodkännande skickar operatören syntetiska säkerhets- och
kapacitetshändelser, städsummering och poster med okänd kanal, saknad kanal
och saknad händelsetid. Kontrollera tid, källa, kanal, fält och åtkomst i
mottagaren och i den skyddade tidsordnade vyn. Använd ofarliga markörer
för hemligheter eller känslig fritext och verifiera att markörerna saknas
i mottagna poster och delade vyer. Prova mottagaravbrott både vid start
och under drift. Kontrollera fortsatt JSON, oförändrad readiness,
påminnelser och återhämtning samt vilka testreferenser som når respektive
mottagare. Dokumentera miljö, mottagare, roller med läsbehörighet,
lagringstider, testreferenser, utfall och granskare utan att kopiera
skyddat innehåll.
[Plattformens ansvar][log-adr] ·
[Kapacitetshantering](../operations/capacity-management.md)

Vid återkommande problem i ett område utan eget beslut används
arbetsflödets prov ovan först. Förvaltaren avgör tillsammans med support
och drift vilket av två konkreta besked som saknas. Exempel är **kan
support råda till ett nytt försök efter ett förlorat svar?** och
**ska drift eller ägaren till HSA-integrationen utreda ett otillgängligt
personuppslag?** Om befintlig källa ger beskedet räcker det att göra den
möjlig att använda med rätt åtkomst. Om källåterkopplingen brister väljer
ägaren den minsta mätpunkt och fältmängd som kan skilja fallen åt. Tröskel,
urval och djup i tekniska spår prövas först mot det beslutet.
[SQL-felreferenser](../operations/sql-error-references.md) ·
[HSA-klient][hsa-client] · [JSON-logginventering][json]

## Inventerade ingångar

Underlaget omfattar 40 `page.tsx` och 165 `route.ts` i `app/` på
huvudgrenen. Av rutterna ligger 156 under `app/api/`. Det är antal
filer för rutter. En rutt kan ha flera metoder. [Applikationsträdet][app]
· [REST-policyregistret][rest-policy]

- **Sidor.** Start, autentiseringsfel, språk, normhänvisningar,
  kravområden, kravpaket och övriga vyer för kataloger och referensdata.
  Kravbibliotekets lista, detalj, version, ny och redigera samt
  förvaltningens fyra arbetsytor för informationsförfrågningar,
  normhänvisningar, kravpaket och urvalsfrågor. Kravunderlagens lista,
  detalj och tre konfigurationskataloger. Vyn för dataskydd, Admin Center
  med nio arbetsytor, separat adress till Åtgärdsloggen samt sidor för felprov och
  vyer som visas vid fel.
  [Sidor och layout][locale] · [Admin Center](../governance/admin-center.md)
- **Rutter utanför `/api`.** Sex lokaliserade PDF-rutter för kravlista,
  historik, granskningsrapport, kombinerad granskning, avsteg och
  förbättringsförslag. Två för kravunderlagets rapportprofiler och
  spårbarhet. En Swagger-omdirigering för HSA vid
  `/api-docs/hsa-person-lookup`. Kontrollgränser i `proxy.ts`, omskrivningar
  till arbetsytor och ramverkets `robots.ts` och `sitemap.ts` ingår som
  separata ingångar. [Applikationsträdet][app] · [Proxy][proxy]
  · [Omskrivningar][rewrites]
- **Identitet, säkerhet, drift och integration under `/api/`.**
  `auth`, `security`, `health`, `ready`, `database-schema-status`, `mcp`,
  `ai`, `hsa-id-prefixes`, `hsa-person-lookup-capability`,
  `requirement-responsibility-people`, `admin` och `privacy`. Admin
  omfattar även datasäkerhet och AI, åtkomstgranskning, arkivering,
  inställningar, Åtgärdsloggen, HSA-prefix och kolumner. [API-trädet][api]
- **Kravbibliotek, katalog och förvaltning under `/api/`.**
  `requirements`, `requirement-transitions`, `requirement-suggestions`,
  `improvement-suggestions`, `norm-references`, `norm-reference-actions`,
  `requirement-area-stewardship`, `requirement-areas`,
  `requirement-categories`, `requirement-packages`,
  `requirement-selection-questions`, `requirement-statuses`,
  `requirement-types`, `priority-levels`, `quality-characteristics`,
  `rfi-questions` och `rfi-question-suggestions`. [API-trädet][api]
- **Kravunderlag under `/api/`.** `requirements-specifications`, `catalog`,
  `deviations`, `specification-governance-object-types`,
  `specification-implementation-types`, `specification-item-deviations`,
  `specification-item-resolutions`, `specification-lifecycle-statuses`,
  `specification-local-deviations` och `specification-local-requirements`.
  [API-trädet][api]
- **MCP och bakgrundsarbete.** 17 registrerade MCP-verktyg, den
  schemalagda städtjänsten, AI-koordinatorns återhämtningsarbete, PDF-arbetare
  och kvoternas livscykel samt operatörens separata kontroll- och
  leveransjobb. [MCP-verktyg][mcp-tools] · [AI-koordinator][ai-coordinator]
  · [Städtjänst][cleanup] · [JSON-logginventering][json]

[main]: https://github.com/viscalyx/Kravhantering/tree/f69d407db9d0091e1f7fc41625d75e6ffa882360
[otel]: https://github.com/viscalyx/Kravhantering/tree/5a022be9f5d180286d17db7685edab63021b5a27
[json]: https://github.com/viscalyx/Kravhantering/blob/7cd43800b148d01dc0f50e96d62f539540287e6a/docs/reference/json-logginventering.md
[app]: ../../app
[api]: ../../app/api
[locale]: ../../app/%5Blocale%5D
[stats]: ../../domain-language-glossary/statistics.md
[proxy]: ../../proxy.ts
[rewrites]: ../../next.config.ts
[rest-policy]: ../../lib/http/route-security-policy.ts
[cap]: ../../lib/observability/capacity.ts
[log-adr]: ../adr/0013-separation-mellan-atgardslogg-och-plattformens-sakerhetslogg.md
[transition]: ../../lib/requirements/service-requirements.ts#L1288-L1402
[transition-route]: ../../app/api/requirement-transitions/%5Bid%5D/route.ts
[spec-update]: ../../app/api/requirements-specifications/%5Bid%5D/route.ts
[spec-mutation]: ../../lib/requirements/specification-mutations.ts
[safe-sql]: ../../lib/http/safe-errors.ts#L189-L239
[response]: ../../lib/http/response-message.ts
[auth-routes]: ../../app/api/auth
[mcp-route]: ../../app/api/mcp/route.ts
[mcp-tools]: ../../lib/mcp/server.ts#L1901-L2939
[recovery]: ../../components/ErrorRecoveryPanel.tsx
[library-page]: ../../app/%5Blocale%5D/requirements/page.tsx
[library]: ../../lib/requirements/list-query.ts
[requirement-form]: ../../components/RequirementForm.tsx#L391-L411
[import]: ../../lib/requirements/import-service.ts
[import-capacity]: ../../lib/requirements/import-capacity.ts
[local-import]: ../../app/api/specification-local-requirements/import
[spec-api]: ../../app/api/requirements-specifications
[req-service]: ../../lib/requirements/service.ts
[stewardship]: ../../app/%5Blocale%5D/requirements/stewardship/workspaces
[otel-pdf]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/app/%5Blocale%5D/specifications/%5BspecificationId%5D/reports/pdf/%5Bprofile%5D/route.ts
[ai-log]: ../../lib/observability/ai-runs.ts
[hsa-verify]: ../../app/api/requirement-responsibility-people/verify/route.ts
[hsa-client]: ../../lib/hsa/strict-person-lookup.ts#L410-L515
[service-log]: ../../lib/requirements/service-shared.ts#L215-L299
[admin-api]: ../../app/api/admin
[privacy-api]: ../../app/api/privacy
[archiving]: ../../app/api/admin/archiving/runs/route.ts
[csp]: ../../lib/security/csp-reports.ts
[ready]: ../../app/api/ready/route.ts
[cleanup]: ../../lib/transient-cleanup
[ai-coordinator]: ../../lib/ai/run-coordinator.ts
[pdf-worker]: ../../lib/pdf/report-worker.ts
[runtime-sql]: ../../lib/typeorm/runtime-verification.ts
[admin-tabs]: ../../app/%5Blocale%5D/admin/admin-tabs.tsx
[otel-start]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/instrumentation.ts
[otel-cap]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/lib/observability/capacity.ts
[otel-signals]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/lib/observability/capacity-signals.ts
[otel-ui]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/dev/grafana/provisioning/dashboards/kravhantering-capacity-observability.json
[otel-pr]: https://github.com/viscalyx/Kravhantering/pull/215
[otel-stack]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/docker-compose.otel.yml
[otel-test]: https://github.com/viscalyx/Kravhantering/blob/5a022be9f5d180286d17db7685edab63021b5a27/docs/manual-tests/robusthet.md#obs-01-följ-en-kravunderlagsrapport-i-grafana
[bulk-ui]: ../../app/%5Blocale%5D/specifications/%5BspecificationId%5D/specification-editor-workflow.ts
[bulk-service]: ../../lib/requirements/requirement-application-mutations.ts#L215-L230
[rfi-lock]: ../../app/api/requirements-specifications/%5Bid%5D/rfi-list/lock/route.ts#L35-L46
[rfi-dal]: ../../lib/dal/rfi-questions.ts#L1113-L1240
[agreement-activation]: ../../lib/specifications/agreement-activation.ts#L32-L94
[privacy-erase]: ../../app/api/privacy/erasure-requests/route.ts#L83-L122

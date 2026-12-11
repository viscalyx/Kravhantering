<!-- cSpell:words dataskyddsstyrning förvaltningsunderlag källevidens -->
<!-- cSpell:words vidarebehandlas kravversioner kravarkivering -->
<!-- cSpell:words kravunderlagsberoende kravunderlagsexport -->
<!-- cSpell:words kravunderlagshistorik kravunderlagskopplade -->
<!-- cSpell:words kravunderlagssvar -->
<!-- cSpell:words kravunderlagskoppling kravunderlagskopplingar -->
<!-- cSpell:words kravversionens lokalkravkopplingar -->
<!-- cSpell:words appnära kravlivscykel kravbeslut aktörsmetadata appstyrda -->
<!-- cSpell:words retentionregler authhändelser auditdetaljer auditmottagare -->
<!-- cSpell:words kravförfattare kravfunktioner routning -->
<!-- cSpell:words tokenmetadata -->
<!-- cSpell:words användningsmetadata begärandeloggning trafikmetadata -->
<!-- cSpell:words leveranskedjeansvar -->
<!-- cSpell:words fältvis pseudonymisering -->

# Informationsmängder i Kravhantering

Detta dokument är ett förvaltningsunderlag för Kravhantering. Det beskriver
applikationens egna informationsmängder, systemkomponenter och integrationer
på den nivå som behövs för inventering, revision och överlämning till
förvaltningen.

Dokumentet är inte den juridiskt beslutade registerförteckningen, inte en
komplett tillgångsförteckning och inte ett GRC-stöd. Förvaltningen ansvarar
för att föra in uppgifterna i organisationens ordinarie it-stöd för
tillgångsförteckning, registerförteckning och dataskyddsstyrning.

Slutlig rättslig grund, informationsklassning, retention, gallring och
formellt ägarskap fastställs av förvaltningen.

## Källkrav

Underlaget stödjer arbetet med följande krav:

- **Inventering av information och andra relaterade tillgångar**:
  dokumenterad förteckning över informationstillgångar med tilldelat ägarskap.
- **Integritet och skydd av personuppgifter**: regler för skydd av
  personuppgifter, inklusive inbyggt dataskydd och dataskydd som standard.
- **Dataskyddskrav**: fastställande av laglig grund, ändamål,
  uppgiftstyper, registrerade, mottagare, ändamålsbegränsningar och
  lagringstid i registerförteckning.

## Informationsmängder

<!-- markdownlint-disable MD013 -->
| Informationsmängd | Ändamål i Kravhantering | Exempel på uppgifter | Personuppgifter | Preliminära mottagare eller integrationer | Retention och gallring | Ansvar eller ägare | Källevidens |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tillfälliga inloggningsobservationer | Samordna mätningen av interaktiv inloggning mellan appens instanser och räkna varje avslutat försök en gång. | Slumpmässig nyckel, status, tidsstämplar, intervall och MFA-täckning i SQL Server. | Tabellen saknar identiteter, sessionsidentifierare och autentiseringsuppgifter. | Applikationen och behörig SQL-drift. Godkända driftmottagare får endast avgränsade utfall och mätvärden utan nyckeln. | Separat teknisk livscykel utanför Admin Arkivering. Efter fem minuters giltighet och 20 sekunders väntetid fångar appens rensning oavslutade försök. Utfall och tider rensas efter slutposten. Nyckeln raderas efter tio minuter från postens tidsgräns, så länge rensningen fungerar. | Applikationsförvaltningen äger mätningen. Driftorganisationen ansvarar för SQL, rensning och lagring hos godkända mottagare. | [datamodell](../reference/database-schema.md#interactive_login_observations), [inloggningsmätning](../operations/interactive-login-observability.md) |
| Kravbibliotek och kravversioner | Förvalta gemensamma krav, status, historik och spårbarhet över tid. | Kravtext, acceptanskriterier, status, risknivå, verifieringsmetod, normreferenser, versionshistorik. | Ja, när aktörs- eller ansvarsfält kopplas till versionshistorik. Kravtext kan också innehålla personuppgifter om användare matar in sådana uppgifter. | Webb-UI, REST API, MCP, CSV/PDF-export och SQL Server. | Fastställs av förvaltningen. Applikationens arkivering är funktionell kravarkivering och ersätter inte dataskyddsgallring. | Fastställs av förvaltningen. Kravområden har kravområdesansvariga, men formellt informationsägarskap beslutas utanför repo:t. | [datamodell](../reference/database-schema.md), [kravlivscykel](../governance/lifecycle-workflow.md), [MCP](../integrations/mcp-server-contributor-guide.md), [rapporter](../reference/reports.md) |
| Kravurvalsfrågor och kravurvalssvar | Förvalta frivilliga urvalsfrågor som hjälper användare att välja relevanta bibliotekskrav i kravunderlag. | Kod för fråga, frågetext, svarstext, hjälptext, status, arkiveringsdatum samt länkar till kravpaket eller publicerade krav. | Nej, utöver eventuell personinformation som användare själva skriver in i fritext. | Webb-UI, REST API, rapporter/export och SQL Server. | Arkiverade frågor och svar kan gallras efter 365 dagar när inga sparade kravunderlagssvar fortfarande refererar dem. | Förvaltning och dataskyddshandläggare. | [datamodell](../reference/database-schema.md), [Admin Center](../governance/admin-center.md) |
| RFI-frågor och RFI-frågelistor | Förvalta generiska RFI-frågor per kravområde och stödja skriftlig dialog inför kravurval utan att lagra leverantörssvar. | RFI-frågekod, frågeversion, frågetext, syftestext, önskat svarsformat, rådgivande länkar, kravunderlagets scope, låsning och relevansbedömning. | Ja, aktörsmetadata för skapare/låsning/ändring och eventuell personinformation om användare skriver det i fritext. | Webb-UI, REST API, CSV/PDF-export och SQL Server. | Arkiverade RFI-frågor och historiska RFI-frågeversioner kan gallras efter 730 dagar när inga RFI-listor, bedömningshistorik eller RFI-frågeförslag refererar dem. Applikationen lagrar inte leverantörssvar, sekretessprövning eller leverantörsportaldata. | Kravområdesförvaltning för frågebanken; kravunderlagsansvariga och medförfattare för kravunderlagets RFI-lista. | [datamodell](../reference/database-schema.md), [UI](../governance/requirements-ui-behaviour.md), [Admin Center](../governance/admin-center.md) |
| RFI-relevansmotivering och bedömningshistorik | Bevara beslutsskäl och dokumentstöd för fortsatt kravurval. | Utfall, frivillig motivering, dokumenthänvisning, webblänk, bedömd frågeversion, aktör och tid. | Ja, aktörens HSA-id och namn samt eventuell personinformation i fritext. | Kravunderlagets RFI-lista, intern CSV/PDF, arkiv-JSON och Dataskydd. | Bevaras medan kravunderlaget finns. Ingår med anonymiserad aktör i obligatorisk arkiv-JSON före policybaserad gallring och raderas med kravunderlaget. Refererade frågeversioner och arkiverade frågor skyddas mot gallring. | Kravunderlagsansvarig och behöriga medförfattare; dataskyddshandläggare för personuppgiftshantering. | [datamodell](../reference/database-schema.md), [Admin Center](../governance/admin-center.md) |
| Kravunderlag och lokala krav | Sätta samman kravurval för upphandling, leverans eller förvaltning och följa lokala kravbeslut. | Kravurval, behovsreferenser, anteckningar, lokala kravtexter, användningsstatus och kopplingar till kravversioner. | Ja, om anteckningar eller lokala krav innehåller personuppgifter eller aktörsmetadata. | Webb-UI, REST API, rapporter/export och SQL Server. | Fastställs av förvaltningen. | Fastställs av förvaltningen. Kravunderlagsansvariga och kravunderlagsmedförfattare är appnära uppdrag, inte slutligt informationsägarskap. | [datamodell](../reference/database-schema.md), [UI](../governance/requirements-ui-behaviour.md), [rapporter](../reference/reports.md), [uppdragsbaserad RBAC](../adr/0012-uppdragsbaserad-rbac.md) |
| Avvikelser och förbättringsförslag | Dokumentera avsteg, beslut, förbättringsförslag och uppföljning kopplad till krav. | Motivering, beslutsunderlag, status, skapare, beslutsfattare, lösning och kommentarer. | Ja. Aktörsfält, namn, HSA-id och fritext kan innehålla personuppgifter. | Webb-UI, REST API, rapporter/export, säkerhetslogg vid riskmutationer och SQL Server. | Fastställs av förvaltningen. | Fastställs av förvaltningen. Appen kan visa besluts- och skaparspår, men ägarskap för informationen beslutas i förvaltningen. | [datamodell](../reference/database-schema.md), [riskanalys](./riskanalys.txt), [Admin Center](../governance/admin-center.md) |
| Kravansvarspersoner, uppdrag och behörighetsöversyn | Stödja ansvar i kravområden, kravunderlag och återkommande granskning av appstyrda uppdrag. | Namn på ansvariga, e-post, HSA-id, kravområde, kravunderlag, medförfattare, behörighetsöversynsbeslut och exportreferenser. | Ja. Uppgifterna identifierar levande personer och används för spårbarhet och ansvar. | Webb-UI, Admin Center, REST API, behörighetsöversynsexport och SQL Server. | Fastställs av förvaltningen. Radering av personuppgifter och personuppgiftsutdrag finns som separat Admin Center-stöd, men ersätter inte beslutade retentionregler. | Fastställs av förvaltningen. Appstyrda uppdrag har tekniska ansvarsrader, medan formella roll- och informationsägare fastställs i organisationen. | [Admin Center](../governance/admin-center.md), [rollista](./rollista-rbac-auth.txt), [personuppgiftsutdrag](./privacy-data-subject-access-export.md) |
| Åtgärdslogg | Bevara spår av appens ändringar och nekade behörighetsförsök även när verksamhetsobjekt raderas. | Aktörens HSA-id och namn, åtgärd, mål, tidpunkt, beslut, request-id, klient-IP och begränsade händelsedetaljer. | Ja. Aktörsuppgifter och klient-IP kan identifiera personer. | Admin Center, administratörens CSV-export, personuppgiftsutdrag och SQL Server. | Ingen tidsstyrd gallring eller Admin Arkivering-policy finns. Dataskydd kan anonymisera eller byta aktörens HSA-id och namn, men bevarar loggraden och klient-IP. | Godkänt beslut om formell informationsägare, lagringstid eller undantag saknas. Förvaltningen behöver fatta beslutet. Plattformens beslut för Säkerhetslogg gäller inte automatiskt denna SQL-lagring. | [åtgärdslogg](./audit-log.md), [ADR 0018](../adr/0018-atgardsloggens-bevis-overlever-andringar-i-domandata.md), [personuppgiftsutdrag](./privacy-data-subject-access-export.md) |
| Identitet, session och säkerhetslogg | Säkerställa inloggning, behörighet, spårbarhet och säkerhetsuppföljning. | OIDC-claims, sessionstillstånd, roller, HSA-id, request-id, klient-IP, authhändelser, MCP-aktör och auditdetaljer. | Ja. Session och audit kan innehålla HSA-id, namn, roller, IP-adress och händelsedata. | OIDC-/IdP-tjänst, webb-UI, MCP-tokenvalidering, plattformsloggning, SIEM eller annan auditmottagare. | Fastställs av förvaltningen och driftplattformen. Applikationen skriver säkerhetslogg till loggström men äger inte loggplattformens retention. | Fastställs av förvaltningen och driftorganisationen. | [auth-beskrivning](./auth-how-it-works.md), [Admin Center](../governance/admin-center.md), [riskanalys](./riskanalys.txt) |
| Syntetiska leveransprov (`delivery-probes.json`) | Följa vilka syntetiska prov som har hittats hos mottagaren i den provade miljön. | Testreferens, miljö, tjänst, provtyp, sändningstid och mottagningskvitton. För OTLP kan instans-id, spår-id, syntetiskt mätvärde och HMAC-fingeravtryck för mottagarens läskonfiguration ingå. | Nej. Endast teknisk metadata om syntetiska prov. | Plattformens loggtjänst. Administratörer ser testreferenser och mottagningsstatus under Loggning → Test. | 24 timmar från sändningstiden och högst 600 prov i filen. | Driftorganisationen som plattformsägare. | [Verifiera leverans](../operations/platform-logging.md#verify-delivery) |
| Avbrott vid läsning från telemetrimottagare (`delivery-receiver-outages.json`) | Kräva ett färskt prov för att bekräfta aktuell mottagning efter en misslyckad läsning. | Senaste tidpunkt för misslyckad läsning per tjänst, gemensam eller skyddad leveransväg, HMAC-fingeravtryck för läskonfiguration och OTLP-signal. | Nej. Endast teknisk metadata om läsåtkomst. | Plattformens loggtjänst. Loggning → Test använder tiderna för att bedöma aktuell mottagning. | Tre minuter från senaste misslyckade läsning per kombination av tjänst, leveransväg, läskonfiguration och signal. | Driftorganisationen som plattformsägare. | [Verifiera leverans](../operations/platform-logging.md#verify-delivery) |
| Tillfälliga MCP-importvalideringar | Möjliggöra granskning och atomär körning av en validerad Kravimportfil samt begränsa resursförbrukning. | Inskickad import, valideringsresultat, körningskvitto, destinationssnapshot, TTL, reserverade byte och nycklad HMAC-fingerprint för skapande principal; separat aggregerat antal lyckade skapanden per 10-minutersfönster. | Ja, pseudonymiserad principalfingerprint och eventuella personuppgifter som användaren själv har skrivit i importinnehållet. Rått HSA-id lagras inte i sessionen eller anropsgränsposten. | MCP, app-runtime, Admin Center Privacy, personuppgiftsutdrag och SQL Server. | Kortlivad teknisk undantagslagring till TTL. Utgångna sessioner och anropsgränsposter gallras i begränsade batcher. Dataskyddsradering kan ta bort exakta fingerprintträffar och ogiltigförklarar då token. | Applikationsförvaltning, driftorganisation och dataskyddshandläggare. | [datamodell](../reference/database-schema.md), [MCP](../integrations/mcp-server-user-guide.md), [gallring](../operations/transient-state-cleanup.md) |
| Tillfälliga HSA-verifieringskvoter | Upprätthålla en gemensam säkerhetsgräns för HSA-personverifiering över alla appnoder. | Kvottyp, antal, minutjusterat 60-sekundersfönster och HMAC-baserade fingeravtryck för aktör, mål och aktörens HSA-id när det finns. | Ja, pseudonymiserade fingeravtryck. Rått HSA-id, namn, syfte, scope, verifieringsläge och utfall lagras inte. | App-runtime, Admin Center Dataskydd, personuppgiftsutdrag, schemalagd transient cleanup och SQL Server. | Raden upphör vid fönsterslut och gallras i begränsade, överlappningssäkra batcher. Dataskyddsradering får ta bort en exakt aktörs- eller målträff och nollställer då den kortlivade kvoten. Ingen arkivering eller legal hold i appen. | Säkerhetsförvaltning för kvotpolicyn, driftorganisationen för SQL-/cleanup-drift och dataskyddshandläggaren för personrättigheter. | [ADR 0057](../adr/0057-sql-server-samordnad-hsa-verifieringskvot.md), [datamodell](../reference/database-schema.md), [gallring](../operations/transient-state-cleanup.md) |
| AI-assisterat författande | Stödja kravförfattare med förslag baserade på ämne, instruktioner, bilder och taxonomi. | AI-anropets ämne, bildinnehåll, taxonomival, AI-svar och användningsmetadata. | Ja, om användaren matar in personuppgifter eller sekretessbelagt material i text eller bild. | Webb-UI och den AI-leverantör eller agentmiljö som nås genom den administratörsgodkända AI-anslutningen, samt SQL Server om AI-svar sparas som kravinformation. | Integritetsminimumet förbjuder att leverantören använder anropsdata för träning och kräver nollagring för varje serverägt AI-anrop. AI-assisterat författande är ett stödflöde, inte ett fristående långtidsarkiv. | Fastställs av förvaltningen. Aktuell bevisning för den exakta leverantörs- och modellvägen måste visa att integritetsminimumet kan uppfyllas före aktivering. | [AI-dokumentation](../governance/reference-data-and-ai.md), [ADR 0051](../adr/0051-ai-integrationslager-med-korprofiler-och-adaptrar.md), [ADR 0052](../adr/0052-tillitsgrans-och-krypterade-ai-leverantorshemligheter.md), [ADR 0053](../adr/0053-integritetsminimum-for-ai-anrop.md) |
| AI-anslutningskonfiguration och leverantörshemligheter | Styra godkända AI-anslutningar, verifierade anslutningsmodellrevisioner och stabila körprofiler. | Anslutningsadress, attest, datapolicy, verifieringsbevis, förmågor, profilkonfigurationsversion, krypterad leverantörshemlighet och root-key-version. | Nej i avsedd strukturerad konfiguration. Attestfält får endast använda opaka organisationsreferenser och får aldrig innehålla namn, e-postadresser, HSA-id eller andra identifierare för levande personer. | Admin Center, app-runtime och SQL Server; extern root-keyring distribueras separat till appnoderna. | En oanvänd modellrevision kan avslutas och raderas permanent; tillhörande bevis och en tom modellbehållare raderas samtidigt. Gammal chiffertext raderas efter verifierad rotation och återkallad leverantörshemlighet. Anslutningar, attester och kvarvarande styrmetadata har ingen Admin Arkivering-policy, utan bevaras som operativ styrkonfiguration tills produktförvaltningen beslutar annat. Root-key-versioner bevaras så länge databasrader eller återställningsbara backuper behöver dem. | Produktadministratören och produktförvaltningen äger livscykeln och besluten om bevarande och gallring för styrkonfigurationen. Driften äger root-keyring, distribution, backup och återställning. | [ADR 0052](../adr/0052-tillitsgrans-och-krypterade-ai-leverantorshemligheter.md), [ADR 0056](../adr/0056-sammanhallen-modellverifiering-och-stabila-korprofiler.md), [driftrutin](../operations/ai-connections.md) |
| Tillfällig AI-körkoordinering | Samordna FIFO-kö, samtidighet, retry och leases mellan appnoder. | Slumpmässiga kör- och konfigurations-ID:n, köordning, tillstånd, räknare och tidsgränser. Inga instruktioner, bilder, modellsvar, endpoints, hemligheter eller feltexter. | Nej. Identifierarna är opaka tekniska ID:n och får inte härledas från användar- eller innehållsdata. | App-runtime, SQL Server och schemalagd transient cleanup. | Raden raderas vid terminalutfall och annars efter ursprunglig total tidsgräns eller utgången körlease. Schemalagd cleanup tar bort kvarlämnade rader; ingen apparkivering eller legal hold. | Applikationsförvaltning för koordinationskontraktet och driftorganisationen för SQL-/cleanup-drift. | [datamodell](../reference/database-schema.md), [AI-driftrutin](../operations/ai-connections.md), [cleanup](../operations/transient-state-cleanup.md) |
| Delade modellverifieringsförsök | Låta en behörig administratör granska och spara en färdig verifiering från en annan instans eller administratör. | Begränsad ögonblicksbild av administrativa modellfält, tekniskt konfigurationsfingeravtryck, strukturerade verifieringsutfall och SQL-tidsgräns. Inga promptar, bilder, endpoints, hemligheter eller råa svar. | Ingen skapare eller annan personidentitet lagras. Modellnamn och beskrivning ska endast beskriva modellen; fritext kan ändå innehålla personuppgifter. | SQL Server och aktuell Admin-behörighet inom anslutningen. Namn och beskrivning får inte kopieras till drifttelemetri. | 15 minuters giltighet; omedelbar radering vid lyckat sparande eller uttrycklig kassering, annars gemensam begränsad transient cleanup. En pågående spartransaktion skyddas tills SQL avgjort utfallet. Ingen arkiveringspolicy, legal hold eller export före radering. | Applikationsförvaltning äger ändamål och innehållsgräns; driftorganisationen äger SQL, backup och cleanup. | [ADR 0060](../adr/0060-delade-modellverifieringsforsok.md), [datamodell](../reference/database-schema.md), [cleanup](../operations/transient-state-cleanup.md) |
| Tidsbegränsad AI-forensisk evidensinsamling | Utreda ett avgränsat AI-säkerhetsproblem efter uttrycklig begäran och oberoende godkännande. | Maskerade och storleksbegränsade utdrag från blockerad AI-indata eller AI-utdata, regel-id, tidsstämplar, insamlingsmetadata och insamlingsspecifikt aktörsfingeravtryck. | Ja. Utdrag kan fortfarande innehålla personuppgifter trots maskering; HSA-id-snapshots finns i styrposten och aktören i evidensraden är pseudonymiserad. | Endast SQL Server, Admin/Privacy Officer som är ursprunglig begärande eller godkännande part, Admin Center Dataskydd och personuppgiftsutdrag. Ingen stdout-, logg- eller SIEM-kopia skapas av evidenskanalen. | Insamling 5–60 minuter. Evidens gallras automatiskt 72 timmar efter stopp eller utgång; manuell Privacy Officer-gallring och dataskyddsradering kan ske tidigare. | Säkerhetsförvaltning för incidentändamålet, Privacy Officer för godkännande/gallring och driftorganisationen för SQL-/backupskydd. | [ADR 0050](../adr/0050-tidsbegransat-sql-lager-for-ai-forensisk-evidens.md), [datamodell](../reference/database-schema.md), [cleanup](../operations/transient-state-cleanup.md) |
| Rapporter och exporter | Dela kravbibliotek, kravdetaljer, historik, behörighetsöversynsevidens och personuppgiftsutdrag i läsbart format. | CSV, PDF, rapporthuvuden, kravdetaljer, historik, behörighetsöversynsunderlag och personuppgiftsutdrag. | Ja, om källdata innehåller aktörer, ansvariga, HSA-id, kommentarer eller annan personinformation. | Slutanvändare, Admin Center, webbläsare, rapportmottagare och eventuell vidarebehandling utanför applikationen. | Fastställs av förvaltningen. Exporterade filer hamnar utanför applikationens tekniska kontroll. | Fastställs av förvaltningen. Mottagare ansvarar för hantering efter export enligt organisationens regler. | [rapporter](../reference/reports.md), [Admin Center](../governance/admin-center.md), [personuppgiftsutdrag](./privacy-data-subject-access-export.md) |
| Operativa applikationsinställningar | Styra gemensamma resursgränser för CSV-exporter och stora PDF-rapporter. | Heltalsgränser för antal krav, filstorlek, samtidighet, timeout och PDF-worker-minne samt tekniska tidsstämplar. | Nej. Tabellen innehåller inte aktör, fritext eller verksamhetsinnehåll. | Admin Center, app-runtime och SQL Server. | Singleton-raden behålls som aktiv driftkonfiguration och omfattas inte av verksamhetsinformationens gallringsflöden. Ändringar spåras separat i säkerhetslogg. | Applikationsförvaltning och driftorganisation. | [datamodell](../reference/database-schema.md), [Admin Center](../governance/admin-center.md), [kapacitet](../operations/capacity-management.md) |
<!-- markdownlint-enable MD013 -->

## Artikel 32-bedömning av personuppgiftsskydd

Den här bedömningen avser appens avsiktliga identitets- och kontaktfält:
namn, e-post, HSA-id, aktörsfält, ägar- och uppdragsfält samt
säkerhetsloggens metadata. Personuppgifterna avser anställda eller
medarbetare och behöver kunna ses av andra behöriga anställda för ansvar,
spårbarhet, handläggning, behörighetsöversyn och historik.

För nuvarande användningsfall bedöms fältvis applikationskryptering och
pseudonymisering därför inte vara nödvändigt eller relevant. Sådana skydd
skulle försämra de verksamhetsfunktioner som uppgifterna finns för att stödja,
utan att ge proportionerlig riskreduktion när åtkomsten redan ska styras av
autentisering, rollstyrning, behörighetsöversyn och behörighetskontroller.

Befintliga appnära skydd är:

- federerad autentisering och validerad HSA-identitet
- rollstyrda admin- och dataskyddsflöden
- behörighetsöversyn för appstyrda uppdrag
- krypterad och signerad sessionscookie samt krypterad SQL-transport
- redigerad säkerhetslogg som inte ska bära hemligheter eller råa
  mål-HSA-id i händelsedetaljer
- Radering av personuppgifter och personuppgiftsutdrag för HSA-id-baserade
  identitetsfält
- policy och hjälptexter som säger att fritextfält inte ska innehålla namn
  eller andra uppgifter som identifierar levande personer

Beslutet ska omprövas om Kravhantering börjar behandla externa personer,
känsligare personuppgifter, särskilt skyddsvärda personuppgifter eller
avsiktliga personuppgifter i fritext. Förvaltningen och driftorganisationen
behöver fortsatt verifiera skydd för vilande databaslagring, backup,
nyckelhantering, loggplattform och behörighet till driftloggar.

Kravansvarsperson kan också bära flaggan `hasProtectedPersonalData`, mappad
från HSA `hsaProtectedPerson`, för att visa att HSA-personposten har skyddade
personuppgifter. I ett behörigt och ändamålsbundet tilldelningsflöde visas den
verifierade identiteten utan generell maskering. Gränssnittet visar samtidigt
en skyddsvägledning som begränsar användningen till uppdraget, uppmanar till
minskad spridning och hänvisar till regionens dataskydds-, säkerhets- eller
HR-funktion. Flaggan ger ingen separat gallringsregel.

### Särskilt skydd för AI-forensiskt evidenslager

Det AI-forensiska evidenslagret ligger i separata SQL-tabeller och omfattas av den
versionsbundna runtime-rollen: appen får skapa/läsa/radera evidens men
inte uppdatera innehållet. SQL-transport är krypterad. Kryptering av SQL-data
i vila, backupkryptering och nyckelrotation är ett uttryckligt driftkrav och
måste verifieras i den lokala driftmiljön; applikationen inför inte en egen
fältkrypteringsnyckel.

En Admin kan endast begära ett tidsfönster. En annan person med rollen
Privacy Officer måste godkänna, och SQL Server-tid stoppar insamlingen senast
vid angiven utgång. Läsning tillåts först efter stopp eller utgång och endast
för den verifierade HSA-identitet som begärde eller godkände fönstret.
Svar är känsliga och `no-store`. Aktivering, stopp, utgång, läsning och
gallring ger endast metadata i säkerhetslogg. Evidensdata, hemligheter och
direkta identiteter får aldrig skrivas till vanlig logg eller stdout.

## Gallrings- och arkiveringsmatris

Kravhanterings funktionella kravarkivering är inte samma sak som
dataskyddsgallring. Ett krav kan vara arkiverat i livscykeln och fortfarande
behöva finnas kvar som verksamhetshistorik. Arkivexport betyder här att
verksamhetsspåret bevaras utanför applikationens aktiva databas och att
personidentifierande aktörsuppgifter avidentifieras i exporten när de inte
längre behöver vara läsbara i applikationen.

Tiderna 365 och 730 dagar nedan är applikationens förvalda policyvärden.
Kontrollera den aktuella policyn och förvaltningens beslut före körning.
Verksamhetsbehov, revision och legal hold måste registreras som undantag
när de inte redan skyddas av applikationens urvalsvillkor. Raderna för
avvikelser, förbättringsförslag och behörighetsöversyner beskriver behov av
bevarande; de har inga egna körbara policyer i Admin Arkivering.

<!-- markdownlint-disable MD013 -->
| Informationsmängd | När aktiv läsbar information inte längre behövs | Gallringsåtgärd | Arkivering och avidentifiering | Undantag | Ansvar |
| --- | --- | --- | --- | --- | --- |
| Beslutade avvikelser och lokala avvikelser | När beslutet är fattat och beslutad lagringstid efter beslut/uppdatering har passerat. | Gallra inte beslutsraden automatiskt om beslutet behövs som historik. | Exportera avvikelse och beslut med avidentifierade aktörsfält innan eventuell borttagning. | Pågående granskning, öppet ärende, revision eller legal hold. | Förvaltning och dataskyddshandläggare. |
| Åtgärdade förbättringsförslag | När förslaget är löst/avfärdat och beslutad lagringstid har passerat. | Gallra eller arkivera enligt policy. | Exportera förslagets verksamhetsinnehåll med avidentifierad skapare och lösningsaktör när historik behövs. | Förslag som fortfarande är öppna, granskas eller behövs för release-/revisionsspår. | Förvaltning och dataskyddshandläggare. |
| Kravansvarsperson utan kravansvarstilldelning | När kravansvarspersonen inte längre pekas ut av kravområden, kravunderlag eller kravpaket och beslutad lagringstid har passerat. | Radera kravansvarspersonens lokala personrad. | Ingen separat arkivpost i applikationen. | Kravansvarsperson som fortfarande pekas ut av aktuell eller påbörjad kravansvarstilldelning, aktivt arbete, dokumenterat verksamhetsbehov eller legal hold. | Dataskyddshandläggare. |
| Oanvänd taxonomi | När kravområde saknar aktuella kravkopplingar, kravpaket saknar aktuella kravkopplingar, eller normreferens saknar aktuella krav-/lokalkravkopplingar, och inte har uppdaterats på minst 730 dagar. | Radera taxonomiraden direkt efter förhandsgranskning och bekräftelse. | Ingen separat arkivexport; raden saknar beslutad versionshistorik i den aktiva databasen. | Rad som fortfarande refereras av krav, kravversioner, lokala krav genom normreferens eller dokumenterat verksamhetsbehov/legal hold. | Förvaltning och dataskyddshandläggare. |
| Arkiverade kravurvalsfrågor och kravurvalssvar | När frågan eller svaret har varit arkiverat i minst 365 dagar. | Radera frågan eller svaret och dess länkar till kravpaket eller krav. | Ingen separat arkivexport krävs eftersom sparad kravunderlagshistorik blockerar gallringskandidaten. | Frågor eller svar som fortfarande refereras av sparade kravunderlagssvar, färsk arkivering, aktivt arbete eller legal hold. | Förvaltning och dataskyddshandläggare. |
| Arkiverade RFI-frågor och historiska RFI-frågeversioner | När frågan eller frågeversionen har varit utan aktuell användning i minst 730 dagar. | Radera historiska RFI-frågeversioner och arkiverade RFI-frågor som saknar RFI-listreferenser och bedömningshistorik. Rådgivande länkar från RFI-frågeversionen raderas före frågeversionen. | Ingen separat arkivexport krävs eftersom RFI-listreferenser och bedömningshistorik blockerar gallringskandidaten. Kravunderlagets RFI-lista och bedömningshistorik ingår i obligatorisk arkiv-JSON före kravunderlagets policybaserade gallring. | RFI-frågeversioner och RFI-frågor som refereras av kravunderlagets RFI-lista eller bedömningshistorik, arkiverade RFI-frågor som refereras av RFI-frågeförslag, färsk arkivering, revision eller legal hold. | Förvaltning och dataskyddshandläggare. |
| Gamla kravversioner utan kravunderlagsberoende | När versionen är Arkiverad i minst 365 dagar, har varit i vanlig Granskning i minst 365 dagar eller har varit Utkast utan redigering i minst 365 dagar, och aldrig har kopplats till kravunderlag. | Radera versionen och dess kopplingar; radera kravet om inga versioner återstår. | Ingen kravunderlagsexport krävs eftersom versionen aldrig har kopplats till kravunderlag; kravtext som kan behöva historik ska inte matcha policyn. | Aktuell kravunderlagskoppling, tidigare kravunderlagshistorik, arkiveringsgranskning, aktivt arbete eller legal hold. | Förvaltning och dataskyddshandläggare. |
| Kravunderlag utanför förvaltning | När kravunderlaget inte har status `Förvaltning`, inte har uppdaterats på minst 730 dagar och saknar aktuella eller väntande avtal. | Radera kravunderlaget och dess lokala krav, behovsreferenser och kravunderlagskopplingar först efter exportbekräftelse. | Exportera anonymiserad JSON med metadata, behovsreferenser, lokala krav, kopplade bibliotekskrav, den kravunderlagskopplade kravversionens egenskaper, taxonomietiketter, paket, normreferenser och avvikelser. Bibliotekskrav raderas inte av denna policy. | Kravunderlag i `Förvaltning`, aktuella eller väntande avtal, pågående granskning/upphandling, aktivt uppdrag, dokumenterat verksamhetsbehov eller legal hold. | Förvaltning och dataskyddshandläggare. |
| Behörighetsöversyner | När översynen är slutförd/avbruten och beslutad lagringstid har passerat. | Ingen separat gallringspolicy finns i Admin Arkivering. | Exportera översynsbeviset med avidentifierade aktörsfält när personidentifiering inte längre behövs. | Årlig revision, pågående åtgärd, externa revisionskrav eller legal hold. | Förvaltning, säkerhetsfunktion och dataskyddshandläggare. |
| Åtgärdslogg | Ingen godkänd lagringstid är fastställd. | Ingen tidsstyrd gallring finns; radering av målobjekt raderar inte loggen. | Dataskydd ändrar endast aktörens HSA-id och namn. Klient-IP ingår inte i personuppgiftsutdrag eller dataskyddsradering. CSV-export är ingen gallringsbekräftelse. | Inget godkänt undantag från appstyrd gallring finns. | Förvaltningen behöver utse informationsägare och besluta om bevarande, gallring och eventuell export. |
| Säkerhetslogg och driftloggar | Fastställs av drift- och säkerhetsförvaltning utifrån spårbarhetskrav. | Hanteras i plattformsloggning/SIEM, inte av appens SQL-retention. | Appen ska inte skriva råa mål-HSA-id:n i loggar för gallring. | Incident, incidentutredning, revisionskrav och andra krav på loggbevarande. | Drift- och säkerhetsförvaltning. |
| Syntetiska leveransprov | När mer än 24 timmar har gått sedan sändningstiden eller posten faller utanför de 600 senast registrerade proven. | Plattformens loggtjänst filtrerar äldre prov vid läsning och tar bort dem vid skrivning eller schemalagd rensning. | Ingen arkivexport eller avidentifiering. | Uttryckligt undantag från appstyrd gallring och Admin Arkivering. | Driftorganisationen. |
| Avbrott vid läsning från telemetrimottagare | När mer än tre minuter har gått sedan senaste misslyckade läsningen. | Plattformens loggtjänst filtrerar utgångna tider vid mottagarkontroll och tar bort dem när en misslyckad läsning registreras eller vid schemalagd rensning. | Ingen arkivexport eller avidentifiering. | Uttryckligt undantag från appstyrd gallring och Admin Arkivering. | Driftorganisationen. |
| Tillfälliga MCP-importvalideringar och anropsgränsposter | När `expires_at <= SYSUTCDATETIME()`. | Radera i begränsade, överlappningssäkra batcher via den schemalagda cleanup-tjänsten. Dataskyddsradering får radera en exakt principalfingerprint före TTL och ogiltigförklarar då berörda token. | Ingen arkivering; lagringen är ett uttryckligt kortlivat tekniskt undantag. Personuppgiftsutdrag visar endast säker metadata, aldrig token, importnyttolast, valideringsresultat eller destinationsnamn. | Pågående ej utgången session; incidenthantering i externa loggsystem påverkar inte SQL-radens TTL. | Driftorganisation och dataskyddshandläggare. |
| Tillfälliga HSA-verifieringskvoter | När det fasta 60-sekundersfönstret upphör enligt SQL Server UTC. | Radera i begränsade, överlappningssäkra batcher via den schemalagda cleanup-tjänsten. Dataskyddsradering får radera exakta aktörs- och målträffar före TTL. | Ingen arkivering; lagringen är ett uttryckligt kortlivat tekniskt undantag. Personuppgiftsutdrag visar endast kvottyp, antal och tidsstämplar och lämnar aldrig ut den andra partens fingeravtryck. | Ingen legal hold i appen. Säkerhetshändelser och kapacitetsmätningar har separat plattformsretention och innehåller inte rått mål-HSA-id. | Säkerhetsförvaltning, driftorganisation och dataskyddshandläggare. |
| Tidsbegränsad AI-forensisk evidensinsamling | 72 timmar efter manuellt stopp eller SQL-tidsstyrd utgång. | Schemalagd cleanup raderar evidens i begränsade batcher och markerar styrposten som gallrad. Privacy Officer kan gallra omedelbart; dataskyddsradering stoppar och gallrar matchande fönster samt exakta aktörsfingeravtryck. | Ingen Admin Arkivering-policy och ingen arkivexport. Detta är ett uttryckligt appnära gallringsundantag: den fasta säkerhetsgränsen får inte förlängas med legal hold i appen. Metadata-only säkerhetslogg kan finnas kvar enligt loggplattformens separata beslut. | Återläsning från backup får inte göra utgången evidens operativt åtkomlig; driftorganisationen måste återköra cleanup efter restore och låta backupkopior löpa ut enligt beslutad backupretention. | Säkerhetsförvaltning, Privacy Officer och driftorganisation. |
| Tillfällig AI-körkoordinering | Omedelbart vid terminalutfall; annars när total tidsgräns eller körlease har gått ut enligt SQL Server-tid. | Körvägen raderar raden transaktionellt. Schemalagd cleanup gallrar kvarlämnade rader i begränsade, överlappningssäkra batcher. | Ingen arkivering, export eller legal hold; tabellen är ett innehållsfritt tekniskt undantag. | Efter databasåterställning ska cleanup köras innan AI-trafik släpps så att utgångna kö- och leaserader inte återaktiveras. | Applikationsförvaltning och driftorganisation. |
| Exporterade filer och backup | När informationen lämnar applikationen eller ingår i backupkedjan. | Hanteras i mottagande lagringsyta eller backup-/restore-rutin. | Applikationens retention ändrar inte redan exporterade filer eller backupkopior. | Avtalade backup-, revisions- och återläsningskrav. | Driftorganisation och mottagare av export. |
<!-- markdownlint-enable MD013 -->

Admin Center har en separat flik för Arkivering med retention-preview, export
och körning via `/api/admin/archiving/*`. Flödet använder policyer för att
hitta kandidater, visar vilka rader som kräver arkivexport eller kan raderas
direkt, stödjer undantag/legal hold och loggar körningen utan råa mål-HSA-id:n
eller fritextvärden. Avidentifiering ska ske i arkivexporten, inte genom att
blanda ihop radering av personuppgifter och arkivering i samma vy. Faktiska
lagringstider och beslutsreferenser ska fastställas av förvaltningen innan
produktionskörning.

Plattformens loggtjänst sparar leveransprov och tider för misslyckad läsning
i sin privata tillståndskatalog. Uppgifterna finns kvar över omstart.
Åtkomst via tjänstens interna API kräver `PLATFORM_LOG_OPERATOR_TOKEN`.
Loggtjänsten rensar utgångna poster vid start och därefter varje minut
medan tjänsten körs. De fasta gränserna för filerna är oberoende av reglerna
för loggströmmar i **Loggning → Inställningar**. Journalposter, kopior hos
slutmottagare och driftens säkerhetskopior följer sina egna lagringsregler.

## Systemkomponenter

<!-- markdownlint-disable MD013 -->
| Systemkomponent | Roll i lösningen | Berörd information | Förvaltningsnotering |
| --- | --- | --- | --- |
| Next.js webbapp och REST API | Primärt användargränssnitt och HTTP-API för krav, kravunderlag, Admin Center, rapporter och dataskyddsflöden. | Alla appnära informationsmängder som användaren har behörighet till. | Driftmodell, åtkomst, informationsklassning och formellt systemägarskap fastställs av förvaltningen. |
| Microsoft SQL Server via TypeORM | Persistens för kravinformation, historik, taxonomi, kravansvarspersoner, uppdrag, avvikelser, förbättringsförslag och Admin Center-data. | Strukturerad verksamhetsinformation och personuppgifter i databastabeller. | Backup, återläsning, databasretention, kryptering och driftansvar fastställs av förvaltningen och driftorganisationen. |
| Auth och session | OIDC-inloggning, sessionshantering, rolltolkning, HSA-id-validering och CSRF-skydd. | Identitetsuppgifter, roller, sessionstillstånd och request-kontext. | IdP-kontrakt, MFA-krav, sessionstid och identitetslivscykel fastställs av förvaltningen tillsammans med IdP-ägare. |
| MCP-gränssnitt | Externt tekniskt gränssnitt för godkända AI-agenter och klienter till kravfunktioner. | Kravinformation, historik, statusövergångar och verifierad MCP-aktör. | Godkända klienter, klientägare, behörighetsomfång och eventuell vidarebehandling fastställs i förvaltningens integrationsstyrning. |
| AI-integrationslager | Väljer administratörsstyrd körprofil, tillämpar integritetsminimumet och utför avgränsade AI-anrop genom en adapter. | AI-anropets text och bilder, fullständigt AI-svar, användningsmetadata och opaka spårnings-ID:n. | AI-anslutningar, anslutningsmodeller, förmågepolicy, säkerhetsgrindar och drifttelemetri styrs enligt ADR 0051 och ADR 0052. ADR 0053 kräver att varje serverägt anrop förbjuder träning och använder nollagring; saknad eller otillräcklig bevisning stoppar anropet före egress. |
| Rapport- och exportfunktioner | Skapar CSV, PDF och maskinläsbara exportunderlag för verksamhets- och dataskyddsbehov. | Den information som ingår i användarens valda rapport eller export. | Exportmottagare, klassningsmärkning, lagring och gallring efter nedladdning fastställs av förvaltningen. |
| Säkerhetslogg | Skriver strukturerade säkerhetshändelser till plattformsloggning. | Aktör, händelsetyp, request-id, klient-IP, beslut och redigerade detaljer. | Loggskydd, SIEM-routning, retention och behörighet till loggverktyg fastställs av drift- och säkerhetsförvaltning. |
<!-- markdownlint-enable MD013 -->

## Integrationer och externa beroenden

<!-- markdownlint-disable MD013 -->
| Integration eller beroende | Användning | Information som kan beröras | Vad förvaltningen behöver föra vidare |
| --- | --- | --- | --- |
| OIDC-/IdP-tjänst | Inloggning, tokenutbyte, JWKS-hämtning, utloggning och MCP-tokenvalidering. | Identitetsattribut, roller, HSA-id, tokenmetadata och sessionsrelaterade uppgifter. | IdP-ägare, dataskyddsroll, geografisk behandling, MFA-krav, incidentkontakt och ansvar för identitetslivscykel. |
| MCP-klienter och AI-agenter | Godkända tekniska klienter som anropar `/api/mcp`. | Kravinformation, historik, mutationer, statusövergångar och klientens aktörsidentitet. | Klientägare, `client_id`, behörighetsomfång, loggkrav, notifieringsansvar och om klienten är intern integration eller extern part. |
| AI-leverantörer och agentmiljöer | AI-assisterat författande genom en administratörsgodkänd AI-anslutning. | AI-anropets text, bilder och användningsmetadata samt AI-svar. | Leverantörsbedömning, dataskyddsroll, datapolicy, retention, egress, informationsklass, attest och anslutningsmodellrevision. |
| Driftplattform, reverse proxy, loggning och SIEM | Runtime, TLS-terminering, hemlighetshantering, begärandeloggning och säkerhetslogg. | Trafikmetadata, driftloggar, säkerhetsloggar, sessionscookies i transit och miljöparametrar. | Plattformsägare, geografisk driftplats, loggretention, åtkomst till loggar/hemligheter, incidentväg och tekniska säkerhetskrav. |
| CI/CD-, paket- och containerkedja | Bygg, test, beroendehämtning, containerbas och säkerhetskontroller. | Källkod, byggloggar, dependency metadata och syntetisk testdata. | Leveranskedjeansvar, godkända källor, åtkomst till byggloggar, secrets policy och beslut om produktionsdata inte får behandlas där utan särskilt godkännande. |
<!-- markdownlint-enable MD013 -->

### Underleverantörer vid egen lokal drift

Vid en installation i kundens egen lokala driftmiljö ska
förvaltningen först skilja på interna driftfunktioner och externa
parter. Om kunden själv driver applikationsvärd, SQL Server,
Keycloak eller annan IdP, reverse proxy, loggning, SIEM och backup
inom den egna organisationen finns normalt inga externa
underleverantörer som behandlar systemets informationsmängder
enbart genom installationen.

Följande ska dokumenteras som underleverantör eller
personuppgiftsbiträde när funktionen utförs av extern part eller
extern tjänst: drift- eller plattformspartner, databasdrift,
extern DBA, IdP, loggning, SIEM, övervakning, backup,
arkivlagring, support med åtkomst till loggar, databasutdrag eller
export, externa MCP-klienter eller AI-agenter samt AI-leverantörer och
agentmiljöer bakom aktiva AI-anslutningar när AI-assisterat författande är
aktiverat. AI-anslutningen ska inte räknas som en extern part i sig; den
identifierar den godkända kopplingen till behandlingsparten.

Programvaruleverantörer, paketkällor, containerregister och
publika containerkällor räknas i normalfallet som
beroenden i leveranskedjan, inte underleverantörer. De ska bara
föras in som underleverantörer om de får produktionsdata, loggar,
telemetri, supportpaket, fjärråtkomst eller annan faktisk åtkomst
till informationsmängderna.

## Överlämning till förvaltningen

Förvaltningen bör använda detta dokument som indata till organisationens
ordinarie register och styrning. Minsta överlämning är:

1. Skapa eller uppdatera poster för informationsmängderna i
   tillgångsförteckningen.
2. Koppla informationsmängderna till rätt systemkomponenter och integrationer.
3. Fastställ rättslig grund, ändamål, registrerade, mottagare,
   informationsklassning, retention, gallring och ägarskap.
4. Dokumentera vilka externa parter som är tekniska integrationer,
   underleverantörer, personuppgiftsbiträden eller interna stödtjänster.
5. Hantera Åtgärdsloggens ägarskap och retention som ett öppet
   förvaltningsbeslut: godkänd informationsägare och regel saknas. Besluta
   om lagringstid, gallring och eventuellt exportkrav eller dokumenterat
   undantag. Att implementationen bevarar loggraden är inte ett fastställt
   bevarandebeslut.
6. Granska underlaget vid större ändringar i Kravhantering och minst enligt
   organisationens ordinarie granskningscykel.

### Dataskydd för delade modellverifieringsförsök

Försöken är kortlivad administrativ arbetsmetadata utan ägaridentitet eller
HSA-id som matchningsnyckel. De ingår därför inte i personanknutet JSON-utdrag
eller HSA-id-baserad radering. Textinnehåll används inte för att härleda en
personkoppling. Om personuppgifter ändå skrivs i modellmetadata kan en Admin
kassera försöket för alla administratörer; annars gäller den korta SQL-tidsgränsen
och schemalagd rensning. Ingen export krävs före radering. Detta är ett
uttryckligt undantag från apparkivering för transient tillstånd. Backupretention
och återställning ägs av driftorganisationen; ett återställt försök måste
fortfarande uppfylla sin ursprungliga tidsgräns.

## Aktörskvot för exporter och rapporter

`export_actor_quota_entries` är kortlivade pseudonymiserade driftuppgifter.
Informationsmängden innehåller ett slumpmässigt operations-ID, personens
HSA-fingeravtryck samt tid för start, avslut och återhämtning. Rått HSA-id,
exportmål, dokumentinnehåll och klientadress lagras inte. Driftansvarig äger
schemalagd rensning och övervakning av kvotens tillgänglighet.

Undantag från Arkivering: ingen arkivexport krävs före rensning eftersom
uppgifterna enbart samordnar kortlivad teknisk kapacitet. Schemalagd
transient rensning tar bort rader efter 15 minuter. Dataskydd exporterar
tidsuppgifter för exakt HSA-id och kan radera matchande kvotdata när
personens pågående arbeten har avslutats. Privilegierad radering återställer
återstående startkvot.

Se [driftkontraktet](../operations/export-report-admission.md) för
fingeravtrycksnyckel, rensningskompatibilitet och samordnad driftsättning.

## CSP-diagnostik i Säkerhetslogg

CSP-rapporter är obetrodd webbläsartelemetri. Endast fasta kategorier för
CSP-direktiv, blockerad resurs och sidyta samt serverns mottagningstid och
versions-/miljömetadata når plattformens Säkerhetslogg. Råa URL:er, sökvägar,
frågeparametrar, policytext, kodexempel, identiteter och begärans personmetadata
avlägsnas före loggning. Rapportinnehåll sparas varken i SQL eller Åtgärdslogg.

När plattformens loggtjänst samlar in appens journal sparar den en kopia av
CSP-händelserna i **Skyddad plattformsjournal**. Lagringstiden är 30 dagar som
standard och kan ändras per källa och ström i **Loggning → Inställningar**.
En förkortning kräver att den nya UTC-gränsen bekräftas. Poster äldre än
gränsen blir otillgängliga och tas bort vid plattformens rensning.
Drift- och säkerhetsförvaltningen ansvarar för insamling,
loggläsarbehörigheter och beslut om lagringstid. Värdens journal och
eventuella kopior hos SIEM eller andra mottagare följer sina egna
lagringsregler.
Se [driftinstruktionen för plattformsloggning](../operations/platform-logging.md#change-retention-and-read-a-record).

CSP-händelserna omfattas av ett undantag från appstyrd SQL-gallring och Admin
Arkivering eftersom lagringen sker på driftplattformen. Transient käll-IP
används endast för resursbegränsning och rensas inom ett 60-sekundersfönster.
Se [operatörskontraktet för CSP-rapportering](../operations/csp-reporting.md).

## Genomförande för förbättringsförslag

Kopplingen till genomförande kravversion och registreringstid tillhör förslagets
beslutshistorik. Förvaltningen äger bevarandebeslutet. Kopplingen har ingen
fristående tidsstyrd gallring: den följer förslaget och raderas med kravet.
Detta är ett uttryckligt undantag för beslutshistorik som kan behövas för
revision. Driftorganisationen ansvarar för exporterade kopior och backup.

Admin Arkivering och utkastborttagning nollställer versionskopplingen i samma
transaktion som versionen raderas. Registreringstiden behålls så att historiken
visar otillgängligt genomförande. Ett återanvänt versionsnummer skapar aldrig
en ny koppling. Förhandsgranskningens versionskandidater och undantag gäller
även länkade versioner; genomförandelänken blockerar inte beslutad gallring.
Ingen separat export krävs av dessa två fält. Aktören registreras i den
befintliga åtgärdsloggen och omfattas av dess dataskyddsflöde. Loggens
lagringstid och formella ägare behöver beslutas separat enligt matrisen ovan.

## Personuppgifter i RFI-bedömningar

Dataskydd hanterar bedömningsförfattarens HSA-id och namnsnapshot genom exakt
HSA-id-matchning. Anonymisering ändrar endast aktörsfälten; utfall, motivering,
dokumentstöd, tid och versionskoppling bevaras. Samma namn med annat HSA-id
påverkas inte. Registerutdraget omfattar författarens egna bedömningsuppgifter
med hänvisning till kravunderlag och frågeversion.

Fritext och dokumentreferenser genomsöks inte automatiskt efter andra personers
uppgifter. Kravunderlagsansvarig ansvarar för innehållet och eventuell separat
manuell bedömning. Dataskyddsanonymisering är skild från arkivering och gallring;
arkivexport anonymiserar aktörsfält i exporten utan att ändra databasen.

## Avtal och kravhistorik

Avtalens fullständiga kravuppsättningar, uppföljning, tidigare biblioteksversioner,
lokala kravversioner och avsteg tillhör kravunderlagets befintliga informationsmängd
och gallringsregel. Aktuella och väntande avtal skyddar mot gallring oavsett
inaktivitet. Registrerat avtalsavslut bevarar innehåll och övriga undantag.

Obligatorisk arkivexport innehåller avtalen, rättelsehistoriken, deras krav och
historiska uppföljning,
samt avstegsbeslut och separata planerade, avbrutna och genomförda avslut.
Borttagna utkast har endast kvar sin åtgärdslogg och eventuella avbrutna planer
som hör till bevarade aktuella avsteg. Avbrutna bekräftade kommande avtal behåller
sitt innehåll och sina egna ärenden.

HSA-id för registrering, bekräftelse, rättelser, avbrott, avtalsavslut,
kravversioners skapande och avstegsavslut hanteras med exakt identitetsmatchning.
Avtalens och rättelsernas sparade aktörsnamn anonymiseras tillsammans med HSA-id.
Arkivexport anonymiserar aktörsfälten. Dataskyddsanonymisering ändrar identitet,
inte beslut, datum eller verksamhetshistorik. Rättelsernas aktörer har en egen
källa för registerutdrag och anonymisering, separat från åtgärdsloggen.
Rättelsehistoriken bevaras även när aktörsnamn och HSA-id anonymiseras.

## Villkor och giltighet för avsteg

Avstegsgodkännandets villkor, slutdatum, förnyelselänk och separata avslut
tillhör kravunderlagets bevarade avstegshistorik. Samma gallringspolicy och
bevarandeskydd gäller som för övrig avtalshistorik. Utgång eller manuellt
avslut startar ingen gallring. Obligatorisk arkiv-JSON bevarar villkor, datum,
länkar, motivering och tidpunkter med anonymiserade aktörsnamn. Fritext kan
innehålla personuppgifter och omfattas av samma manuella granskning som
befintliga motiveringar; ingen automatisk personidentifiering införs.

Avslutets aktör hanteras i Dataskydd med exakt HSA-id. Namn och HSA-id
anonymiseras tillsammans utan att avslutets anledning eller tidpunkt ändras.
Registerutdrag använder samma aktörspolicy. Ingen ny bevarandetid införs.

## Initieringsstatus för startkataloger

`optional_catalog_initializations` är teknisk driftsmetadata utan personuppgifter.
Driftansvarig bevarar posten under installationens livstid samt i säkerhetskopior.
Den omfattas inte av applikationens gallring eller JSON-export. Posten behövs för
att bevara avsiktliga borttagningar vid uppgraderingar och får inte återställas
för att fylla på kataloger. Återställning följer driftens verifierade rutin.

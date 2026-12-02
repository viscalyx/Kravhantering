# Kravhantering

Detta sammanhang beskriver verksamhetsspråket för kravhantering:
hur krav formuleras, granskas, publiceras, används och följs upp.

## Språk

Primärt ordlistespråk: `sv`

### Krav och kravbibliotek

**Krav**:
En styrande utsaga om något som ska vara uppfyllt. Ett krav har en
egen identitet, klassificering, livscykel, versioner och spårbarhet.

- `en`: Requirement

_Avoid_: Kravtext när hela kravet avses.

**Kravtext**:
Den lydelse som anger vad som ska vara uppfyllt enligt en viss **kravversion**.

- `en`: Requirement text

_Avoid_: Krav när bara lydelsen avses.

**Kravintention**:
**Kravets** grundläggande avsikt och inriktning. Samma kravintention kan
uttryckas med olika lydelser av **kravtexten**.

- `en`: Requirement intent

**Kravversion**:
Ett **kravs** lydelse och verksamhetsmetadata vid en viss tidpunkt. Ett krav
kan ha flera kravversioner, och varje kravversion hör till exakt ett krav.

- `en`: Requirement version

_Avoid_: Historikpost, kopia.

**Krav-ID**:
Den stabila identifieraren för ett **krav** över dess **kravversioner**, unik i
**kravbiblioteket** respektive inom det **kravunderlag** som ett lokalt krav
tillhör. Identifieraren återanvänds inte för ett annat krav i samma sammanhang;
ett lokalt krav identifieras utanför underlaget tillsammans med
**kravunderlagskoden**.

- `en`: Requirement ID

_Avoid_: Versions-ID, radnummer.

**Version**:
Ett löpnummer inom ett **krav** som identifierar en **kravversion** tillsammans
med kravets **krav-ID**. Ett versionsnummer kan återanvändas om ett senaste
utkast raderas innan en ny kravversion skapas.

- `en`: Version

_Avoid_: Krav-ID, globalt versionsnummer.

**Publicerad kravversion**:
Den **kravversion** som har godkänts och gjorts tillgänglig för användning. Om
ett **krav** har ett nyare **utkast** eller en version i **granskning** är den
publicerade kravversionen fortfarande den version som används tills en ny
version publiceras.

- `en`: Published requirement version

_Avoid_: Gällande kravversion, aktiv version.

**Publicering**:
Beslutet att godkänna en granskad **kravversion** och göra den till den
**publicerade kravversion** som får användas i **kravunderlag**.

- `en`: Publication

_Avoid_: Spara, granska.

**Kravversionsstatus**:
Status som beskriver var en **kravversion** befinner sig i **kravbibliotekets**
livscykel, till exempel **Utkast**, **Granskning**, **Publicerad** eller
**Arkiverad**.

- `en`: Requirement version status

_Avoid_: Kravstatus, status för kravunderlag, användningsstatus.

**Beräknad kravstatus**:
Status som beskriver hur ett **krav** som helhet behandlas i filtrering och
översikter när flera **kravversioner** kan finnas.

- `en`: Effective requirement status

_Avoid_: Kravversionsstatus när en enskild kravversion avses, effektiv status
utan kravsammanhang, beräknad kravversionsstatus.

**Kravbibliotek**:
Den gemensamma samlingen av **krav** som förvaltas, versioneras, granskas och
återanvänds över tid.

- `en`: Requirements Library

_Avoid_: Kravkatalog och Requirements Catalog som primära benämningar.

**Kravbiblioteksförvaltning**:
Processen och ansvaret för att hålla **kravbiblioteket** korrekt, aktuellt,
granskat, publicerat, versionerat, arkiverat och förbättrat över tid.

- `en`: Requirements Library stewardship

_Avoid_: Kravbibliotek när processen avses, administration,
förvaltning utan tydligt kravbibliotekssammanhang.

**Kravbiblioteksfilter**:
Ett filter som begränsar vilka **krav** som visas i **kravbiblioteket** utifrån
en bestämd egenskap.

- `en`: Requirements library filter

_Avoid_: Kravurvalsfilter, kravfilter.

**Tillämpningsstyrning**:
Arbetet med att använda **kravbiblioteket** i ett konkret
tillämpningssammanhang, till exempel genom behov, urval, **kravunderlagslokala
krav**, prioritering, **kravtillämpningar**, **avsteg** och uppföljning.

- `en`: Requirement application governance

<!-- cSpell:disable-next-line -->
_Avoid_: Kravstyrning som huvudterm.

**Tillämpningsstyrning för kravarbete**:
Preciserad form av **tillämpningsstyrning** när sammanhanget inte redan tydligt
är kravhantering.

- `en`: Requirements work application governance

<!-- cSpell:disable-next-line -->
_Avoid_: Kravstyrning och kravmodellering för tillämpning som vardaglig term.

**Tillämpningsspårbarhet**:
Möjligheten att följa hur och varför ett enskilt **krav** används i ett
**kravunderlag**, från **behovsreferens** och **kravtillämpning** till
**användningsstatus**, **avsteg** och uppföljning.

- `en`: Requirement application traceability

_Avoid_: Kravhistorik, teknisk audit.

**Terminologi**:
De verksamhetsbegrepp och benämningar som används för att beskriva
kravhanteringen.

- `en`: Terminology

_Avoid_: Benämningar och Labels som huvudtermer.

**Bibliotekskrav**:
Ett **krav** från **kravbiblioteket** när det används eller jämförs i ett
sammanhang där andra krav inte kommer från kravbiblioteket. I själva
kravbiblioteket räcker termen krav.

- `en`: Library requirement

_Avoid_: Alla krav i kravbiblioteket när ingen kontrast behövs.

**Kravunderlagslokalt krav**:
Ett **krav** som hör till ett visst **kravunderlag**, med egen identitet och
innehåll som kan skilja sig mellan dess **avtal**. Det hör inte till ett
**kravområde** eller **kravpaket**; en eventuell bibliotekskälla är en
ursprungsreferens.

- `en`: Specification-local requirement

_Avoid_: Lokalt krav utan sammanhang, bibliotekskrav.

**Unikt krav**:
Kort användargränssnittsterm för **kravunderlagslokalt krav**. Använd den när
utrymmet är begränsat eller när sammanhanget redan tydligt är ett
**kravunderlag**.

- `en`: Unique requirement

_Avoid_: Unikt krav utanför kravunderlagssammanhang.

**Lyfta till kravbiblioteket**:
Att skapa ett nytt **krav** i **utkast** i **kravbiblioteket** med utgångspunkt
i ett **kravunderlagslokalt krav**. Det kravunderlagslokala kravet ligger kvar
i sitt **kravunderlag**.

- `en`: Graduate to Requirements Library

_Avoid_: Flytta till kravbiblioteket, publicera direkt till kravbiblioteket.

### Granskning och livscykel

**Verksamhetsövergång**:
En förändring i Kravhantering där ett **verksamhetsobjekt** får ett nytt
giltigt tillstånd eller en giltig relation börjar eller upphör. Övergången
inträffar när förändringen har sparats och blivit giltig.

- `en`: Business transition

_Avoid_: Teknisk händelse, knapptryckning, ändringsförsök.

**Publiceringsgranskningskö**:
De **kravversioner** som befinner sig i **granskning** inför **publicering**
och väntar på beslut att publiceras eller återremitteras.

- `en`: Publication review queue

_Avoid_: Granskningskö när arkiveringsgranskning kan avses, alla utkast.

**Arkiveringsgranskningskö**:
De **kravversioner** som befinner sig i **arkiveringsgranskning** och väntar på
beslut att godkänna eller avbryta arkiveringen.

- `en`: Archiving review queue

_Avoid_: Publiceringsgranskningskö, alla arkiverade kravversioner.

**Granskningsköinträde**:
Den **verksamhetsövergång** där en **kravversion** går in i en
**publiceringsgranskningskö** eller **arkiveringsgranskningskö**. Varje nytt
inträde startar en ny **granskningstid**.

- `en`: Review queue entry

_Avoid_: Kravversionens skapandetid, vanlig redigering, återinträde utan nytt
köinträde.

**Granskningsutfall**:
Det beslut som avslutar den aktuella **granskningstiden** för en
**kravversion**: **publicering**, **återremiss**, godkänd arkivering eller
avbruten arkivering.

- `en`: Review outcome

_Avoid_: Ersättningsarkivering, misslyckat ändringsförsök, tekniskt resultat.

**Ersättningsarkivering**:
Den automatiska arkiveringen av en tidigare **publicerad kravversion** som sker
när en ny **kravversion** publiceras. Den är en följd av **publicering** och
inte ett utfall i **arkiveringsgranskningskön**.

- `en`: Replacement archiving

_Avoid_: Godkänd arkivering, arkiveringsgranskningsbeslut.

**Utkast**:
En **kravversion** som är under framtagning och ännu inte är redo att
godkännas. Ett raderat utkast betraktas inte som en etablerad kravversion i
verksamhetshistoriken.

- `en`: Draft

_Avoid_: Påbörjat krav, preliminärt krav.

**Granskning**:
En **kravversion** som är färdig för bedömning men ännu inte publicerad.

- `en`: Review

_Avoid_: Remiss om ingen faktisk remissprocess avses.

**Återremiss**:
Att en **kravversion** i **granskning** skickas tillbaka till **utkast** för
omarbetning i stället för att publiceras.

- `en`: Return to draft

_Avoid_: Avslag när omarbetning snarare än slutligt nej avses.

**Arkiveringsgranskning**:
En särskild granskning där en **publicerad kravversion** bedöms inför
arkivering. Begreppet beskriver granskningens syfte, inte en separat typ av
**krav**.

- `en`: Archiving review

_Avoid_: Vanlig granskning när syftet är arkivering.

**Publicerad**:
En **kravversion** som har godkänts och gjorts tillgänglig för användning.

- `en`: Published

_Avoid_: Gällande.

**Arkiverad**:
En **kravversion** som inte längre ska användas aktivt men bevaras för historik
och spårbarhet.

- `en`: Archived

_Avoid_: Borttagen, raderad.

**Arkiverad kravversion**:
En tidigare **kravversion** som inte längre används aktivt men finns kvar för
historik och spårbarhet. När en ny kravversion publiceras blir den tidigare
**publicerade kravversionen** en arkiverad kravversion.

- `en`: Archived requirement version

_Avoid_: Arkiverat krav när kravet har en ny publicerad kravversion.

**Arkiverat krav**:
En vardaglig genväg för ett **krav** där den sista **kravversionen** är
**arkiverad** och ingen ny utkastversion finns. Den precisa modellen är
fortfarande att kravversionen är arkiverad.

- `en`: Archived requirement

_Avoid_: Raderat krav, borttaget krav.

**Återskapad kravversion**:
En ny utkastversion som skapas med innehåll från en tidigare **kravversion**.
Den tidigare kravversionen ändras inte när den återskapas.

- `en`: Restored requirement version

_Avoid_: Återaktiverad version, återställd version.

**Återskapa version**:
Att skapa en ny utkastversion baserad på en vald tidigare **kravversion**. Den
tidigare kravversionen ändras inte och blir inte aktiv igen.

- `en`: Restore version

_Avoid_: Återaktivera krav, återaktivera version, återställa samma version,
Restore requirement.

### Loggar och säkerhet

**Åtgärdslogg**:
Spår av viktiga användar- och systemåtgärder i applikationen, till exempel
ändringar och nekade behörighetsförsök.

- `en`: Action log

_Avoid_: Audit som svensk UI-term, tillämpningsspårbarhet.

**Säkerhetslogg**:
En strukturerad loggström för autentisering, auktorisering, privilegierade
åtgärder och andra säkerhetsrelevanta händelser. Säkerhetslogg är inte samma
sak som **åtgärdsloggen** och hör hemma i plattformens logg- och SIEM-flöde.

- `en`: Security audit log

_Avoid_: Säkerhetsaudit, säkerhetsrevision när loggströmmen avses,
Åtgärdslogg, vanlig applikationslogg, tillämpningsspårbarhet.

**AI-säkerhet**:
Område för kontroller som skyddar AI-relaterade flöden mot
instruktionsövertagande, **läckage av systemnära innehåll**, hemligheter och
andra AI-nära säkerhetsrisker.

- `en`: AI security

_Avoid_: AI-assistering när säkerhetskontrollerna avses, MCP-säkerhet när
kontrollerna gäller alla AI-säkerhetsblockeringar.

**AI-forensisk evidensinsamling**:
En uttryckligen godkänd och tidsbegränsad insamling av avgränsad evidens från
AI-säkerhetsblockeringar för incidentutredning. Insamlingen är skild från
**säkerhetsloggen** och vanlig applikationsloggning.

- `en`: AI forensic evidence capture

_Avoid_: Forensisk loggning, loggning av rådata, säkerhetslogg när den
avgränsade evidensinsamlingen avses.

**AI-forensisk insamlingsperiod**:
Den godkända tidsperiod under vilken AI-forensisk evidens får samlas in.

- `en`: AI forensic capture window

_Avoid_: Loggningsperiod, obegränsad insamling.

**AI-forensiskt evidenslager**:
En skyddad informationsmängd för evidens från en godkänd **AI-forensisk
evidensinsamling**. Lagret är inte en del av **säkerhetsloggen** eller
**åtgärdsloggen**.

- `en`: AI forensic evidence store

_Avoid_: Säkerhetslogg, åtgärdslogg, logg med rådata.

**AI-säkerhetsregel**:
En regel som bedömer om text i AI-relaterade flöden ska tillåtas eller
blockeras för att skydda instruktioner, hemligheter, uppgifter i bakomliggande
system och andra säkerhetsrelevanta gränser.

- `en`: AI safety rule

_Avoid_: AI-regel när sammanhanget inte tydligt är säkerhet.

**Läckage av systemnära innehåll**:
AI-säkerhetsregeltyp som fångar när utgående modelltext innehåller interna
instruktioner, tokenvärden eller andra tekniska systemmarkörer.

- `en`: System-adjacent content leakage

_Avoid_: Backend-begrepp som svensk UI-term för denna regeltyp.

**AI-säkerhetsregeltyper**:
Klassningar av **AI-säkerhetsregler** efter vilket slags innehåll reglerna
fångar upp, exempelvis försök till instruktionsövertagande eller **läckage av
systemnära innehåll**.

- `en`: AI safety rule types

_Avoid_: äldre namn som bygger på smuggling eller backend som svensk UI-term
för dessa regeltyper.

**Säkerhetsregelriktning**:
Anger om en **AI-säkerhetsregel** eller ett ord i en AI-säkerhetsregel gäller
inkommande användar- eller systemtext, utgående modelltext eller båda
riktningarna.

- `en`: Safety rule direction

_Avoid_: Riktning utan säkerhetsregelsammanhang.

**HSA-id-prefix**:
Delen före bindestrecket i ett HSA-id. Ett HSA-id-prefix består av två versala
bokstäver för landskod följt av tio siffror för organisationsnummer och skrivs
utan bindestreck.

- `en`: HSA-id prefix

_Avoid_: HSA-prefix, HSA-id-prefix med bindestreck inkluderat.

**HSA-id-suffix**:
Delen efter bindestrecket i ett HSA-id.

- `en`: HSA-id suffix

_Avoid_: HSA-id-prefix, ändelse när den exakta HSA-id-termen behövs.

**HSA-verifieringskvot**:
En applikationsgemensam säkerhetsgräns för hur många HSA-personverifieringar
en aktör, en kombination av aktör och mål eller ett mål får begära under ett
tidsfönster. Kvoten gäller gemensamt över alla applikationsinstanser.

- `en`: HSA verification quota

_Avoid_: HSA-throttle, delat throttle-lager, processlokal hastighetsgräns.

**Aktörskvot för exporter och rapporter**:
En applikationsgemensam gräns för hur ofta en autentiserad person får starta
exporter och rapporter och hur många sådana arbeten personen får ha igång
samtidigt. Kvoten följer personen över sessioner och applikationsinstanser och
gäller även **administratörer**.

- `en`: Export and report actor quota

_Avoid_: Exportbudget när personens förbrukning avses, IP-kvot,
processlokal kapacitetsgräns.

### Behörighet och roller

**Behörighetsöversyn**:
En formell genomgång av uppdrag och roller där varje behörighetsrad bedöms och
beslutas.

- `en`: Access review

_Avoid_: Åtkomstgranskning som huvudterm, granskning av kravversioner.

**Behörighetssammanhang**:
Den resurs eller arbetsyta inom kravhanteringen som en behörighetsprövning
avser, till exempel ett **kravområde** eller **kravunderlag**.
Behörighetssammanhanget anger var en användare får utföra en åtgärd, inte en
separat roll.

- `en`: Authorization context

_Avoid_: Scope som svensk term, separat behörighet, roll.

**Kravområdesägare**:
Den person, identifierad med HSA-id, som har huvudansvar för förvaltning av ett
**kravområde** och dess **krav** i **kravbiblioteket**. Kravområdesägare
administreras på kravområdet, inte som en egen katalog.

- `en`: Requirement area owner

_Avoid_: Områdesägare utanför tydligt kravområdessammanhang.

**Kravområdesmedförfattare**:
En person som stödjer **kravområdesägaren** i framtagning och underhåll av
**krav** inom ett **kravområde**.

- `en`: Requirement area co-author

_Avoid_: Medförfattare när sammanhanget inte visar kravområde.

**Kravunderlagsmedförfattare**:
En person som stödjer arbetet med ett **kravunderlag** och dess
kravunderlagslokala innehåll.

- `en`: Specification co-author

_Avoid_: Medförfattare när sammanhanget inte visar kravunderlag.

**Medförfattare**:
Accepterad kortform för **kravområdesmedförfattare**,
**kravpaketsmedförfattare** eller **kravunderlagsmedförfattare** när
sammanhanget tydligt visar vilket **behörighetssammanhang** som avses.

- `en`: Co-author

_Avoid_: Medförfattare när behörighetssammanhanget är oklart.

**Kravgranskare**:
En global roll som oberoende bedömer **kravversioner** och **avsteg** inför
**publicering**, **återremiss** eller beslut.

- `en`: Reviewer

_Avoid_: Granskare som huvudterm när begreppet kan förväxlas med en tilldelad
granskningsperson, kravområdesgranskare om rollen inte är områdesbunden.

**Tilldelad granskningsperson**:
En person som har tilldelats att granska ett specifikt ärende eller underlag,
till exempel inom **behörighetsöversyn**, dataskydd eller **gallring**.
Begreppet beskriver uppdraget i ärendet, inte en global IdP-roll.

- `en`: Assigned reviewer

_Avoid_: Kravgranskare när ett ärende- eller underlagsbundet uppdrag avses,
Granskare som huvudterm.

**Administratör**:
Ett systemövergripande behörighetsmandat för administration; granskningsbeslut
kräver även rollen **kravgranskare**. Administratören blir inte
verksamhetsansvarig ägare för innehållet bara genom rollen.

- `en`: Administrator

_Avoid_: Kravområdesägare, kravunderlagsansvarig.

**Dataskyddshandläggare**:
En roll som hanterar dataskyddsärenden kopplade till personuppgifter, till
exempel förhandsgranskning, export och radering.

- `en`: Privacy officer

_Avoid_: Administratör när dataskyddsmandat avses.

**Kravunderlagsansvarig**:
Den person eller funktion som har huvudansvar för ett **kravunderlags**
sammansättning, **kravtillämpningar**, **kravunderlagslokala krav** och
**avsteg**.

- `en`: Specification lead

_Avoid_: Kravunderlagsägare.

**Kravansvarsperson**:
En HSA-id-identifierad person vars namnkomponenter och e-postadress, när sådan
finns, används för att visa vem en aktuell eller påbörjad
**kravansvarstilldelning** avser. Kravansvarsperson är inte samma sak som
användare, konto, global roll eller **HSA-personpost**.

- `en`: Requirement responsibility person

_Avoid_: Användare, konto, HSA-personpost, kravansvarstilldelning.

**Kravansvarsperson utan kravansvarstilldelning**:
En lokal **kravansvarsperson** som inte pekas ut av någon aktuell eller
påbörjad **kravansvarstilldelning**. Personen kan åter bli utpekad av en ny
kravansvarstilldelning innan **gallring**, eller raderas när beslutad
lagringstid har passerat.

- `en`: Unassigned requirement responsibility person

_Avoid_: Fristående Kravansvarsperson, fristående ägare, ej tilldelad person,
oanvänd person, kravområdesägare när personen inte har en aktuell eller
påbörjad kravansvarstilldelning.

**Kravansvarstilldelning**:
En HSA-id-bunden tilldelning av ansvar eller medförfattarskap i kravarbete,
till exempel för ett **kravområde**, ett **kravunderlag** eller ett
**kravpaket**. Tilldelningen pekar ut en **kravansvarsperson** men beskriver
själva ansvarskopplingen, inte personposten, organisatoriskt mandat, global
roll eller konto.

- `en`: Requirement responsibility assignment

_Avoid_: Verksamhetsmandat, behörighetsmandat, användare, konto,
HSA-personpost.

### Klassning, verifiering och referensdata

**Kravområde**:
En ansvarsbärande domän- eller ämnesindelning i **kravbiblioteket**.
Kravområdet anger var ett **krav** hör hemma, vilket krav-ID-prefix som används
och vem som ansvarar för förvaltningen inom området.

- `en`: Requirement area

_Avoid_: Område som fristående UI-term, Area som engelsk UI-term,
styrningsobjektstyp, verksamhetsobjekt, kategori.

**Kategori**:
En övergripande klassning av **kravets** perspektiv eller intressenttyp, till
exempel verksamhetskrav, IT-krav eller leverantörskrav.

- `en`: Category

_Avoid_: Kravområde, typ.

**Kravkategori**:
Accepterad precisering av **kategori** när det annars kan vara oklart vilken
sorts kategori som avses.

- `en`: Requirement category

_Avoid_: Separat begrepp från kategori.

**Typ**:
Klassning av om ett **krav** är funktionellt eller icke-funktionellt.

- `en`: Type

_Avoid_: Kategori, kvalitetsegenskap.

**Kravtyp**:
Accepterad precisering av **typ** när det annars kan vara oklart vilken sorts
typ som avses.

- `en`: Requirement type

_Avoid_: Separat begrepp från typ.

**Kvalitetsegenskap**:
Den kvalitetsaspekt ett **krav** bidrar till, till exempel säkerhet,
användbarhet eller prestandaeffektivitet. Begreppet används för att
klassificera krav, särskilt icke-funktionella krav.

- `en`: Quality characteristic

_Avoid_: Icke-funktionellt krav.

**Prioritet**:
En bedömning av hur viktigt, angeläget eller kritiskt ett **krav** är i
förhållande till verksamhetens mål, nyttor, risker och intressenters behov.
Prioritet anges med den fasta prioritetsskalan P1-P5.

- `en`: Priority

_Avoid_: Risknivå som fältnamn, fullständig riskanalys, sannolikhet.

**Acceptanskriterium**:
Ett objektivt villkor som måste vara uppfyllt för att en **kravversion** ska
kunna bedömas som uppnådd.

- `en`: Acceptance criterion

_Avoid_: Verifieringsmetod, testfall.

**Verifierbar**:
En egenskap hos en **kravversion** som innebär att det finns objektiva villkor
som kan kontrolleras.

- `en`: Verifiable

_Avoid_: Testad, godkänd.

**Verifieringsmetod**:
Det sätt som används för att kontrollera om **acceptanskriterierna** är
uppfyllda, till exempel test, demonstration, analys eller inspektion.

- `en`: Verification method

_Avoid_: Acceptanskriterium.

**Normreferens**:
En styrande extern eller intern normkälla som ett **krav** härleds från eller
måste uppfylla, till exempel lag, föreskrift, standard eller riktlinje.

- `en`: Norm reference

_Avoid_: Vanlig referens, länk.

**Normbibliotek**:
Den förvaltade samlingen av **normreferenser** som kan kopplas till **krav**.
Normbibliotek avser ytan eller samlingen, inte den enskilda normreferensen.

- `en`: Norm library

_Avoid_: Referensdata, normreferens när en enskild normkälla avses.

**Normreferensens nästa granskningsdatum**:
Det datum då **normreferensens** uppgifter och fortsatta relevans nästa gång
ska granskas. Datumet anger ett granskningsbehov, inte normkällans giltighet,
utgångstid eller efterlevnad.

- `en`: Norm reference next review date

_Avoid_: Giltig till, utgångsdatum, senaste redigering.

**Referens**:
Stödjande material eller hänvisning som kan hjälpa läsaren att förstå ett
**krav** men som inte nödvändigtvis är normerande.

- `en`: Reference

_Avoid_: Normreferens när källan är styrande.

**Referensdata**:
Administrerade uppslag, klassningar och statuskataloger som stödjer **krav**
och **kravunderlag**. Referensdata är samlingsbegreppet som omfattar både
**taxonomi** samt **statusar och arbetsflöden**.

- `en`: Reference data

_Avoid_: Taxonomi när statuskataloger eller arbetsflödesstatusar avses,
kravdata, kravpaket eller normbibliotek när innehållsförvaltning av
kravbiblioteket avses.

**Taxonomi**:
En kontrollerad klassningsstruktur som används för att sortera, gruppera,
filtrera och analysera **krav** eller **kravunderlag**.

- `en`: Taxonomy

_Avoid_: Referensdata när även statuskataloger avses, statusar och
arbetsflöden.

**Statusar och arbetsflöden**:
Samlingsnamn för statuskataloger som beskriver livscykler, arbetsflödessteg
eller användning av **krav** och **kravunderlag**.

- `en`: Statuses and workflows

_Avoid_: Taxonomi, kravstatus som övergripande term.

**Konfigurationsavvikelse**:
Ett aktuellt tillstånd i förvaltad **referensdata** som bryter mot en
uttrycklig katalog-, hierarki- eller arbetsflödesregel och därför kan kräva en
administrativ rättelse. Låg användning, liten population eller ovanlig
sammansättning är inte i sig en konfigurationsavvikelse.

- `en`: Configuration rule violation

_Avoid_: Kvalitetsmått, låg användning, ovanlig sammansättning.

### AI-assisterat författande

**AI-assisterat författande**:
Ett stödflöde där en användare får förslag till **krav** baserat på ämne,
instruktioner, bilder och **referensdata**. Förslagen blir krav först när de
hanteras i ordinarie kravprocess.

- `en`: AI-assisted authoring

_Avoid_: AI-generering som huvudterm, AI-assistering, automatisk publicering,
AI-beslut, källa till sanning.

**AI-anrop**:
En avgränsad förfrågan från Kravhantering via en **AI-anslutning**. I
**AI-assisterat författande** består AI-anropet av styrande instruktioner,
användarens behov och ett tvingande svarsformat.

- `en`: AI request

_Avoid_: Prompt eller AI-instruktion när hela anropet avses.

**AI-instruktion**:
Applikationens författarregler för kravkandidater i ett **AI-anrop** eller en
**AI-anropsmall**.

- `en`: AI instruction

_Avoid_: AI-anropsmall när hela den portabla texten avses.

**AI-anropsmall**:
**AI-anropet** i portabel form för en extern AI-assistent: rollintro,
regelordning, **AI-instruktion**, **Importinstruktionens** regler och JSON
Schema inom markörer, utan **referensdata** och utan användarens behov.

- `en`: AI request template

_Avoid_: AI-instruktionspaket, promptpaket.

**Referensdatafil**:
En ögonblicksbild av importens **referensdata** för en destination, som bifogas
till **AI-anropsmallen**.

- `en`: Reference data file

_Avoid_: Referensdatamall.

**Reparationsprompt**:
Texten som importdialogen skapar när extern JSON inte validerar, så att
användaren kan klistra in den i samma samtal med AI-assistenten.

- `en`: Repair prompt

_Avoid_: Reparationsprompt om det interna reparationssteget, som är ett
AI-anrop (reparationsanrop).

**Integritetsminimum för AI-anrop**:
Den administratörsägda lägsta integritetsnivå som varje **AI-anrop** måste
följa, oavsett om anroparen anger egna önskemål. Nivån förbjuder datainsamling
och kräver nollagring hos **AI-leverantören**.

- `en`: AI request privacy minimum

_Avoid_: Användarens integritetsinställning, leverantörspreferens,
datapolicysammanfattning.

**AI-anslutning**:
En administratörsförvaltad koppling mellan Kravhantering och en
**AI-leverantör** eller **agentmiljö**. Endast en godkänd och aktiv
AI-anslutning får användas för **AI-anrop** enligt beslutad datapolicy.

- `en`: AI connection

_Avoid_: AI-leverantör när kopplingen avses, endpoint, användaranslutning.

**Agentmiljö**:
En miljö som kan utföra ett **AI-anrop** genom egna samordnade steg men som
möter Kravhantering genom en avgränsad **AI-anslutning**.

- `en`: Agent runtime

_Avoid_: AI-leverantör, agentsession, MCP-klient.

**Global AI-spärr**:
En miljöomfattande spärr som hindrar nya **AI-anrop** utan att göra
Kravhantering otillgängligt. Spärren släpps först när miljöns
**AI-driftsättningsbevis** har godkänts.

- `en`: Global AI guard

_Avoid_: Readiness, anslutningspaus, körprofilspaus.

**AI-leverantör**:
En organisation eller tjänst som tillhandahåller AI-förmåga bakom en
**AI-anslutning**.

- `en`: AI provider

_Avoid_: AI-anslutning när den administrerade kopplingen avses,
modelleverantör.

**Anslutningsmodell**:
En administratörsförvaltad modell som hör till en viss **AI-anslutning** och
vars förändringar representeras av **anslutningsmodellrevisioner**.

- `en`: AI connection model

_Avoid_: Modellval, fristående modell, leverantörsmodell.

**Anslutningsmodellrevision**:
En bestämd version av en **anslutningsmodell** med de förmågor som verifierats
för versionen. En **körprofil** väljer en kompatibel, verifierad
anslutningsmodellrevision.

- `en`: AI connection model revision

_Avoid_: Anslutningsmodell när en bestämd revision avses, leverantörsmodell.

**Modellverifieringsförsök**:
En avgränsad verifiering av en **anslutningsmodells** tekniska konfiguration
inför sparande som **anslutningsmodellrevision**. Ett giltigt, sparbart
resultat får användas av en annan behörig **administratör** för att slutföra
sparandet.

- `en`: AI model verification attempt

_Avoid_: Personligt modellutkast, verifieringsbevis för en sparad revision.

**Körprofil**:
En stabil, applikationsägd konfiguration som anger vilken
**anslutningsmodellrevision** och vilka driftbudgetar som gäller för en bestämd
anropstyp.

- `en`: Run profile

_Avoid_: Användarprofil, modellfavorit, automatisk routning,
körprofilrevision.

**Körprofilens huvudstatus**:
Den enda användarsynliga administrativa statusen för en **körprofil**: Ej
konfigurerad, Pausad, Blockerad eller Aktiv. Statusen härleds från modellval,
administrativ paus och administrativa beroenden, inte från tillfällig
leverantörshälsa.

- `en`: Run profile status

_Avoid_: Konfigurationsstatus, driftstatus, flera samtidiga statusar,
leverantörshälsa.

**AI-analys**:
Separat, visningsbar klartext eller sammanfattning av modellens stödjande
resonemang tillsammans med förslag i **AI-assisterat författande**. AI-analys
är granskningsstöd och blir inte auktoritativ **kravtext** eller sparat
kravinnehåll.

- `en`: AI analysis

_Avoid_: Råresultat, kravtext, kravkandidat, AI-logg, resonemangskedja,
fullständig tankekedja, beslutsmotivering, granskningsprotokoll.

**Styrning av resonemangsnivå**:
Förmågan att begära en bestämd **resonemangsnivå** för en
**anslutningsmodellrevision** genom dess **AI-anslutning**. Förmågan är skild
från om modellen lämnar visningsbar **AI-analys**.

- `en`: Reasoning control

_Avoid_: AI-analys när styrningen avses, visning av resonemang.

**Resonemangsförmåga**:
Förmågan hos en **anslutningsmodellrevision** att använda resonemang genom sin
**AI-anslutning**, antingen som standard eller genom uttrycklig styrning.
Förmågan är skild från både **styrning av resonemangsnivå** och visningsbar
**AI-analys**.

- `en`: Reasoning capability

_Avoid_: Styrning av resonemangsnivå när själva resonemanget avses, AI-analys.

**Resonemangsnivå**:
Den administratörsvalda, oföränderliga nivån för en
**anslutningsmodellrevisions** begärda resonemang när nivån kan styras: Låg,
Medel eller Hög. Nivån uttrycker begärd ansträngning, inte en uppmätt mängd
resonemang eller en garanti om kvalitet; utan nivåstyrning används Modellens
standard.

- `en`: Reasoning effort

_Avoid_: Analysnivå, körprofilsinställning, kvalitetsgaranti.

**Råresultat**:
Systemnära output från **AI-assisterat författande** eller
**kravbiblioteksimport** som visas för insyn och felsökning. Råresultatet kan
göras läsbart, men är inte kravdata som användaren granskar som **krav**.

- `en`: Raw result

_Avoid_: Resultat när kravkandidater eller föreslagna normreferenser avses,
Import-JSON som användarnära huvudterm.

### Import och MCP

**Kravbiblioteksimport**:
Ett stödflöde där flera **kravtexter** och eventuell metadata förbereds utanför
applikationen och sedan förs in som **krav** i **kravbibliotekets** ordinarie
kravprocess.

- `en`: Requirements library import

_Avoid_: Kravunderlagsimport, automatisk publicering, datamigrering när
ordinarie användargranskning avses.

**Kravunderlagsimport**:
Ett stödflöde där flera **kravtexter** och eventuell metadata förbereds utanför
applikationen och sedan förs in som **kravunderlagslokala krav** i ett
**kravunderlag**.

- `en`: Requirements specification import

_Avoid_: Kravbiblioteksimport, kravtillämpning, import till kravområde.

**Kravimportfil**:
En JSON-fil som innehåller kravkandidater och eventuell stöddata för
kravimport, till exempel föreslagna **normreferenser**. Kravimportfilen anger
inte var **kraven** ska sparas; destinationen väljs i importflödet.

- `en`: Requirement import file

_Avoid_: Kravbiblioteksimport när filformatet avses, kravunderlagsimport när
filformatet avses, datamigrering.

**Kravimportbudget**:
De applikationsgemensamma gränserna för nyttolaststorlek och strukturell
komplexitet hos en **kravimportfil** och de granskade rader som skickas för
körning.

- `en`: Requirement import budget

_Avoid_: MCP-gräns när budgeten gäller alla kravimportflöden, kvot när en
aktörs förbrukning inte avses.

**Kravimportens transaktionstidsmål**:
Det operativa målet för hur lång tid den fullständiga databastransaktionen för
en kravimport får ta i en stödd driftmiljö.

- `en`: Requirement import transaction-duration objective

_Avoid_: Kravimportbudget, tidsgräns för enskild databasfråga.

**Kravimportens låsväntetidsgräns**:
Den längsta tid som en kravimport får vänta på ett databaslås innan hela
importen avbryts och återställs.

- `en`: Requirement import lock-wait limit

_Avoid_: Kravimportbudget, transaktionstidsmål, tidsgräns för enskild
databasfråga.

**MCP-principal**:
Den autentiserade person som anropar MCP och vars varaktiga identitet utgörs av
normaliserat HSA-id. Tillfälliga tokenegenskaper, klient-id och visningsnamn är
inte delar av MCP-principalens identitet.

- `en`: MCP principal

_Avoid_: MCP-klient när personen avses, JWT-subjekt, tokenägare.

**MCP-tjänstklient**:
En godkänd anropande applikation som autentiserar sig mot MCP-servern med ett
eget OAuth-klient-id. MCP-tjänstklienten är inte **MCP-principalen** eller
MCP-servern.

- `en`: MCP service client

_Avoid_: MCP-server, MCP-principal, OAuth-resurs.

**MCP-tjänsttoken**:
En kortlivad åtkomsttoken som en godkänd **MCP-tjänstklient** använder för att
autentisera en **MCP-principal**. Tokenen är bunden till tjänstklienten och
MCP:s minsta nödvändiga åtkomstomfång.

- `en`: MCP service token

_Avoid_: Webbläsartoken, ID-token, generell bearer-token.

**Aktiverad MCP-yta**:
En MCP-yta för vilken en **MCP-tjänstklient** har konfigurerats. Utan en sådan
tjänstklient är MCP-ytan inaktiverad medan övriga applikationen kan användas.

- `en`: Enabled MCP surface

_Avoid_: Delvis konfigurerad MCP-yta, publik MCP-yta.

**MCP-importvalideringssession**:
Ett kortlivat persisterat valideringstillstånd för MCP-kravimport, bundet till
den skapande **MCP-principalen** och den valda destinationen fram till
utgångstid.

- `en`: MCP import validation session

_Avoid_: Delad valideringssession, kravimportfil, webbläsarens
förhandsgranskningstoken.

**Aktiv MCP-importvalideringssession**:
En **MCP-importvalideringssession** vars utgångstid inte har passerat, oavsett
om sessionen är okörd, delvis körd eller fullständigt körd.

- `en`: Active MCP import validation session

_Avoid_: Okörd session, oanvänd session.

**MCP-importsessionskvot**:
De konfigurerbara förbrukningsgränserna för aktiva
**MCP-importvalideringssessioner**: antal per **MCP-principal** och
destination, skapandetakt per MCP-principal samt totalt lagrade byte.

- `en`: MCP import session quota

_Avoid_: Kravimportbudget, samtidighetsgräns, lagringskapacitet utan
sessionssammanhang.

**Importinstruktion**:
Vägledning om formatregler och **referensdata** för en **kravimportfil** vars
format bestäms av JSON Schema. Samma regler ligger till grund för en
**AI-anropsmall** vid extern AI-assisterad kravframtagning.

- `en`: Import instruction

_Avoid_: AI-prompt när importvägledningen avses, schema när strikt JSON Schema
avses.

### Personuppgifter och HSA

**Radering av personuppgifter**:
Ett dataskyddsflöde där personkopplade fält för en registrerad HSA-id hanteras
genom att raderas, anonymiseras, hoppas över eller bytas till en ersättare.
Radering av personuppgifter ska inte ta bort verksamhetshistorik som behöver
finnas kvar.

- `en`: Personal data erasure

_Avoid_: GDPR-radering, gallring, arkivering, borttagning av kravhistorik.

**Personuppgiftsutdrag**:
Ett dataskyddsunderlag som visar vilka personuppgifter Kravhantering kan
koppla till en registrerad HSA-id, var uppgifterna förekommer i applikationen
och vilka begränsningar utdraget har. JSON är det maskinläsbara och
auktoritativa formatet; PDF är en läsbar återgivning av samma uppgifter.

- `en`: Data subject access export

_Avoid_: Export för dataportabilitet, dataportabilitetsexport, arkivexport,
rapport, export av åtgärdslogg.

**HSA-katalog**:
En regional källa till hälso- och sjukvårdens adressregister med
kvalitetsgranskade uppgifter om organisationer och personer inom vård och
omsorg.

- `en`: HSA directory

_Avoid_: Medarbetarkatalog, användarkatalog, applikationsägd referensdata.

**HSA-personpost**:
En personpost i **HSA-katalogen** med person- och kontaktuppgifter som kan slås
upp med HSA-id eller annan identitet som HSA-katalogen stödjer.

- `en`: HSA person record

_Avoid_: Användare, konto, lokal personpost.

**Skyddade personuppgifter**:
Skatteverkets samlingsbegrepp för skyddsåtgärder i folkbokföringen när en
person riskerar att utsättas för brott, förföljelse eller allvarliga
trakasserier. Begreppet ska användas när Kravhantering beskriver
personuppgifter med skyddsbehov, inte lokala ord som skyddad identitet.
Källa: <https://www.skatteverket.se/privat/folkbokforing/skyddadepersonuppgifter.4.18e1b10334ebe8bc80001711.html>

- `en`: Protected personal data

_Avoid_: Skyddad identitet, sekretessperson, hemlig person.

**HSA-personpost med skyddade personuppgifter**:
En **HSA-personpost** där HSA anger att personen har **skyddade
personuppgifter**. Behörighet, visning och särskild handläggning bedöms
separat.

- `en`: HSA person record with protected personal data

_Avoid_: Skyddad Kravansvarsperson, skyddad användare.

### Kravunderlag

**Kravunderlag**:
En sammanställd och spårbar samling av **bibliotekskrav** och eventuella
**kravunderlagslokala krav** för ett projekt, en upphandling, ett införande,
förvaltning eller ett annat användningssammanhang. Samma kravunderlag kan
omfatta flera på varandra följande **avtal** med varsin fullständig
**kravuppsättning**.

- `en`: Requirements specification

_Avoid_: Kravspecifikation som huvudterm.

**Krav i underlaget**:
Presentationsnamn för den gemensamma mängden **kravtillämpningar** och
**kravunderlagslokala krav** som ingår i ett **kravunderlag**.

- `en`: Requirements in the specification

_Avoid_: Kravtillämpningar som samlingsnamn när kravunderlagslokala krav
också ingår, kravunderlagskrav.

**Kravunderlagskod**:
Den verksamhetsnära koden som identifierar ett **kravunderlag** på ett sätt som
människor kan känna igen, söka efter och hänvisa till.

- `en`: Specification code

_Avoid_: Kravunderlags-ID, Kravunderlags-Id, uniqueId, specificationId.

**Underlagssyfte**:
En beskrivning av varför hela **kravunderlaget** finns, till exempel förmågan
som ska realiseras eller vad ett IT-stöd som ska upphandlas ska göra.

- `en`: Specification purpose

_Avoid_: Behovsreferens när en enskild kravtillämpning avses.

**Verksamhetsbehovsreferens**:
Äldre eller tekniskt namn för **underlagssyfte**.

- `en`: Business needs reference

_Avoid_: Behovsreferens när en enskild kravtillämpning avses.

**Styrningsobjektstyp**:
En klassning av vilken typ av styrningssammanhang ett **kravunderlag** hör
till, till exempel förvaltningsobjekt, leveransområde, tjänsteområde, projekt
eller uppdrag.

- `en`: Governance object type

_Avoid_: Verksamhetsobjekt, kravområde.

**Verksamhetsobjekt**:
Ett begreppsligt objekt som verksamheten hanterar eller beskriver, till exempel
kund, ärende, beställning, avtal, produkt, patient eller ansökan.

- `en`: Business object

_Avoid_: Styrningsobjektstyp när kravunderlagets klassning avses.

**Genomförandeform**:
En klassning av hur **kravunderlaget** ska omsättas, till exempel genom
upphandling, inköp eller utveckling.

- `en`: Implementation type

_Avoid_: Livscykelstatus, förvaltning.

**Kravunderlagets livscykelstatus**:
Status som beskriver var **kravunderlaget** befinner sig i processen, till
exempel upphandling, införande, utveckling eller förvaltning.

- `en`: Specification lifecycle status

_Avoid_: Kravversionsstatus, genomförandeform.

**Kravuppsättning**:
De **krav** som ingår i ett **kravunderlag** vid ett visst tillfälle, med den
lydelse och de egenskaper som då gäller för varje krav.

- `en`: Requirement set

**Kravunderlagets arbetsmaterial**:
Den **kravuppsättning** som användarna arbetar med i underlaget före det
första bekräftade **avtalet**. Efter registrerad tilldelning ligger urvalet
och kravinnehållet fast även när uppföljningen fortsätter.

- `en`: Specification working material

### Upphandling

**Upphandlingshändelse**:
Ett utlämnande, ett **tilldelningsbeslut** eller ett avbrott som kan
registreras för upphandlingen i ett **kravunderlag**.

- `en`: Procurement event

**Utlämnande av kravunderlag**:
Det tillfälle då anbudsgivarna får tillgång till **kravuppsättningen**. Vid
registreringen bekräftar den ansvariga eller en **administratör** vilka
**krav** och lydelser anbudsgivarna fick.

- `en`: Release of the requirements specification to tenderers

_Avoid_: Utlämning.

**Tilldelningsbeslut**:
Beslutet om vilken eller vilka anbudsgivare som har valts i
upphandlingen. Vid registreringen låses **kravuppsättningen** inför det
första **avtalet**.

- `en`: Contract award decision

**Avbruten upphandling**:
En upphandling som har avbrutits innan det första **avtalet** har bekräftats i
**kravunderlaget**. När avbrottet registreras bevaras **kraven** och
uppföljningen som de då såg ut.

- `en`: Cancelled procurement

_Avoid_: Avbrutet avtal när upphandlingen avses.

**Händelsedatum**:
Det datum då en **upphandlingshändelse** inträffade, exempelvis dagen då
**tilldelningsbeslutet** fattades.

- `en`: Event date

**Registreringstid**:
Den tidpunkt då en **upphandlingshändelse** registrerades i
**kravunderlaget**. Det är från den tidpunkten som registreringen
påverkar vad användarna får göra.

- `en`: Time of registration

**Ersättning av krav under upphandling**:
En registrerad ändring av ett utlämnat **krav** som inköpsavdelningen har
meddelat anbudsgivarna. Kravet får en ny lydelse i samma **kravunderlag**
och behåller sitt **krav-ID** och sin **kravintention**.

- `en`: Requirement replacement during procurement

**Ersättningskrav**:
En ny lydelse som skrivs för ett enskilt krav i ett **kravunderlag** efter
utlämnande under pågående upphandling. Varje ersättningskrav har ett eget
löpnummer för kravet i det underlaget.

- `en`: Replacement requirement

**Ersättningsutkast**:
Ett gemensamt förslag till ny **kravtext** och tillhörande egenskaper som
kan förberedas tillsammans med inköpsavdelningen. Den föreslagna lydelsen
blir **gällande lydelse** när ersättningen registreras.

- `en`: Replacement draft

**Ursprunglig lydelse**:
Den **kravtext** som anbudsgivarna först fick vid **utlämnande av
kravunderlag**. För ett **bibliotekskrav** hör den till den biblioteksversion
som lämnades ut.

- `en`: Original wording

**Gällande lydelse**:
Den **kravtext** som gäller för ett utlämnat **krav i underlaget**. Det är
**kravets** **ursprungliga lydelse** fram till den första registrerade
ersättningen och därefter den senast registrerade ersättningens text.

- `en`: Current wording

**Ersättningshistorik**:
Följden av ett **kravs** **ursprungliga lydelse** och alla registrerade
ersättningar i samma **kravunderlag**. Varje ersättning har ett eget löpnummer
för det kravet och en tidpunkt då den började gälla.

- `en`: Replacement history

### Avtal

**Avtal**:
En bekräftad eller förberedd överenskommelse som omfattar en fullständig
**kravuppsättning** inom ett **kravunderlag**. Avtalen följer på varandra inom
samma upphandling eller leverans.

- `en`: Agreement

_Avoid_: Kravunderlag, kravversion, parallellt leverantörsavtal.

**Avtalsreferens**:
**Avtalets** verksamhetsnära beteckning, unik inom **kravunderlaget** även för
bevarade avbrutna avtal.

- `en`: Agreement reference

_Avoid_: Kravunderlagskod, löpnummer.

**Avtalsdatum**:
Det datum då **avtalet** börjar gälla.

- `en`: Agreement effective date

_Avoid_: Dokumentdatum, registreringsdatum.

**Avtalsstatus**:
**Avtalets** läge som utkast, kommande, aktuellt, tidigare, avbrutet eller
**upphört avtal**, oberoende av **kravunderlagets livscykelstatus**.

- `en`: Agreement status

_Avoid_: Kravunderlagets livscykelstatus, användningsstatus.

**Avtalsutkast**:
Ett ännu inte bekräftat efterföljande **avtal** med en redigerbar fullständig
**kravuppsättning**.

- `en`: Agreement draft

_Avoid_: Kravutkast, avstegsutkast.

**Kommande avtal**:
Ett bekräftat **avtal** med låst **kravuppsättning** som ännu inte har börjat
gälla.

- `en`: Upcoming agreement

_Avoid_: Avtalsutkast, aktuellt avtal.

**Aktuellt avtal**:
Det **avtal** som gäller för **kravunderlaget** vid den aktuella tidpunkten.

- `en`: Current agreement

_Avoid_: Senast registrerat avtal, valt avtal.

**Tidigare avtal**:
Ett **avtal** som har ersatts av ett efterföljande avtal.

- `en`: Previous agreement

_Avoid_: Senare händelse, aktuell kravuppsättning.

**Avbrutet avtal**:
Ett bekräftat **kommande avtal** som avbryts innan det börjar gälla och vars
bekräftade innehåll och beslut finns kvar som historik.

- `en`: Cancelled agreement

_Avoid_: Borttaget avtalsutkast, upphört avtal.

**Upphört avtal**:
Ett **avtal** vars avslut är registrerat och vars innehåll och uppföljning
utgör historik.

- `en`: Ended agreement

_Avoid_: Avbrutet avtal, avslutat kravunderlag.

**Avtalsändring**:
Ett tillägg, en ändring eller ett borttagande av ett **krav** genom ett
efterföljande **avtal**. Markeringen avser det avtal som introducerar det valda
kravinnehållet och dess **avtalsdatum**.

- `en`: Agreement change

_Avoid_: Ändring i kravbiblioteket, rättelse av avtalsuppgifter, avsteg.

### Kravpaket

**Kravpaket**:
En återanvändbar gruppering av **bibliotekskrav** för ett visst
användningsområde, scenario eller leveransbehov. Vid urval till ett
**kravunderlag** ingår varje **krav** med sin aktuella **publicerade
kravversion**.

- `en`: Requirements package

_Avoid_: Kravunderlag, referensdata, historik över kravversioner.

**Kravpaketsfilter**:
Ett filter som begränsar urvalet av **bibliotekskrav** till ett eller flera
valda **kravpaket**. I **kravbiblioteket** kan filtret även ge träff på
historiska paketkopplingar när **arkiverade krav** ingår i sökningen.

- `en`: Requirements package filter

_Avoid_: Kravfilter, kravurvalsfilter.

**Kravpaketsbidrag**:
En relation som bevarar de urvalssätt genom vilka ett **kravpaket** bidrog när
en **kravtillämpning** skapades. Varje paket kan ha högst ett bidrag per
tillämpning, och bidraget finns kvar så länge tillämpningen finns även om
**kravet** lämnar paketet.

- `en`: Requirements package contribution

_Avoid_: Kravpaketsanvändning, personers arbetsinsats, kravtillämpning utan
angiven urvalskälla.

**Kravpaketets nästa granskningsdatum**:
Det datum då **kravpaketets** syfte, avgränsning, sammanhållning och relevans
nästa gång ska granskas. Ett kravpaket utan nästa granskningsdatum har ingen
planerad granskning och är därför inte automatiskt inaktuellt.

- `en`: Requirements package next review date

_Avoid_: Senaste redigering, automatiskt inaktualitetsdatum.

**Kravpaketsansvarig**:
Den person eller funktion som har huvudansvar för ett **kravpakets** syfte,
sammanhållning och relevans över **kravområden**.

- `en`: Requirements package lead

_Avoid_: Kravområdesägare, kravunderlagsansvarig.

**Kravpaketsmedförfattare**:
En person som stödjer **kravpaketsansvarig** i framtagning och underhåll av ett
**kravpaket**.

- `en`: Requirements package co-author

_Avoid_: Medförfattare när sammanhanget inte visar kravpaket.

### Kravurval

**Kravurvalsfråga**:
En fråga som förvaltas inom ett **kravområde** och stödjer urval av publicerade
**bibliotekskrav** till ett **kravunderlag** genom ett eller flera förberedda
svar.

- `en`: Requirement selection question

_Avoid_: Kravpaket, referensdata, fråga utan kravurvalssammanhang, fråga med
härlett ägarskap från kopplade krav.

**Kravurvalsfråge-ID**:
Den stabila identifieraren för en **kravurvalsfråga**, sammansatt av
**kravområdets** prefix och en markör för kravurvalsfrågor.

- `en`: Requirement selection question ID

_Avoid_: Krav-ID, databas-ID, radnummer.

**Kravurvalssvar**:
Ett förberett svarsalternativ i en **kravurvalsfråga** som kan peka ut
relevanta **kravpaket**, **krav** eller inget kravurval alls.

- `en`: Requirement selection answer

_Avoid_: Användarens svar, kravpaket.

**Utan kravurval**:
En egenskap hos ett **kravurvalssvar** som markerar att svaret avsiktligt inte
bidrar med **krav** till **kravurvalsfilter**.

- `en`: No requirement selection

_Avoid_: Saknar kravurval när kopplingar har tappats eller behöver åtgärdas.

**Saknar kravurval**:
Ett hälsoläge för ett **kravurvalssvar** som saknar kravkopplingar utan att
vara markerat som **utan kravurval**.

- `en`: Missing requirement selection

_Avoid_: Utan kravurval när avsiktligt nollbidrag avses.

**Tomt kravurval**:
Ett **kravurvalssammanhang** där aktuella **kravurvalssvar** ska ge ett
kravurval men deras samlade urval inte innehåller något publicerat
**bibliotekskrav**.

- `en`: Empty requirement selection

_Avoid_: Utan kravurval, Saknar kravurval, fullt tillämpat kravurval.

**Fullt tillämpat kravurval**:
Ett **kravurvalssammanhang** där samtliga publicerade **bibliotekskrav** i
urvalet redan används genom **kravtillämpningar** i samma **kravunderlag**.
Jämförelsen gäller **kravens** stabila identitet, oavsett vilken
**kravversion** kravtillämpningen har låst.

- `en`: Fully applied requirement selection

_Avoid_: Tomt kravurval, färdigställt kravunderlag, obligatoriskt kravurval.

**Filterorsakad nollträff**:
Ett visningsläge där vanliga tabellfilter döljer alla **krav** i ett annars
icke-tomt kravurval.

- `en`: Filter-caused zero result

_Avoid_: Tomt kravurval, Saknar kravurval.

**Kravurvalsfilter**:
Ett användaraktiverat styrt grundurval av **bibliotekskrav** som bildas av
valda **kravurvalssvar** inför att **krav** läggs till i ett **kravunderlag**.
Valda kravurvalssvar kan bevaras som urvalskontext utan att kravurvalsfilter är
aktivt.

- `en`: Requirement selection filter

_Avoid_: Vanligt tabellfilter, kravpaket, sparade kravurvalssvar när de bara
dokumenterar urvalskontext.

**Kravurvalssammanhang**:
Ett **kravunderlags** aktuella, sparade **kravurvalssvar** som beskriver
sammanhanget för urval av **bibliotekskrav**. Historiska svar ingår inte.

- `en`: Requirement selection context

_Avoid_: Kravurvalsfilter, slutfört guidat urval, historiska kravurvalssvar.

**Kravurvalsväg**:
Den del av **kravurvalsfrågehierarkin** som ett **kravunderlags** synliga
frågor och aktuella **kravurvalssvar** bildar. Vägen kan innehålla flera grenar
och är inte nödvändigtvis en linjär följd.

- `en`: Requirement selection path

_Avoid_: Kravurvalsfrågehierarki, sorteringsordning, slutfört guidat urval.

**Synlighetsvillkor**:
Ett villkor som avgör när en **kravurvalsfråga** hör till det aktuella
frågesammanhanget i ett **kravunderlag**, baserat på valda **kravurvalssvar** i
**överliggande kravurvalsfrågor**.

- `en`: Visibility condition

_Avoid_: Kravurvalsfilter, obligatoriskt krav, vanligt tabellfilter.

**Villkorsgrupp**:
En samling **synlighetsvillkor** där alla ingående överliggande frågor måste
vara uppfyllda för att gruppen ska göra en **underordnad kravurvalsfråga**
synlig. Om en **kravurvalsfråga** har flera villkorsgrupper räcker det att en
grupp är uppfylld.

- `en`: Condition group

_Avoid_: Kravpaket, svarsalternativ, kravurvalsfilter.

**Fristående kravurvalsfråga**:
En **kravurvalsfråga** som varken styrs av **synlighetsvillkor** eller används
som **överliggande kravurvalsfråga** i synlighetsvillkor.

- `en`: Standalone requirement selection question

_Avoid_: Rotfråga, huvudfråga, huvudkravurvalsfråga, toppfråga i
kravurvalsfrågehierarki.

**Överliggande kravurvalsfråga**:
En **kravurvalsfråga** vars valda svar kan göra en annan kravurvalsfråga
synlig.

- `en`: Parent requirement selection question

_Avoid_: Överordnat krav, kravområde.

**Underordnad kravurvalsfråga**:
En **kravurvalsfråga** som bara hör till frågesammanhanget när dess
**synlighetsvillkor** är uppfyllda.

- `en`: Child requirement selection question

_Avoid_: Obligatorisk fråga, kravpaket.

**Kravurvalsfrågehierarki**:
En sammanhängande struktur av **kravurvalsfrågor** där **överliggande
kravurvalsfrågor** och **underordnade kravurvalsfrågor** hänger ihop genom
**synlighetsvillkor**.

- `en`: Requirement selection question hierarchy

_Avoid_: Sorteringsordning, kravområdesgrupp, kravhierarki.

### RFI

**RFI-fråga**:
En fristående fråga som ett **kravområde** förvaltar för en Request for
Information och som vägleder kravunderlagsansvariga när de väljer eller
formulerar **krav**. Frågorna saknar inbördes verksamhetsordning och medför
inget automatiskt kravurval.

- `en`: RFI question

_Avoid_: Kravurvalsfråga, leverantörssvar, krav, prioriterad RFI-fråga.

**RFI-frågeversion**:
En bestämd version av en **RFI-frågas** frågetext, hjälptext, önskade
svarsformat och rådgivande länkar.

- `en`: RFI question version

_Avoid_: Kravversion, historikrad, kopia.

**Historisk RFI-frågeversion**:
En **RFI-frågeversion** som inte längre är den version som **RFI-frågan**
använder framåt, men som kan bevaras för kravunderlagshistorik, spårbarhet
eller gallringsprövning.

- `en`: Historical RFI question version

_Avoid_: Inaktiv version, gammal version.

**RFI-frågelista**:
**Kravunderlagets** lista av **RFI-frågor**.

- `en`: RFI question list

_Avoid_: Kravurval, kravlista, leverantörssvar.

**Ingår i RFI**:
Markering som anger att en **RFI-fråga** i ett **kravunderlags**
**RFI-frågelista** ska ingå i RFI:n. Markeringen beskriver RFI-listans
omfattning, inte frågans relevans efter genomförd RFI.

- `en`: Included in RFI

_Avoid_: Med i RFI, RFI-relevans.

**RFI-relevans**:
Efter genomförd RFI markerar **kravunderlagsansvarig** om en inkluderad
**RFI-fråga** är relevant eller inte relevant för fortsatt kravurval. Relevans
är separat från **Ingår i RFI**, som anger om frågan över huvud taget ingår i
RFI-listan.

- `en`: RFI relevance

_Avoid_: Kravstatus, kravurvalsfilter, leverantörssvar.

**Fullständigt relevansbedömd RFI-frågelista**:
En låst **RFI-frågelista** med minst en inkluderad **RFI-fråga** där varje
inkluderad frågeversion har bekräftad **RFI-relevans**. En tidigare bedömning
som väntar på ny bekräftelse uppfyller inte villkoret; en tom frivillig
motivering påverkar inte fullständigheten.

- `en`: Fully relevance-assessed RFI question list

_Avoid_: Färdig RFI, låst RFI-frågelista utan inkluderade frågor, låst lista
utan fullständig relevansbedömning.

**RFI-relevansmotivering**:
En frivillig förklaring till varför en **RFI-fråga** bedöms som relevant eller
inte relevant för fortsatt kravurval i ett visst **kravunderlag**. Motiveringen
hör till den bedömda **RFI-frågeversionen**.

- `en`: RFI relevance assessment reason

_Avoid_: Frågans hjälptext, leverantörssvar, anledning utan
bedömningssammanhang.

**RFI-frågeförslag**:
Ett förslag till ett **kravområde** om en ny eller ändrad **RFI-fråga**, med
eller utan hänvisning till en befintlig fråga. Ett förslag från ett
**kravunderlag** hör till det underlaget och är obehandlat tills ett
**RFI-frågeförslagsutfall** har registrerats.

- `en`: RFI question suggestion

_Avoid_: Förbättringsförslag, avsteg, kravunderlagskommentar.

**RFI-frågeförslagsutkast**:
Ett **RFI-frågeförslag** som ännu inte har överlämnats för beslut genom en
begäran om granskning.

- `en`: RFI question suggestion draft

_Avoid_: Förslagsutkast utan RFI-sammanhang, väntande RFI-frågeförslag,
inskickat RFI-frågeförslag.

**Beslutsarbetskö för RFI-frågeförslag**:
De **RFI-frågeförslag** där granskning har begärts men inget utfall har
registrerats. **RFI-frågeförslagsutkast** ingår inte.

- `en`: RFI question suggestion decision queue

_Avoid_: Alla öppna RFI-frågeförslag, väntande RFI-frågeförslag,
granskningskö utan RFI-sammanhang.

**RFI-frågeförslagsutfall**:
Det registrerade beslutet Hanterad eller Avfärdad för ett **RFI-frågeförslag**.
Hanterad betyder inte i sig att en **RFI-fråga** har skapats eller ändrats.

- `en`: RFI question suggestion outcome

_Avoid_: Acceptans, genomförd ändring, förbättringsförslagsutfall.

**Nyare RFI-frågeversion finns**:
Ett härlett tillstånd där en **RFI-frågelista** bevarar en **RFI-frågeversion**
och **RFI-frågan** samtidigt har en nyare aktiv version. Tillståndet betyder
inte att den bevarade versionen är felaktig eller inaktuell.

- `en`: Newer RFI question version available

_Avoid_: Inaktuell RFI-frågeversion, felaktig RFI-frågeversion.

### Kravtillämpning och avsteg

**Kravtillämpning**:
Att en **publicerad kravversion** från **kravbiblioteket** används i ett visst
**kravunderlag**. Kravtillämpningen bär det underlagsspecifika sammanhanget,
inte **kravet** i kravbiblioteket.

- `en`: Requirement application

_Avoid_: Kravunderlagsrad, kopia av krav.

**Behovsreferens**:
En hänvisning inom ett enda **kravunderlag** som förklarar behovet bakom ett
**krav** och ger sammanhang vid verifiering. Flera **kravtillämpningar** och
**kravunderlagslokala krav** i underlaget kan dela en behovsreferens när de har
samma behov, källa eller scenario.

- `en`: Needs reference

_Avoid_: Normreferens.

**Användningsstatus**:
Det underlagsspecifika livscykelläget för ett **krav** inom ett
**kravunderlag**, oavsett om kravet är en **kravtillämpning** eller ett
**kravunderlagslokalt krav**. Det beskriver till exempel om kravet är
inkluderat, pågående, implementerat eller verifierat inom just den
tillämpningen.

- `en`: Usage status

_Avoid_: Kravstatus, kravversionsstatus.

**Avsteg**:
Ett underlagsspecifikt undantag från att följa ett **krav i underlaget** fullt
ut. Avsteget avser ett bestämt kravinnehåll i en **kravtillämpning** eller ett
**kravunderlagslokalt krav** och kan vara gemensamt för **avtal** där
innehållet är oförändrat.

- `en`: Deviation

_Avoid_: Avvikelse, ändring av bibliotekskrav, kravändring.

**Avstegsutkast**:
Ett **aktivt avsteg** som ännu inte har överlämnats för beslut genom en begäran
om granskning.

- `en`: Deviation draft

_Avoid_: Väntande avsteg, beslutsarbetskö.

**Avstegsbeslutsarbetskö**:
De **aktiva avsteg** där granskning har begärts men inget beslut har
registrerats. **Avstegsutkast** ingår inte.

- `en`: Deviation decision queue

_Avoid_: Alla obeslutade avsteg, avstegsutkast, väntande avsteg.

**Aktivt avsteg**:
Ett **avsteg** som varken har beslutats eller avbrutits och som är ett
**avstegsutkast** eller ingår i **avstegsbeslutsarbetskön**. Varje bestämt
kravinnehåll får ha högst ett aktivt avsteg, så ett **aktuellt avtal** och ett
**avtalsutkast** med olika innehåll kan ha var sitt.

- `en`: Active deviation

_Avoid_: Tidigare beslutat avsteg, alla historiska avsteg.

**Avbrutet avsteg**:
Ett **avsteg** vars hantering har avslutats utan beslut om godkännande eller
avslag. Ett avbrutet avsteg ingår inte längre i **avstegsbeslutsarbetskön**.

- `en`: Cancelled deviation

_Avoid_: Avslaget avsteg, avstegsutkast, raderat avsteg.

**Avstegsgodkännande**:
Ett bevarat beslut med eventuella villkor och tidsbegränsning som tillåter ett
**avsteg** från ett bestämt granskat kravinnehåll i ett **kravunderlag**. Att
beslutet bevaras innebär inte att tillåtelsen fortfarande gäller.

- `en`: Deviation approval

_Avoid_: Aktivt avsteg, verifiering av kravet, gällande tillåtelse när enbart
det historiska beslutet avses.

**Gällande godkänt avsteg**:
Ett godkänt **avsteg** vars tillåtelse fortfarande gäller för det granskade
kravinnehållet med hänsyn till beslutets giltighetstid, ersättning och avslut,
inklusive registrerat avtalsavslut. Oförändrat innehåll kan dela samma avsteg
mellan **avtal**.

- `en`: Applicable approved deviation

_Avoid_: Aktivt avsteg, avslutat avsteg, historiskt godkännande.

**Förnyelse av avsteg**:
En begäran om fortsatt tillåtelse genom ett nytt **avsteg** som hänvisar till
ett tidigare godkännande för samma granskade kravinnehåll. Ett nytt godkännande
har egna villkor och egen eventuell tidsbegränsning och ersätter det föregående
för samtliga sammanhang som delar avsteget.

- `en`: Deviation renewal

_Avoid_: Redigering av ett tidigare beslut, automatisk förlängning,
automatiskt överförd tillåtelse till ändrat kravinnehåll.

**Planerat avslut av avsteg**:
Ett godkänt framtida avslut av ett gällande **avsteg** när ett efterföljande
**avtals** ändrade **krav** börjar gälla.

- `en`: Planned deviation ending

_Avoid_: Avbrutet avsteg, ändrat granskningsbeslut.

**Avslutat avsteg**:
Ett tidigare godkänt **avsteg** vars giltighet har upphört genom ett separat
avslut, med det ursprungliga beslutet kvar som historik.

- `en`: Ended deviation

_Avoid_: Avbrutet avsteg, avslaget avsteg, raderat beslut.

### Förbättringsförslag

**Förbättringsförslag**:
Återkoppling om att ett **krav** i **kravbiblioteket** kan förbättras,
förtydligas eller ändras framåt. Förbättringsförslag hör till kravbibliotekets
förvaltning, inte till ett enskilt **avsteg** i ett **kravunderlag**.

- `en`: Improvement suggestion

_Avoid_: Avsteg, felanmälan, RFI-frågeförslag.

**Förslagsutkast**:
Ett **förbättringsförslag** som ännu inte har överlämnats för beslut genom en
begäran om granskning.

- `en`: Improvement suggestion draft

_Avoid_: Utkast utan förbättringsförslagssammanhang, väntande
förbättringsförslag, inskickat förbättringsförslag.

**Beslutsarbetskö för förbättringsförslag**:
De **förbättringsförslag** där granskning har begärts men inget utfall har
registrerats. **Förslagsutkast** ingår inte eftersom de inte har överlämnats
för beslut.

- `en`: Improvement suggestion decision queue

_Avoid_: Alla öppna förbättringsförslag, väntande förbättringsförslag,
granskningskö utan förbättringsförslagssammanhang.

### Rapporter

**Granskningsrapport**:
Rapport som stödjer granskning och publiceringsbeslut för en **kravversion**.

- `en`: Review report

_Avoid_: Avstegsrapport, kombinerad granskningsrapport.

**Kombinerad granskningsrapport**:
Rapport som samlar granskningsunderlag för flera **kravversioner** i en
gemensam rapport.

- `en`: Combined review report

_Avoid_: Granskningsrapport när flera kravversioner avses tillsammans.

**Avstegsgranskningsrapport**:
Rapport som stödjer granskning och beslut om **avsteg** i ett **kravunderlag**.

- `en`: Deviation review report

_Avoid_: Granskningsrapport när avsteg avses.

**Kravlista**:
Rapport som sammanställer **krav** från **kravbiblioteket** utan att rapporten
är knuten till ett visst **kravunderlag** eller upphandlingssyfte.

- `en`: Requirements list

_Avoid_: Kravbilaga för upphandling.

**Kravbilaga för upphandling**:
Rapport som sammanställer **krav** som ska ingå i ett upphandlingsunderlag.

- `en`: Procurement requirements appendix

_Avoid_: Kravlista när rapportens upphandlingssyfte avses.

**Genomföranderapport**:
Rapport som sammanställer kravstatus, risk och spårbarhet under införande eller
utveckling.

- `en`: Progress report

_Avoid_: Progressrapport, uppföljningsrapport, statusrapport,
förvaltningsrapport.

**Förvaltningsrapport**:
Rapport som sammanställer kvarvarande rest, användningsläge och avstegsläge för
**krav** i förvaltning.

- `en`: Management report

_Avoid_: Genomföranderapport, avstegsrapport.

**Historikrapport**:
Rapport som visar ett **kravs** versioner, statusändringar och
metadataförändringar över tid.

- `en`: History report

_Avoid_: Förbättringsförslagshistorik.

**Förbättringsförslagshistorik**:
Rapport eller vy som visar **förbättringsförslag**, granskning och åtgärder
kring ett **krav** i **kravbiblioteket**.

- `en`: Improvement suggestion history

_Avoid_: Historikrapport när kravets egen versionshistorik avses.

### Gallring och bevarande

**Gallring**:
Att enligt fastställda regler ta bort information när den inte längre ska
bevaras i den aktiva kravhanteringen. Gallring är inte samma sak som
kravlivscykelns arkivering eller **radering av personuppgifter**.

- `en`: Retention disposal

_Avoid_: Arkivering, radering av personuppgifter, vanlig radering.

**Gallringsobjekt**:
Ett verksamhetsmässigt avgränsat objekt som prövas och får ett enda utfall i en
gallringspolicy. Källgrupp, objekttyp och objektidentitet avgör vilka uppgifter
som tillsammans utgör ett gallringsobjekt.

- `en`: Retention subject

_Avoid_: Databasrad, gallringskandidat när objektet ännu inte har prövats mot
alla villkor, informationsmängd.

**Arkivexport**:
Ett bevarandeunderlag som tas fram innan information gallras när
verksamhetshistoriken ska finnas kvar utanför den aktiva kravhanteringen.
Arkivexport är inte samma sak som kravlivscykelns arkivering eller
**personuppgiftsutdrag**.

- `en`: Archive export

_Avoid_: Rapport, vanlig export, personuppgiftsutdrag.

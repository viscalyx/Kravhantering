<!-- AUTO-GENERERAD — redigera inte manuellt. Kör: npm run generate:guide -->
# Kravhantering — Användarguide

> Guiden genererades automatiskt av Playwright 2026-12-05.
> Alla skärmdumpar visar det svenska gränssnittet.

## När en databasåtgärd inte kan bekräftas

Felmeddelandet visar en referens, koden `sql_failure` och en UTC-tidpunkt. Lämna
dessa uppgifter till driftpersonalen som kan söka i den skyddade driftloggen.
Kontrollera sparat tillstånd innan du upprepar en ändring. Ett felsvar eller ett
lokalt återställt fält bevisar inte att databasen återställdes. Intern SQL och
stack visas inte i felmeddelandet.

## Innehållsförteckning

1. [Översikt och navigering](#översikt-och-navigering)
2. [Kravbiblioteket](#kravbiblioteket)
3. [Skapa ett nytt krav](#skapa-ett-nytt-krav)
4. [Kravdetaljer och statusövergångar](#kravdetaljer-och-statusövergångar)
5. [Kravunderlag](#kravunderlag)
6. [Avsteg](#avsteg)
7. [Import av krav](#import-av-krav)
8. [Låt en extern AI ta fram krav](#låt-en-extern-ai-ta-fram-krav)
9. [Förbättringsförslag](#förbättringsförslag)
10. [Administrationscenter](#administrationscenter)
11. [Taxonomi och statusar](#taxonomi-och-statusar)
12. [Rapporter](#rapporter)
13. [Dataskydd](#dataskydd)

## Översikt och navigering

### Startsida — Kravbiblioteket

Kravhantering öppnas i Kravbiblioteket som är programmets centrala nav. Härifrån
kan du söka, filtrera och hantera alla krav i systemet.

![Startsida — Kravbiblioteket](images/001-startsida.png)

### Sidnavigering

Sidnavigeringen ger åtkomst till huvuddelarna: **Kravbiblioteket**,
**Kravunderlag**, verktygen i **Kravbiblioteksförvaltning**,
**Admininställningar**, språkväljare och tema (ljust/mörkt läge).

![Sidnavigering](images/002-navigering.png)

### Språkväljare

Applikationen stödjer svenska och engelska. I bilden har engelska valts, vilket
gör att alla gränssnittstexter — knappar, etiketter, rubriker och navigering —
visas på engelska. Observera att kravegenskaper som kravtext och
acceptanskriterier inte lokaliseras av systemet; dessa skrivs på det språk som
användaren själv väljer för varje krav.

![Språkväljare](images/003-sprakväljare.png)

## Kravbiblioteket

### Kravbiblioteket — Översikt

Kravbiblioteket listar alla krav i en sorterbar och filtrerbar tabell. Varje rad
visar nyckeluppgifter som ID, kravtext, kravområde, status och prioritet.
Kolumnerna kan konfigureras efter behov.

![Kravbiblioteket — Översikt](images/004-kravbibliotek.png)

### Kolumnkonfiguration

Klicka på kolumnväljaren (tabellikon) för att visa eller dölja kolumner. Du kan
anpassa vyn efter din arbetsprocess. Inställningarna sparas i webbläsaren. Dina
kolumnval behålls när administratören ändrar standardvyn och efter
uppgraderingar. Återställ standardvyn för att använda administratörens aktuella
val.

![Kolumnkonfiguration](images/005-kolumnkonfig.png)

### Filtrering och sortering

Varje kolumn har en sorteringspil (↑↓) och en filterikon (▽) i kolumnrubriken.
Klicka på sorteringspilen för att växla mellan stigande och fallande ordning.
Klicka på filterikonen för att öppna ett textfält där du kan filtrera listan på
det kolumnens värde.

![Filtrering och sortering](images/006-kolumnfilter.png)

### Filtrering — sökfält ifyllt

Skriv in ett värde i filterfältet för att begränsa listan. Här filtreras på
Krav-ID "IDN0001" vilket visar enbart matchande krav. Tryck Enter eller klicka
utanför för att tillämpa filtret. Tryck Esc för att stänga filterfältet.

![Filtrering — sökfält ifyllt](images/007-kolumnfilter-ifyllt.png)

### Inline-detaljvy

Klicka på en rad i kravbiblioteket för att öppna inline-detaljvyn direkt i
tabellen. Detta är det primära arbetsflödet — du behöver inte lämna biblioteket
för att se eller hantera ett krav.

Du kan också öppna kravets detaljsida direkt via kravets stabila ID:
`http://localhost:3000/sv/requirements/IDN0001`. Lägg till versionsnumret efter
ID:t för att visa en specifik version:
`http://localhost:3000/sv/requirements/IDN0001/10`.

![Inline-detaljvy](images/008-inline-detaljvy.png)

### Detaljpanelen — övre del

Varje krav har en uppsättning egenskaper som beskriver vad det ställer för krav,
hur det klassificeras och var det passar in i organisationens processer. Nedan
följer en översikt av varje egenskap och hur den stödjer kravets livscykel.

<!-- markdownlint-disable MD013 -->
| Egenskap | Beskrivning |
| --- | --- |
| **Krav-ID** | Genereras automatiskt utifrån kravområdets prefix och ett löpnummer. Det är den stabila identifieraren som används för spårbarhet i kravunderlag, rapporter och korsreferenser. Du kan inte redigera det direkt — det tilldelas när kravet skapas. |
| **Kravområde** | Grupperar krav efter domän, till exempel Integration eller Ärendehantering. Kravområdet styr ID-prefixet och avgör vilket team som ansvarar för kravet. Det måste anges när kravet skapas och kan inte ändras efteråt. |
| **Kravtext** | Den centrala beskrivningen av vad som ska uppfyllas. Det är huvudinnehållet som intressenter granskar under granskningsfasen och som blir bindande när kravet publiceras. Håll texten tydlig och testbar. |
| **Acceptanskriterier** | Mätbara villkor som måste vara uppfyllda för att kravet ska anses vara uppnått. De är viktiga vid verifiering och testning och hjälper kravgranskare att förstå den exakta avsikten bakom kravtexten. |
| **Kategori** | Klassificerar kravet som Verksamhet, IT eller Leverantör. Det underlättar filtrering i katalogen och gör det enklare att tilldela ansvar till rätt team eller intressentgrupp. |
| **Typ** | Anger om kravet är Funktionellt eller Icke-funktionellt. Båda typerna låser upp fältet för kvalitetsegenskap, men icke-funktionella krav erbjuder ett bredare urval av egenskaper från standarden ISO/IEC 25010 medan funktionella krav har en mindre delmängd. |
| **Kvalitetsegenskap** | Följer standarden ISO/IEC 25010 och låter dig klassificera krav med egenskaper som Säkerhet, Prestandaeffektivitet eller Användbarhet. Icke-funktionella krav har tillgång till hela uppsättningen egenskaper, medan funktionella krav erbjuder en mindre delmängd. Det hjälper till att prioritera och gruppera relaterade krav under granskning och implementeringsplanering. |
| **Prioritet** | Anger hur viktigt, angeläget eller kritiskt kravet är i förhållande till verksamhetens mål, nyttor, risker och intressenters behov. Högre prioritet signalerar att kravet bör granskas och följas upp noggrant. |
| **Verifierbar** | Anger om kravversionen har objektiva villkor som kan kontrolleras. När du aktiverar detta måste du även ange en verifieringsmetod. Verifieringsmetoden används inom de kravunderlag där kravet ingår, till exempel i samband med en upphandling, ett införande eller förvaltning. |
| **Verifieringsmetod** | Beskriver exakt hur kravet ska verifieras — till exempel genom automatiserade tester, manuell inspektion eller användartester. Fältet är obligatoriskt när Verifierbar är aktiverat. Metoden tillämpas inom de kravunderlag där kravet används och ger konkret vägledning för hur verifieringen ska genomföras i varje sammanhang. |
| **Kravpaket** | Samlar krav för en specifik gruppering, till exempel mobil användning, datamigrering, integration med andra system, ärendehantering, användarvänlighet, molndrift, normal drift, hög belastning eller katastrofåterställning. Den kravpaketsansvariga håller kraven inom grupperingen aktuella. Kopplingen hjälper till att avgränsa kravunderlag och filtrera krav efter relevanta grupperingar. |
| **Normreferenser** | Kopplar kravet till externa standarder, lagar eller föreskrifter. Dessa kopplingar stödjer efterlevnadsrevision och gör det möjligt att spåra varje krav tillbaka till sitt rättsliga eller normativa ursprung. |
| **Kravversionsstatus** | Visar aktuell kravversionsstatus — Utkast, Granskning, Publicerad eller Arkiverad. Statusen hanteras automatiskt genom arbetsflödesåtgärder och styr vilka operationer som är tillgängliga. Se avsnitten Visuell processöversikt och Kravets process nedan för detaljer. |
<!-- markdownlint-enable MD013 -->

![Detaljpanelen — övre del](images/009-inline-detaljvy-ovre.png)

### Versionshistorik

Redigering av ett publicerat krav samt återskapande av ett arkiverat krav skapar
en ny version. Versionshistoriken visar alla versioner med tidsstämplar, status
och vem som gjorde ändringen. Du kan navigera till äldre versioner för att se
den historiska lydelsen.

När ett krav har fler versioner än vad som ryms i vyn visas en knapp med "+N"
som visar hur många dolda versioner det finns. Klicka på den för att expandera
och se alla versioner.

![Versionshistorik](images/010-versioner-fler.png)

### Versionshistorik — expanderad lista

När versionshistoriken är expanderad visas alla versioner som versionspillar i
rad. Den aktuella versionen är markerad. Klicka på valfri pil för att navigera
till den versionen.

![Versionshistorik — expanderad lista](images/011-versioner-expanderad.png)

### Versionshistorik — historisk version

Klicka på en versionspil för att visa den versionen av kravet. Den valda
versionen markeras och kravtexten uppdateras för att visa hur kravet såg ut vid
det tillfället. Användbara för revision och spårbarhet.

![Versionshistorik — historisk version](images/012-versioner-historisk.png)

## Skapa ett nytt krav

### Skapa krav — tomt formulär

Navigera till "Skapa nytt krav" via knappen i kravbiblioteket. Formuläret
innehåller fält för alla kravegenskaper: kravtext, acceptanskriterier,
kravområde, kategori, typ, prioritet, kvalitetsegenskaper, verifieringsmetod,
normreferenser och kravpaket. När kravpaket visas i den interaktiva vyn kan du
hovra över namnet för att läsa kravpaketets syfte och avgränsning.

![Skapa krav — tomt formulär](images/013-nytt-krav-tomt.png)

### Skapa krav — ifyllt formulär

Fyll i kravtext och acceptanskriterier. Välj sedan kravområde, kategori, typ och
prioritet i respektive rullgardinsmeny. Alla obligatoriska fält markeras med
asterisk (*) och formuläret visar en kort notis om markeringen. Klicka på
"Spara" när formuläret är komplett.

![Skapa krav — ifyllt formulär](images/014-nytt-krav-ifyllt.png)

### Krav skapat

Efter att formuläret sparats återgår applikationen till kravbiblioteket med det
nyss skapade kravet öppet i inline-detaljvyn. Kravet startar i status
**Utkast**.

![Krav skapat](images/015-krav-skapat.png)

## Kravdetaljer och statusövergångar

### Statusstegare

Statusstegaren visar kravets position i livscykeln: **Utkast** → **Granskning**
→ **Publicerad** → **Arkiverad**. Den aktuella statusen är markerad. Knappar för
statusövergångar visas intill stegaren.

![Statusstegare](images/016-statusstegare.png)

### Status: Utkast

Ett krav i **Utkast**-status har knappen "Granskning ↗" tillgänglig. Klicka på
den för att skicka kravet till granskning. Det innebär att kravet är klart för
kollegial granskning och godkännande.

![Status: Utkast](images/017-overgang-utkast.png)

### Status: Granskning

Kravet är nu i **Granskning**-status. Stegaren uppdateras för att reflektera
detta. En kravgranskare ser knappen "Publicera ↗" för att godkänna och publicera
kravet, och "← Utkast" för att återföra det till utkastläge om ändringar behövs.

![Status: Granskning](images/018-overgang-granskning.png)

### Publicera — bekräftelsedialog

Innan kravet publiceras visas en bekräftelsedialog. Klicka på "Bekräfta" för att
slutföra publiceringen, eller "Avbryt" för att avbryta.

![Publicera — bekräftelsedialog](images/019-overgang-publicera-bekrafta.png)

### Status: Publicerad

Kravet är nu **Publicerat** och utgör den aktiva, godkända versionen. Vid
redigering av ett Publicerat krav skapas en ny Utkast-version medan den
publicerade versionen förblir aktiv tills det nya utkastet genomgått
granskningsprocessen.

![Status: Publicerad](images/020-overgang-publicerad.png)

## Kravunderlag

Ett **kravunderlag** samlar en uppsättning krav som hör ihop inom ramen för ett
specifikt projekt, en leverans eller ett verksamhetsområde. Underlaget fungerar
som en spårbar enhet — du kan följa användningsstatus per krav, begära avsteg
och generera granskningsrapporter direkt från underlaget.

### Kravunderlagslista

Listan visar kravunderlagets namn och kod, ansvarigs namn och HSA-id samt
klassningar. Klicka på namnet för att öppna underlaget och arbeta med dess krav.
Underlagen sorteras i stigande namnordning enligt valt språk.

Knapparna **Tabellvy**, **Tvåradersvy** och **Kortvy** bredvid rubriken väljer
hur listan visas. Använd piltangenterna när vyvalet har fokus, eller Home och
End för första respektive sista vyn. Sidan öppnar tabellvyn efter omladdning.
Tillåtna åtgärder visas vid varje underlag; i kortvyn ligger de bredvid namnet.

![Kravunderlagslista](images/021-kravunderlagslista.png)

### Sökning bland kravunderlag

Filtrera kravunderlag genom att skriva hela eller delar av namnet i sökrutan.
Sökningen följer med när du byter vy. Använd **Rensa sökning** för att visa hela
listan igen. Frågetecknet i sökfältet öppnar hjälp om sökningen.

![Sökning bland kravunderlag](images/022-kravunderlagslista-sok.png)

### Skapa nytt kravunderlag

Klicka på **"Nytt kravunderlag"** för att öppna dialogrutan för nytt
kravunderlag. Ange ett namn. En kravunderlagskod genereras automatiskt.
Kravunderlag används för att samla krav som hör till ett specifikt projekt eller
leverans.

![Skapa nytt kravunderlag](images/023-skapa-kravunderlag.png)

### Kravunderlagsdetalj — delad vy

Kravunderlagsdetaljsidan har en delad layout: **vänster panel** har tabbarna
**Krav i underlaget**, **Behovsreferenser** och **RFI-frågelista** i listans
rubrik, och **höger panel**, **Kravbibliotek**, har tabbarna **Tillgängliga
krav** och **Kravurvalsfrågor** i samma typ av sticky rubrik. I tabben för krav
visas både bibliotekskrav och eventuella kravunderlagets unika krav med deras
användningsstatus. Knapparna till höger i rubriken byts när du växlar tabb:
tabben för krav har kravtabellens verktyg, medan tabben för behovsreferenser har
åtgärden för att skapa en ny referens. Knappen **"Nytt unikt krav"** skapar krav
som bara finns i detta kravunderlag. Knappen **"Fler åtgärder"** innehåller
AI-assisterat författande, import, rapporter och exporter när de är
tillgängliga. Klicka på en rad för att se kravets fullständiga detaljer.

Använd panelknappen till vänster om tabbarna för att fälla ihop hela panelen.
Den andra panelen får mer utrymme. Öppna panelen igen med fliken vid kanten,
eller med rubrikknappen på en smal skärm. Om du fäller ihop den enda öppna
panelen öppnas den andra automatiskt. Sökning, filter, markeringar, aktiv tabb
och osparad inmatning finns kvar under sidbesöket. Hopfällning sparar inga
redigeringar.

Ett tomt kravunderlag öppnar båda panelerna. Ett underlag med krav öppnar bara
vänster panel. Din senaste layout för det senast besökta underlaget sparas i
webbläsaren och används vid omladdning. Besöker du ett annat underlag ersätts
minnet; när du återvänder används grundlayouten igen. Andra slags sidor raderar
inte minnet. Layouten följer inte ditt konto till andra webbläsare eller
enheter.

När båda panelerna står bredvid varandra kan du dra linjen mellan dem för att
ändra deras bredder. Valet sparas för det senast besökta kravunderlaget på samma
sätt som panelernas öppna eller hopfällda läge. Byten av tabb påverkar inte
bredderna. Dubbelklicka på linjen för att återställa lika breda paneler.

När en panel blir smal visar linjen en uppmaning att fortsätta dra för att fälla
ihop panelen. Dra vidare tills panelen tonas ned och släpp för att fälla ihop.
Dra tillbaka för att avbryta hopfällningen, eller tryck Escape för att avbryta
hela dragningen. När panelen öppnas igen återställs bredderna från före
dragningen.

Med tangentbord: fokusera linjen med Tab och använd vänster- eller högerpil.
Håll Shift för större steg och tryck Enter för lika breda paneler.
Piltangenterna fäller inte ihop paneler; använd panelknapparna för det.

Ovanför båda kravlistorna finns samma kompakta kravpaketsfilter som i
kravbiblioteket. I **Tillgängliga krav** kan du välja bland alla aktiva
kravpaket, även om ett paket inte ger någon träff med de övriga filtren. I
**Krav i underlaget** visas bara aktiva paket som något bibliotekskrav i hela
underlaget tillhör enligt kravets aktuella medlemskap. Unika krav i underlaget
har inga kravpaket. Paketvalen är separata för vänster och höger lista och finns
kvar när du byter tabb på detaljsidan.

Vänster katalog läses in oberoende av kravlistan i avgränsade omgångar. Om
inläsningen tar längre än en sekund visas dess status direkt i
kravpaketsfilterraden; kravlistan kan användas medan katalogen färdigställs.

![Kravunderlagsdetalj — delad vy](images/024-kravunderlagsdetalj.png)

### Välj krav att lägga till

Öppna den högra panelen **Kravbibliotek** med fliken vid kanten. Markera ett
eller flera krav i tabben **Tillgängliga krav**. Knappen **"Lägg till valda
(N)"** visas i panelens rubrik när minst ett krav är markerat.

![Välj krav att lägga till](images/025-lagg-till-krav-valt.png)

### Lägg till krav — behovsreferens

När du lägger till krav i ett kravunderlag kan du koppla en **behovsreferens**
till kravtillämpningen. En behovsreferens är en fritext som förklarar varför
kravet behövs i just det här kravunderlaget och kan ge stöd för när kravet ska
verifieras — t.ex. ett ärendenummer, ett mål eller ett avsnitt i ett
kravunderlag. Du kan välja en befintlig referens eller skriva en ny med valfri
beskrivning. I efter hand hanteras registret i tabben **Behovsreferenser**,
medan kolumnen **Behovsreferens** används för att välja eller rensa befintliga
referenser i tabellen.

![Lägg till krav — behovsreferens](images/026-lagg-till-krav-modal.png)

### Redigera kravunderlag

I dialogrutan kan du uppdatera underlagets namn, underlagssyfte, kravunderlagets
livscykelstatus, genomförandeform och styrningsobjektstyp. Klicka på "Spara" för
att tillämpa ändringarna.

![Redigera kravunderlag](images/027-redigera-kravunderlag.png)

## Avsteg

Ett **avsteg** dokumenterar att ett krav i ett kravunderlag inte kan uppfyllas
fullt ut som specificerat, och varför. Avstegsprocessen är trestegsbaserad:
**Utkast** → **Granskning begärd** → **Beslutad** (godkänd eller avslagen).
Nedan visas varje steg i processen.

### Kravunderlag — avstegskontext

**Steg 1 — Navigera till kravunderlaget.** Avsteg hanteras i kontexten av ett
kravunderlag. Klicka på ett underlag för att öppna detaljvyn med listan "Krav i
underlaget".

![Kravunderlag — avstegskontext](images/028-underlag-for-avsteg.png)

### Krav expanderat i underlagskontext

**Steg 2 — Expandera ett krav.** Klicka på en rad i listan för att öppna kravets
detaljpanel. Om inget aktivt avsteg finns visas knappen **"Begär ett avsteg"** —
klicka på den för att starta avstegsprocessen.

![Krav expanderat i underlagskontext](images/029-krav-i-kravunderlag-expanderat.png)

### Ta bort krav ur kravunderlaget

Bibliotekskrav och lokala krav kan bara tas bort med användningsstatus
**Inkluderad**. Regeln gäller enskilda krav och markerade krav, både utan avtal
och i redigerbara avtalsutkast. Alla markerade krav måste vara Inkluderad.
Skrivbehörighet, avtalslåsning och avstegsregler gäller samtidigt. Ett väntande
avsteg måste avslutas först; ett gällande godkännande kräver ansvarigs beslut om
avstegsavslut. Den inaktiverade åtgärden förklarar hindret vid hovring eller
tangentbordsfokus. Borttagningen sparas, men själva bibliotekskravet finns kvar
i kravbiblioteket. Om status ändras i en annan session kan servern avvisa
borttagningen; ladda då om och kontrollera statusen.

**Gemensamma åtgärder och sparresultat.** Tilldelning av behovsreferenser och
borttagning sparas för hela urvalet tillsammans. Om en behovsreferens ändras
efter att dialogen öppnats avvisas hela tilldelningen. Stäng dialogen och
granska urvalet igen innan du bekräftar på nytt. Ändringar i andra fält hindrar
inte tilldelningen. Avsteg sparas däremot var för sig och kan lyckas för vissa
krav.

Resultatraden visar krav-ID:n för sparade, inte sparade och osäkra åtgärder.
Bekräftade sparningar gäller även om vyn inte kan uppdateras; upprepa dem inte.
Sparade och osäkra krav avmarkeras. Vid okänt resultat väljer du **Läs in sparat
tillstånd** och kontrollerar kravets detalj och avsteg innan du markerar det
igen. Inläsningen upprepar inga sparningar. Ett nätverksfel bevisar inte att
åtgärden återställdes.

### Formulär för avstegsansökan

**Steg 3 — Fyll i avstegsformuläret.** Ange en motivering som förklarar varför
kravet inte kan uppfyllas som specificerat och vilka kompenserande åtgärder som
vidtas. Begärande användare registreras automatiskt.

![Formulär för avstegsansökan](images/031-avstegsformular-tomt.png)

### Avstegsformulär ifyllt

Klicka på **"Registrera avsteg"** för att spara. Motiveringstexten ingår sedan i
avstegsgranskningsrapporten.

![Avstegsformulär ifyllt](images/032-avstegsformular-ifyllt.png)

### Avsteg registrerat — Utkast

**Steg 4 — Utkastläge.** Avsteget visas nu i detaljpanelen med sin motivering. I
utkastläget kan det fortfarande redigeras eller avslutas utan beslut. När det är
klart, klicka **"Granskning ↗"** för att skicka det till granskning.

Avsteg visas ovanför kravinnehållet för både bibliotekskrav och lokala krav.
Varje avsteg har sina egna åtgärder innanför ramen. **Begär ett avsteg** och
kravets borttagningsåtgärd finns i kravets åtgärdskolumn, med borttagning direkt
under Begär ett avsteg. Registrerande information kan fällas ut. Aktiva ärenden
och gällande godkännanden visas direkt; övriga ärenden finns under **Tidigare
avsteg**. Om inga aktiva ärenden eller gällande godkännanden finns visas det
senaste ärendet direkt.

**Avsluta utan beslut** kräver en orsak och bevarar ärendet som **Avbrutet**.
För delade ärenden visas berörda avtal. Historiska avtal behåller sin tidigare
vy och visar senare händelser separat. Ett godkänt avsteg med planerat avslut
visar datumet; efter avslutet visas **Avslutat** med datum och det ursprungliga
beslutet finns kvar i detaljerna. Fel vid registrering eller ändring visas i
dialogen med inmatningen kvar.

![Avsteg registrerat — Utkast](images/033-avsteg-registrerat.png)

### Avsteg — granskning begärd

**Steg 5 — Granskning begärd.** Avsteget är nu låst för redigering och inväntar
beslut. En behörig kravgranskare klickar **"Registrera beslut"** för att
registrera ett beslut. En behörig författare kan välja **"← Utkast"** om
komplettering behövs.

![Avsteg — granskning begärd](images/034-avsteg-granskning.png)

### Registrera beslut

**Steg 6 — Registrera beslut.** Kravgranskaren anger en **beslutsmotivering**,
vem som fattat beslutet och datum. Välj sedan **"Godkänn"** eller **"Avslå"**
för att slutföra beslutet.

![Registrera beslut](images/035-avsteg-beslut-formular.png)

## Import av krav

Importfunktionen använder JSON enligt `requirement-import.v4`. **AI-assisterat
författande** använder samma importkontrakt och samma redigerbara
importgranskning som manuell JSON-import. **Kravbiblioteksimport** skapar nya
utkast i kravbiblioteket, medan **kravunderlagsimport** skapar unika krav direkt
i ett kravunderlag. Importen laddar först en granskning där rader, metadata,
föreslagna normreferenser och föreslagna behovsreferenser kan kontrolleras innan
något sparas.

Importfiler får innehålla högst 8 MiB importdata. Aktuella gränser för antal
krav, referensförslag, underposter och JSON-djup visas i det nedladdningsbara
schemat och kan sänkas av en administratör.

### Kravimport — spara kandidater för fortsatt arbete

Välj kvarvarande rader och **"Ladda ner valda kandidater"** för att spara en
kravimportfil med aktuella ändringar. Det fungerar både i kravbiblioteket och i
ett kravunderlag. Redan importerade rader ingår inte. Använda olösta förslag på
normreferenser och behovsreferenser följer med så att förberedelsen kan
fortsätta senare. Nedladdningen ändrar inte granskningen.

Kandidater behöver inte vara färdiga för import, men måste följa filschemat och
aktuell kravimportbudget. Om ett fält eller en referens inte kan sparas visas
ett fel och ändringarna finns kvar. Korrigera fältet eller referensen och försök
igen.

Öppna filen via vanlig kravimport när arbetet ska fortsätta. Välj destination på
nytt. Aktuell behörighet, referensdata och kravimportbudget kontrolleras igen;
ändrade eller borttagna referenser kan därför ge nya varningar eller fel. Spara
filen innan granskningen stängs eftersom osparade ändringar då försvinner.

### AI-assisterat författande — behov och AI-anslutning

Öppna **"AI-assisterat författande"** från kravbiblioteket. Kontrollera den
administratörsstyrda AI-anslutningen och datapolicyn. Ange ett konkret behov,
till exempel "Behöver krav för Elevbedömning Pro, ett system där lärare
registrerar, ändrar och fastställer elevers betyg. Systemet ska stödja
behörighetsstyrning, spårbar ändringshistorik, tydlig återkoppling till lärare
och skydd av elevuppgifter. Skapa både funktionella och icke-funktionella
krav.", och välj kravområdet **Betygshantering**. Anslutning, modell,
förmågepolicy och datapolicy kan inte väljas i dialogen. Guiden mockar AI-svaret
men använder applikationens riktiga importförhandsgranskning.

![AI-assisterat författande — behov och AI-anslutning](images/036-ai-oppna.png)

### AI-assisterat författande — kravkandidater

Kravkandidaterna visas först i AI-dialogen. Användaren kan markera bort en
kandidat, justera prompten och skapa nya kandidater innan resultatet skickas
vidare till importgranskningen.

![AI-assisterat författande — kravkandidater](images/037-ai-kravkandidater.png)

### AI-assisterat författande — föreslagna normreferenser

AI-resultatet kan innehålla föreslagna normreferenser som ännu inte finns i
normbiblioteket. Här föreslås **Riktlinje för spårbar betygshantering** med
nyckeln `EDU-GRADE-TRACE-2026`; användaren kan välja bort förslaget innan
importgranskningen öppnas.

![AI-assisterat författande — föreslagna normreferenser](images/038-ai-normforslag.png)

### AI-assisterat författande — AI-analys

Fliken **AI-analys** visar modellens stödjande resonemang med säker, begränsad
Markdown-formatering, till exempel rubriker, listor och kodblock. Den är till
för granskning och förbättring av prompten, inte som en del av de krav som
importeras.

![AI-assisterat författande — AI-analys](images/039-ai-analys.png)

### AI-assisterat författande — råresultat

Fliken **Råresultat** visar den JSON som modellen returnerade. Det hjälper
felsökning och transparens, men användaren fortsätter ändå via
importgranskningen där värden valideras mot applikationens referensdata.

![AI-assisterat författande — råresultat](images/040-ai-raresultat.png)

### AI-assisterat författande — förhandsgranska krav i import

När kravkandidater skickas vidare öppnas den redigerbara importgranskningen. Här
är AI-resultatet omvandlat till samma granskningsyta som JSON-importen använder,
med kravrader och föreslagna normreferenser som separata flikar.

![AI-assisterat författande — förhandsgranska krav i import](images/041-ai-importgranskning.png)

### AI-assisterat författande — föreslagen normreferens

Föreslagna normreferenser visas innan importen körs. Ett olöst förslag sparas
inte automatiskt, men kan skapas eller länkas till en befintlig normreferens så
att kopplingen följer med kravet.

![AI-assisterat författande — föreslagen normreferens](images/042-ai-import-normforslag.png)

### AI-assisterat författande — skapa normreferens

När användaren väljer **"Skapa normreferens"** öppnas normbibliotekets formulär
med värden förifyllda från AI-resultatet. Användaren kan granska och justera
uppgifterna innan källan sparas.

![AI-assisterat författande — skapa normreferens](images/043-ai-import-normreferens-skapa.png)

### AI-assisterat författande — normreferens löst

När normreferensen har skapats markeras förslaget som **Löst**. Kravrader som
hänvisade till förslaget uppdateras så att den skapade normreferensen följer med
vid import.

![AI-assisterat författande — normreferens löst](images/044-ai-import-normreferens-lost.png)

### AI-assisterat författande — kravrad löst

Tillbaka i fliken **Krav** visas kravraden som hänvisade till den föreslagna
normreferensen utan varning. Den skapade normreferensen är nu kopplad till
kravet och följer med vid import.

![AI-assisterat författande — kravrad löst](images/045-ai-import-krav-normreferens-lost.png)

### AI-assisterat författande — redigera krav före import

Importgranskningen är redigerbar. I exemplet preciseras första kravkandidaten
innan import, så användaren kan korrigera AI-förslaget utan att gå tillbaka till
prompten.

![AI-assisterat författande — redigera krav före import](images/046-ai-import-redigera-krav.png)

### AI-assisterat författande — importkvitto

När **"Importera valda"** körs skapas de valda kandidaterna som nya utkast i
kravbiblioteket. Kvittot visar hur många rader som importerades och CSV-kvittot
innehåller de Krav-ID:n som skapades.

![AI-assisterat författande — importkvitto](images/047-ai-import-kvitto.png)

### AI-assisterat författande — importerade krav i kravbiblioteket

Efter importen visas de skapade kraven i kravbiblioteket. Krav-ID:n skapas av
applikationen med kravområdets prefix, till exempel `BET0001`, `BET0002`,
`BET0003`.

![AI-assisterat författande — importerade krav i kravbiblioteket](images/048-ai-import-resultat-kravbibliotek.png)

### Kravbiblioteksimport — välj mål och importfil

Klicka på **"Importera krav"** i kravbiblioteket, välj kravområde och klistra in
eller välj en JSON-fil. Exemplet använder importfilen `/tmp/krav-import.json`,
som innehåller DICOM-krav och en föreslagen normreferens.

![Kravbiblioteksimport — välj mål och importfil](images/049-import-kravbibliotek-fil.png)

### Kravbiblioteksimport — granska krav

Efter förhandsgranskning visas varje kravrad som ett valt importutkast. Rader
kan expanderas för att justera kravtext, acceptanskriterier, kategori, typ,
kvalitetsegenskap, prioritet, normreferenser, kravpaket och
verifieringsuppgifter innan importen körs.

![Kravbiblioteksimport — granska krav](images/050-import-kravbibliotek-granskning.png)

### Föreslagen normreferens

Importfilen kan innehålla **föreslagna normreferenser** för källor som ännu inte
finns i normbiblioteket. Förslaget kopplas till de kravrader som hänvisar till
samma nyckel, men sparas inte automatiskt.

![Föreslagen normreferens](images/051-import-normforslag.png)

### Skapa normreferens från importförslag

Knappen **"Skapa normreferens"** öppnar samma formulär som normbiblioteket
använder. Fälten fylls i från importförslaget, så användaren kan kontrollera och
spara källan innan kraven importeras.

![Skapa normreferens från importförslag](images/052-import-normreferens-skapa.png)

### Normreferens löst

När normreferensen har skapats markeras förslaget som **Löst** och importens
kravrader uppdateras så att den nya normreferensen följer med när raderna
importeras.

![Normreferens löst](images/053-import-normreferens-lost.png)

### Kravbiblioteksimport — importerade rader

När **"Importera valda"** körs skapas valda rader som nya utkast i
kravbiblioteket. Kvittonotisen visar hur många rader som skapades och
CSV-kvittot kan laddas ned vid behov.

![Kravbiblioteksimport — importerade rader](images/054-import-kravbibliotek-kvitto.png)

### Kravunderlagsimport — importfil

I ett kravunderlag öppnar du **"Fler åtgärder"** och väljer **"Importera unika
krav"**. Importen använder samma importfilformat, men målet är det aktuella
kravunderlaget. Därför väljs inget kravområde i dialogen.

![Kravunderlagsimport — importfil](images/055-import-kravunderlag-fil.png)

### Kravunderlagsimport — granska unika krav

Kravunderlagsimporten skapar **unika krav** som bara finns i detta kravunderlag.
Kravpaket används inte för lokala krav, medan normreferenser, prioritet,
verifierbarhet och behovsreferens kan granskas per rad.

![Kravunderlagsimport — granska unika krav](images/056-import-kravunderlag-granskning.png)

### Kravunderlagsimport — importerade unika krav

När importen körs skapas valda rader som kravunderlagslokala krav. Raderna tas
bort från granskningen efter lyckad import, och kvittot visar hur många unika
krav som skapades i kravunderlaget.

![Kravunderlagsimport — importerade unika krav](images/057-import-kravunderlag-kvitto.png)

### Importerade unika krav i kravunderlag

Efter att dialogen stängs uppdateras kravunderlaget. De importerade kraven
hanteras som unika krav i underlaget och kan senare granskas, följas upp eller
lyftas till kravbiblioteket vid behov.

![Importerade unika krav i kravunderlag](images/058-import-kravunderlag-resultat.png)

## Låt en extern AI ta fram krav

Du kan låta en extern AI-assistent ta fram kravkandidater och sedan importera
svaret. Stegguiden **"Låt en extern AI ta fram krav"** finns i importdialogen,
både när du importerar krav till kravbiblioteket och när du importerar unika
krav till ett kravunderlag. AI-anropsmallen ger AI-assistenten samma regler som
det inbyggda AI-assisterade författandet. Kravhantering validerar svaret när du
lägger in det, och du granskar kraven innan något sparas.

Använd bara en AI-assistent som din organisation har godkänt för informationen i
behovet och i referensdatan.

### Stegguiden i importdialogen

Välj **"Importera krav"** i kravbiblioteket, eller **"Fler åtgärder"** och
**"Importera unika krav"** i ett kravunderlag. Stegguiden har tre steg:

1. **Hämta två filer.** Välj **"AI-anropsmall"** och **"Referensdatafil"**.
   Filnamnet står under varje knapp, till exempel
   `kravimport-ai-anropsmall-kravbibliotek.md` och
   `kravimport-referensdata-kravbibliotek.json`. För ett kravunderlag slutar
   referensdatafilens namn med kravunderlagets id.
2. **Fråga AI-assistenten.** Skriv behovet i chatten hos din AI-assistent,
   klistra in hela AI-anropsmallen och bifoga referensdatafilen eller lägg till
   den som kontext. Mallen har inga platshållare, så du ändrar ingenting i den.
   Skriv hur många krav du vill ha om du vill styra antalet; annars föreslår
   AI-assistenten 8 krav.
3. **Lägg in svaret här.** Spara JSON-svaret som fil och släpp den i fältet,
   eller klistra in svaret. Om svaret har förklarande text och ett enda kodblock
   tar dialogen ut JSON ur kodblocket och lämnar texten i fältet orörd. Välj
   sedan **"Förhandsgranska krav"** och granska kraven som vid annan import.

Filerna följer gränssnittets språk. Om behovet eller referensdatafilen saknas,
eller om filen hör till en annan destinationstyp eller schemaversion, svarar
AI-assistenten kort utan JSON och förklarar vad som saknas.

![Stegguiden i importdialogen](images/059-extern-ai-stegguide.png)

### Referensdatafilen och när du behöver en ny

Referensdatafilen är en ögonblicksbild av importens referensdata för
destinationen: kategorier, kravtyper med kvalitetsegenskaper, prioriteter,
normreferenser och kravpaket. För ett kravunderlag innehåller filen också
kravunderlagets behovsreferenser. AI-assistenten använder referensdatan för att
välja befintliga värden i stället för att gissa.

Filen speglar destinationen när du hämtar den. Hämta en ny referensdatafil om
normreferenser eller kravpaket har ändrats, och för ett kravunderlag även om
behovsreferenserna har ändrats. En referensdatafil för ett kravunderlag gäller
bara det kravunderlaget. Om Kravhantering får ett nytt importformat hämtar du
både mallen och referensdatafilen igen, eftersom de ska ha samma
`schemaVersion`.

### Om svaret inte kan läsas in — reparationsprompten

Dialogen kontrollerar svaret innan granskningen laddas och visar vad som är fel
under fältet:

- **Ingen JSON:** läs AI-assistentens svar. Behovet eller referensdatafilen kan
  saknas.
- **Avkortat svar:** be om färre krav per förfrågan.
- **Flera kodblock:** klistra in bara JSON eller ett svar med ett enda kodblock.
- **Syntaxfel, fel `schemaVersion` eller schemafel:** dialogen visar felen med
  JSON-sökväg, högst 20 åt gången, och knappen **"Kopiera reparationsprompt"**.

Klistra in reparationsprompten i samma samtal med AI-assistenten och lägg in det
nya svaret i fältet. Prompten innehåller reparationsreglerna och felen, men
ingen JSON och inget schema, eftersom AI-assistenten redan har dem i samtalet.
Öppna **"Förhandsvisa reparationsprompt"** om du vill läsa texten innan du
kopierar den. Fel och varningar på enskilda rader i granskningen rättar du i
granskningen som vid annan import.

### Egen prompt eller validering

Den infällda sektionen **"Egen prompt eller validering"** under stegguiden är
stängd från början. Där finns **"Ladda ner schema"** och **"Ladda ner
importinstruktion"**. Filerna innehåller bara formatregler och referensdata,
inte AI-anropsmallens roll, regelordning, kontroller eller AI-instruktion.
Använd dem när du skriver hela prompten själv, till exempel för en egen agent,
eller när du validerar importfiler i ett eget verktyg. Kravhantering validerar
filen vid import på samma sätt oavsett hur den har tagits fram.

### Fortsätt från AI-assisterat författande

I AI-assisterat författande öppnar **"Så byggs AI-anropet"** en förklaring av
det inbyggda AI-anropet. Sista sektionen, **"Fortsätt i en extern
AI-assistent"**, har samma två knappar och filnamn som stegguidens första steg,
för samma destination och språk. Lägg sedan in svaret i importdialogen.

### Tips för olika AI-assistenter

- **Microsoft 365 Copilot Chat:** skriv behovet, klistra in hela AI-anropsmallen
  i samma meddelande och bifoga referensdatafilen. Om AI-assistenten svarar att
  referensdatafilen saknas, bifoga den igen i samma samtal.
- **GitHub Copilot Chat i Visual Studio Code:** spara båda filerna i arbetsytan
  och lägg till dem som kontext i chatten, till exempel genom att dra filerna
  till chatten. Skriv sedan behovet. Be gärna AI-assistenten spara JSON-svaret
  som fil, så att du kan släppa filen i importdialogen.
- **ChatGPT:** använd bara i undantagsfall och bara om din organisation tillåter
  det för informationen. Flödet är detsamma: klistra in mallen och bifoga
  referensdatafilen.

Om du ofta tar fram krav kan du spara mallens regeldel i beständiga
instruktioner, till exempel i fältet Instructions för en Microsoft 365-agent,
som rymmer högst 8 000 tecken. Regeldelen är mallen utan avsnittet "JSON Schema
för kravimport", alltså utan schemarubriken, texten om utdatakontraktet och
`json`-kodblocket. Den är cirka 5 800–7 700 tecken beroende på språk och
destination. Hämta schemat med **"Ladda ner schema"** och lägg till det som
kunskapskälla eller bifoga det i samtalet. Bifoga referensdatafilen i varje
samtal. Byt ut instruktionerna när Kravhantering får ett nytt importformat.

## Förbättringsförslag

### Förbättringsförslag — tom sektion

Längst ned i inline-detaljvyn finns sektionen **Förbättringsförslag**. En
kravunderlagsansvarig (upphandling, projekt, förvaltning) kan lämna ett förslag
på förbättring av kravet. Klicka på **"+ Registrera förslag"** för att öppna
formuläret.

![Förbättringsförslag — tom sektion](images/065-forslag-sektion-tom.png)

### Formulär för förbättringsförslag

Formuläret öppnas som en modal dialog. Ange förbättringsidén i textfältet.
**Registrerat av** visar den inloggade användaren automatiskt. Klicka på
**"Spara"** för att registrera förslaget.

![Formulär för förbättringsförslag](images/066-forslagsformular-tomt.png)

### Förbättringsförslag ifyllt

Förslagstexten beskriver en konkret förbättringsidé. Knappen **"Spara"**
aktiveras när innehållsfältet har text.

![Förbättringsförslag ifyllt](images/067-forslagsformular-ifyllt.png)

### Förbättringsförslag registrerat

Det registrerade förslaget visas i sektionen med sin arbetsflödesstatus:
**Utkast → Granskning begärd → Granskad**. Förslaget kan redigeras och skickas
för granskning via knappen **"Granskning ↗"**.

![Förbättringsförslag registrerat](images/068-forslag-registrerat.png)

### Flera förbättringsförslag

Ett krav kan ha flera förbättringsförslag från olika intressenter. Varje förslag
hanteras individuellt genom sitt eget arbetsflöde. Listan ger en samlad bild av
alla inkomna synpunkter på kravet.

![Flera förbättringsförslag](images/069-forslag-flera.png)

## Administrationscenter

### Admin — Modellverifiering

Öppna **Inställningar > AI** och välj **Lägg till modell** på en AI-anslutning.
Panelen **Modellverifiering** visar grundkontroller, förmågor och kompatibilitet
med alla tre körprofiler redan från start. På bred skärm ligger panelen till
höger om fälten; på smal skärm ligger den under dem.

Ange modelluppgifterna och välj **Verifiera** med Play-ikon i panelens
rubrikrad. Raderna uppdateras på plats med **Väntar**, **Verifierar** och
kontrollens utfall. Körprofiler börjar med **Okänd kompatibilitet** och visar
**Kompatibel**, **Inte kompatibel** eller **Kunde inte avgöras** först när ett
resultat finns. En ej kontrollerad profil förblir okänd. Felorsaker, tekniska
koder och saknade förmågor visas vid respektive rad. Kompatibiliteten gäller
modellens användning med profilen och är separat från profilens huvudstatus.

**Avbryt verifiering** med Square-ikon stoppar körningen. Vid avbrott eller
anslutningsfel bevaras slutförda kontroller, men modellrevisionen kan inte
sparas. Välj **Verifiera igen** för ett nytt försök. Slutsammanfattningen anger
om resultatet är sparbart. Välj sedan **Spara modellrevision** bredvid
**Avbryt** under formuläret; verifieringen sparar inte automatiskt.

Ett färdigt, sparbart resultat finns under **Väntande verifieringar** på
anslutningen även när du stänger formuläret. En annan behörig administratör kan
öppna det och spara modellrevisionen. Panelen visar resultat och återstående
giltighetstid direkt; öppning förlänger inte tiden. När tiden går ut spärras
sparandet och slutsammanfattningen visar att ny verifiering krävs. **Kassera
verifiering** kräver bekräftelse och tar bort försöket för alla administratörer.
Tekniska redigeringar i formuläret bevarar det delade originalförsöket.

Namn och beskrivning kan ändras utan ny verifiering. Ändrat tekniskt modell-id,
extern modellversion eller resonemangsnivå återställer startstatusarna och
kräver ny verifiering. Panelen finns kvar hela tiden.

### Admin — Kolumnhantering

Fliken **Kolumner** konfigurerar kravbibliotekets standardkolumner och deras
ordning. Sparad ordning och synlighet behålls efter uppgraderingar. Nya kolumner
läggs sist i sin levererade ordning och med sin levererade synlighet. Krav-ID
och Kravtext är alltid synliga. Användarnas egna kolumnval behålls tills de
återställer standardvyn. Utan sparade administratörsinställningar används
programmets standardvy.

![Admin — Kolumnhantering](images/070-admin-kolumner.png)

### Admin — Taxonomi

Fliken **Taxonomi** innehåller länkar till klassningar som används för
filtrering, rapportering och AI-stöd: kravområden, kategorier, typer,
prioritetsskala, kvalitetsegenskaper, styrningsobjektstyper och
genomförandeformer. Normreferenser hanteras i Normbibliotek under
Kravbiblioteksförvaltning.

![Admin — Taxonomi](images/071-admin-taxonomi.png)

### Admin — Statusar och arbetsflöden

Fliken **Statusar och arbetsflöden** samlar statuskataloger för kravversioner,
kravunderlagets livscykel och användningsstatusar i kravunderlag. Taxonomi och
statusar hålls isär så att klassningar inte blandas ihop med livscykel- och
användningslägen.

![Admin — Statusar och arbetsflöden](images/072-admin-statusar-arbetsfloden.png)

## Taxonomi och statusar

### Kravområden

Kravområden organiserar krav efter organisatorisk domän. Varje kravområde har en
kravområdesansvarig, ett prefix som används i krav-ID (t.ex. "SÄK" ger ID:n som
"SÄK0001") och en beskrivning.

![Kravområden](images/073-kravomraden.png)

### Kategorier

Kategorier klassificerar kravets perspektiv, till exempel verksamhetskrav,
IT-krav och leverantörskrav. I administrationscentret visas kategorierna som en
skrivskyddad taxonomilista.

![Kategorier](images/074-kategorier.png)

### Kravversionsstatusar

Kravversionsstatusar definierar kravversionens livscykelsteg. De fyra
systemstyrda kravversionsstatusarna (Utkast, Granskning, Publicerad, Arkiverad)
kan inte tas bort eller byta namn — de utgör ryggraden i arbetsflödet. Övriga
kravversionsstatusar kan anpassas.

![Kravversionsstatusar](images/075-kravversionsstatusar.png)

### Prioritetsskala

Prioritetsskalan klassificerar hur viktigt, angeläget eller kritiskt ett krav
är. Varje nivå har en P-kod, ett namn, en beskrivning, bedömningsgrunder och en
färg för visuell identifiering i kravbiblioteket och detaljvyer. När en
prioritetsfärg redigeras visar formuläret samma märke sida vid sida i ljust och
mörkt tema tillsammans med kontrastresultatet. Kontrollera både läsbarhet och
att prioriteterna går att skilja åt i de två förhandsvisningarna innan du
sparar.

![Prioritetsskala](images/076-prioritetsnivaer.png)

### Kravtyper

Kravtyper kategoriserar kravets karaktär (t.ex. funktionellt, icke-funktionellt,
säkerhetskrav). Typer används för filtrering, rapportering och för att
säkerställa rätt kvalitetsegenskaper kopplas till kravet.

![Kravtyper](images/077-kravtyper.png)

### Kvalitetsegenskaper

Kvalitetsegenskaper är ett hierarkiskt taxonomi som beskriver icke-funktionella
krav (t.ex. tillgänglighet, prestanda, säkerhet). Egenskaperna kopplas till krav
för att säkerställa täckning av kvalitetskraven.

![Kvalitetsegenskaper](images/078-kvalitetsegenskaper.png)

### Normbibliotek

Normbiblioteket samlar normreferenser till externa standarder och regelverk
(t.ex. ISO-standarder, GDPR). Krav kan referera till en eller flera
normreferenser för att tydliggöra vilka regelverk de härstammar från.

![Normbibliotek](images/079-normreferenser.png)

## Rapporter

Systemet erbjuder flera servergenererade PDF-rapporter för granskning,
spårbarhet och beslutsunderlag. Nedan listas de tillgängliga rapporterna.

### Historikrapport

Visar tidslinjen för alla ändringar av ett enskilt krav. Rapporten listar varje
version i omvänd kronologisk ordning med status, författare, tidsstämplar och
utdrag ur kravtexten. Den publicerade versionen (om den finns) visas överst,
följd av opublicerade versioner markerade som utkast eller granskning.

**Åtkomst:** Rapportmenyn i kravdetaljvyn (alla kravversionsstatusar).

**Rutt:** `/requirements/reports/pdf/history/[id]`

### Granskningsrapport

Jämför en version i **Granskning** med den senast publicerade eller arkiverade
versionen. Rapporten visar ord-för-ord-skillnader i kravtext och
acceptanskriterier samt förändringar i metadata (kategori, typ,
kvalitetsegenskaper, prioritet, normreferenser, kravpaket m.m.). Om ingen
publicerad/arkiverad version finns noteras detta.

**Åtkomst:** Rapportmenyn i kravdetaljvyn (visas enbart när kravet är i status
*Granskning*).

**Rutt:** `/requirements/reports/pdf/review/[id]`

### Kombinerad granskningsrapport

En samlad rapport för flera krav som har status *Granskning*. Rapporten
genereras genom att markera flera krav i kravbiblioteket. Den innehåller en
innehållsförteckning med sidnummer, grupperad efter rapporttyp
(arkiveringsförfrågningar först, sedan granskningsrapporter). Varje krav börjar
på en ny sida.

**Åtkomst:** Rapportmenyn i kravbiblioteket när minst ett markerat krav har
status *Granskning*.

**Rutt:** `/requirements/reports/pdf/review-combined?ids=...`

### Kravlista

Genererar de krav som för närvarande visas i kravbiblioteket som en formaterad
tabell med Krav-ID, kravtext (trunkerad), kravområde och status. Rubriken visar
antal krav och tidsstämpel. Rapporten följer kravbibliotekets aktuella
filtrering, sortering och visade kravversioner, till exempel när listan visar
både `Publicerad` och `Granskning`.

**Åtkomst:** Rapportknappen i kravbibliotekets verktygsfält (alltid
tillgänglig).

**Rutt:** `/requirements/reports/pdf/list?sortBy=...&sortDirection=...`

### Kravunderlagsrapporter

Genererar hela kravunderlaget med den rapportprofil som passar underlagets
livscykelstatus. `Kravbilaga för upphandling` visas för upphandling,
`Genomföranderapport` för införande och utveckling, och `Förvaltningsrapport`
för förvaltning. Alla profiler sorterar kraven på Krav-ID och använder den
kravversion som är kopplad till kravunderlaget.

**Åtkomst:** Rapportknappen i kravunderlagsdetaljvyns verktygsfält när
underlaget har en livscykelstatus med rapportprofil.

**Rutt:** `/specifications/[specificationId]/reports/pdf/[profile]`

### Förbättringsförslagshistorik

Listar alla förbättringsförslag grupperade per kravversion i fallande
versionsordning. Varje förslag visar status, innehåll, författare, datum och
eventuella beslutsmotiveringar. Statusfärger: *Utkast* (blå), *Granskning
begärd* (gul), *Beslutad* (grön), *Avvisad* (röd).

**Åtkomst:** Rapportmenyn i kravdetaljvyn eller underlagskravdetaljvyn.

**Rutt:** `/requirements/reports/pdf/suggestion-history/[id]`

### Rapportgenerering från kravbiblioteket

Rapportmenyn i kravbiblioteket innehåller **Kravlista**, som följer aktuell
filtrering och sortering. När markerade krav omfattar status **Granskning**
visar samma rapportmeny även **Kombinerad granskningsrapport** med antal
markerade krav.

![Rapportgenerering från kravbiblioteket](images/086-rapporter-kravbibliotek.png)

### Rapporter från kravdetaljsidan

Från kravdetaljsidan kan du öppna rapportmenyn för att generera
**Historikrapport** och **Förbättringsförslagshistorik** som PDF. För krav i
status **Granskning** visas även **Granskningsrapport**.

![Rapporter från kravdetaljsidan](images/087-rapporter-kravdetalj.png)

## Dataskydd

### Granska personuppgifter före radering

Som dataskyddshandläggare öppnar du **Admin Center > Dataskydd** och söker med
exakt HSA-id. Ange ersättningsperson vid byte av ansvar och välj
**Förhandsgranska**. Granska poster och välj åtgärder. Ändrar du en åtgärd eller
någon ersättningsuppgift måste du välja **Förhandsgranska** igen innan **Kör
radering** blir tillgänglig. Giltiga åtgärdsval behålls.

Bekräftelsen gäller de granskade posterna och berörda värdena. Samma antal och
namn räcker inte om posterna har bytts ut. Vid inaktuell granskning avvisas hela
begäran utan radering. Uppdatera och granska igen. Antalen beskriver
förhandsgranskningens förekomster, inte fysiskt raderade databasrader. Export är
en separat åtgärd och godkänner inte radering.

Om resultatet inte kan bekräftas eller svaret försvinner, kontrollera sparade
uppgifter och åtgärdsloggen innan du upprepar åtgärden. Vänta tills pågående
exporter eller rapporter är klara innan du uppdaterar förhandsgranskning för
deras kvotuppgifter.

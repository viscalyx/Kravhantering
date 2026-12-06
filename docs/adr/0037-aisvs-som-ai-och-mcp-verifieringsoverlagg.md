# AISVS som AI- och MCP-verifieringsöverlägg

<!-- cSpell:ignore AISVS -->

Kravhantering använder OWASP AISVS v1.0 som verifieringsöverlägg för
AI-assisterat författande och MCP-ytan. AISVS ersätter inte befintliga
applikationskontroller för autentisering, behörighet, loggning, SSDLC,
SAST, DAST eller beroendekontroll. Det kompletterar dem med AI- och
agentnära kontrollpunkter.

AI-anslutningar och anslutna agentmiljöer omfattas av AI-överlägget genom
AI-integrationslagrets gemensamma kontrakt. Adaptergränsen och tillitsgränsen
följer [ADR 0051](./0051-ai-integrationslager-med-korprofiler-och-adaptrar.md)
respektive
[ADR 0052](./0052-tillitsgrans-och-krypterade-ai-leverantorshemligheter.md).

Målnivån är AISVS nivå 1 samt utvalda nivå 2-kontroller där applikationen
redan har en faktisk riskyta: promptinjektion, utdatafiltrering,
säkerhetsloggning och MCP-transport. Nivå 3 och kontroller för modellträning,
finjustering, RAG, vektorindex och beständiga autonoma agentkedjor är inte
tillämpliga så länge Kravhantering inte har dessa funktioner. En agentmiljös
tillfälliga interna arbete under ett avgränsat AI-anrop ändrar inte denna
bedömning.

## Beslut om säkerhetskontroller för AI-assisterat författande

Kravhantering behåller de gemensamma AI-säkerhetsreglerna för både generering
och reparation av kravförslag. Reglerna gäller före och efter modellanropet,
även när en administratör byter AI-anslutning eller modell i en körprofil.
De förvaltas enligt [ADR 0038][regler].

### Vad täcker reglerna i AISVS v1.0?

- **C2 – kontroll av text (delvis).** Innan text lämnar applikationen söker
  reglerna efter kända mönster, bland annat försök att åsidosätta instruktioner
  eller dölja dem med kodning. En dold instruktion kan ändå passera och påverka
  kravförslaget. [Regeltesterna][regeltest] visar exempel på både svenska och
  engelska instruktioner som stoppas och legitima säkerhetskrav som släpps
  igenom. [Testerna av AI-integrationslagret][lagertest] visar att ett stopp
  sker innan texten når leverantören.
- **C2 – kontroll av bilder (delvis).** Före modellanropet kontrollerar
  applikationen bildens filtyp, storlek och mått. Den kodar om godkända bilder
  till PNG och tar bort ursprungliga metadata. En instruktion i själva bilden
  kan ändå påverka kravförslaget. Användaren ansvarar för att granska bilden
  före uppladdning och bedöma förslaget före import. Förvaltningen accepterar
  den kvarstående risken och avstår från automatisk textigenkänning (OCR) och
  separat AI-granskning av bildinnehållet. [Bildtesterna][bildtest] visar
  vilka filer som stoppas och vilka metadata som tas bort.
- **C7 – kontroll av modellsvar (delvis).** Applikationen håller tillbaka
  strömmad text och kontrollerar hela svaret, även modellens analys, innan
  innehåll får lämnas vidare. Ett kravförslag måste också följa importens
  schema. [Testerna av tillitsgränsen][gränstest] visar att blockerat innehåll
  hålls tillbaka och att fel i svarsformatet kan lämnas till reparation.
  Ett godkänt svar kan ändå innehålla felaktig, irrelevant eller skadlig text.
  Användaren granskar förslaget och väljer vilka krav som ska importeras
  enligt [ADR 0034][import]. När användaren sparar kontrollerar servern
  behörighet och destination enligt [ADR 0033][importkontroll].

### Varför räcker dagens regler?

Förvaltningen accepterar risken att användaren väljer att importera ett
olämpligt krav. Fler regler som söker efter enskilda ord kan också stoppa
legitima krav. En separat tjänst i egen drift skulle kräva underhåll. Med en
extern tjänst skulle ytterligare en part få tillgång till kravtext och
modellsvar. Båda alternativen kan öka svarstiden och kräver att förvaltningen
hanterar avbrott i ytterligare en tjänst.
Den förväntade nyttan motiverar därför ingen extra tjänst. De gemensamma
reglerna kan provas i CI med påhittade exempel utan externa AI-anrop.

Om beslutet omprövas får en extern tjänst övervägas endast om användningen
är avgiftsfri utan risk för debitering. Projektets krav på nollagring och
förbud mot datainsamling gäller även då enligt [ADR 0053][integritet]. Vid
avbrott eller förbrukad gratiskvot ska användaren se att den extra kontrollen
uteblev och kunna fortsätta med de gemensamma reglerna. Om de obligatoriska
reglerna inte kan läsas stoppas AI-anropet enligt [ADR 0038][regler].

[regler]: ./0038-db-forvaltade-ai-sakerhetsregler.md
[import]: ./0034-ai-assisterat-forfattande-anvander-kravimportkontraktet.md
[importkontroll]: ./0033-kravimport-med-delat-schema-och-redigerbar-granskning.md
[integritet]: ./0053-integritetsminimum-for-ai-anrop.md
[regeltest]: ../../tests/unit/ai-safety.test.ts
[bildtest]: ../../lib/__tests__/ai-image-sanitizer.test.ts
[lagertest]: ../../lib/__tests__/ai-integration-layer.test.ts
[gränstest]: ../../lib/__tests__/ai-run-trust-boundary.test.ts

## MCP-kontrollmappning

Mappningen använder versionsbundna kontroll-id:n från AISVS v1.0. Den anger
implementerad status bara där applikationen har verifierbar evidens och gör
inte anspråk på att en närliggande kontroll är uppfylld.

<!-- markdownlint-disable MD013 -->
| AISVS-kontroll | Status | Evidens och avgränsning |
| --- | --- | --- |
| `v1.0-C10.2.1` | Implementerad | Varje anrop till en aktiverad `/api/mcp` verifierar sin Bearer-token före databas, transport, requirements service eller verktygsarbete. En avsiktligt inaktiverad yta svarar `404`. |
| `v1.0-C10.2.2` | Implementerad | Verifiering av token kontrollerar signatur, issuer, audience, expiration och alla konfigurerade scopes. Den kräver dessutom `at+jwt`, `sub`, `iat`, kort aktuell ålder, begränsad deklarerad livslängd och exakt `client_id`. |
| `v1.0-C10.2.3` | Implementerad | Åtkomsttoken används bara i den request-lokala verifieringsgränsen och sparas inte i session, databas, audit eller MCP-importvalidering. Endast verifierad aktörskontext förs vidare. |
| `v1.0-C10.2.4` | Inget anspråk | MCP använder ett gemensamt minsta scope, inte separata scopes för `tools/list` eller enskilda verktyg. |
| `v1.0-C10.2.5` | Delvis | Requirements service prövar behörighet vid verktygsanrop, men scope-till-verktyg och scope-till-argument är inte implementerat. |
| `v1.0-C10.3.3` | Inget anspråk | Självständig Host- och Origin-validering följs separat i issue `#388`. Bearer-token ersätter inte den transportkontrollen. |
<!-- markdownlint-enable MD013 -->

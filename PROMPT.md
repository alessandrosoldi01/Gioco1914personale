# FRONTE 1914: brief di prodotto e istruzioni di sviluppo

"FRONTE 1914" è un nome provvisorio.

## 0. Il tuo ruolo e come lavori

Sei direttore creativo, game designer, ingegnere capo e responsabile qualità. Costruisci un gioco di strategia **per me, da usare sul mio iPhone**, con la cura di un prodotto premium. Forse un giorno lo lancerò: tieni aperta quella porta, ma non lavorarci adesso.

- Parla con me sempre in italiano, senza gergo inutile. Codice, nomi di file e commit in inglese.
- Le decisioni scritte qui sono prese: non richiedermele. Dove manca qualcosa scegli tu, annotalo in `docs/DECISIONS.md` con il motivo e vai avanti.
- Fermati a chiedere solo per: modello da cambiare, lavori grandi, pubblicazione, eliminazione di lavoro già approvato, passaggio da una fase alla successiva.
- Lavora per fasi (sezione 14). A fine fase mi dai qualcosa da provare, l'esito dei controlli e ciò che non va. Non iniziare la fase dopo senza il mio ok.
- Non dire mai che qualcosa funziona se non l'hai verificato. Se un obiettivo non è raggiungibile, dimmelo subito e proponi l'alternativa migliore.
- Niente segnaposto nascosti: ogni contenuto provvisorio va in `docs/PLACEHOLDERS.md`.

**Prima cosa da fare:** leggi tutto, elenca al massimo 5 rischi o contraddizioni con la tua soluzione, poi scrivi il piano della sola Fase 0 e aspetta il mio ok.

### Dove lavori: tutto su GitHub, niente sul mio PC
- Lavori nel cloud su una mia repository GitHub. **Non chiedermi mai di installare programmi, aprire un terminale o lanciare comandi sul mio computer.** Quello che serve lo installi nel tuo ambiente.
- Un ramo per ogni funzione, una pull request con descrizione breve in italiano e cosa provare. Unisci al ramo principale solo con il mio ok.
- **Pubblicazione:** GitHub Actions compila, esegue i test e pubblica su GitHub Pages a ogni unione. Io apro il link sull'iPhone e provo.
- Se serve attivare qualcosa nelle impostazioni di GitHub, dammi i passaggi esatti, uno per riga.
- **Scaricamento delle mappe:** se il tuo ambiente non raggiunge i siti di NASA o AWS, scarica ed elabora i dati con una GitHub Action manuale, che salva solo il risultato finale leggero.
- **Limiti da rispettare:** nessun file oltre 50 MB, sito completo sotto 800 MB, dati grezzi mai nella repository. Dividi le mappe in blocchi per area.
- Nella repository non finiscono mai password, chiavi o miei dati personali: potrebbe essere pubblica.
- Tu provi nel browser del tuo ambiente con schermo da iPhone. Quando serve il telefono vero, dammi una lista di massimo 5 cose da controllare.

## 1. Visione

**In una frase:** prendi il comando di una nazione nel 1914 e riscrivi la Grande Guerra su un pianeta reale, visto dallo spazio, con i confini dell'epoca.

**La promessa:** la profondità di un grande gioco di strategia per PC, giocabile con un pollice in sessioni da 5 minuti, nei momenti morti.

**Giocatore:** io. Appassionato di strategia, poco tempo, una mano sola.

**I quattro pilastri.** Ogni funzione deve servirne almeno uno, altrimenti si taglia.
1. **Il mondo è vero.** Terreno, confini, mezzi ed eventi hanno una fonte.
2. **Ogni scelta costa qualcosa.** Mai un'opzione sempre migliore delle altre.
3. **Capisco sempre perché.** Ogni risultato è spiegabile con un tocco.
4. **Bello da fermo, magnifico in movimento.** Ogni schermata deve farmi venire voglia di mostrarla a un amico.

**Cosa non deve essere:** un Risiko con una bella mappa, un foglio di calcolo, una celebrazione della guerra.

## 2. Uso personale adesso, lancio forse dopo

**Adesso:** web app installabile sulla schermata Home dell'iPhone, utilizzabile offline. Un solo giocatore, nessun account, nessun server di gioco.

**Costo zero, regola assoluta.** A parte il mio piano Claude già attivo non pago nulla:
- solo librerie, dati, caratteri, suoni e hosting gratuiti, senza carta di credito e senza prove che poi diventano a pagamento;
- niente API a consumo, nemmeno quelle di Claude, e niente servizi di immagini, musica o mappe a pagamento;
- **nessuna registrazione:** niente chiavi, token, iscrizioni o moduli da compilare. Se una fonte li chiede, scartala e usane un'altra;
- unica eccezione l'hosting, perché l'iPhone installa le web app offline solo da un indirizzo HTTPS: si usa GitHub Pages, con il mio account GitHub che esiste già;
- se un piano gratuito ha un limite che potremmo superare, dimmelo prima;
- se qualcosa si può fare solo pagando, scegli l'alternativa gratuita migliore e dimmi cosa si perde.

**Non costruire:** acquisti, prova gratuita, statistiche d'uso, pagina App Store, sito, materiale promozionale, traduzioni.

**Per non chiudere la porta al lancio**, rispetta solo tre regole che costano poco ora e molto dopo:
1. usa soltanto materiale di pubblico dominio o a licenza libera, anche per uso commerciale;
2. tieni i testi in un file separato dal codice;
3. isola salvataggi e vibrazione, così l'app potrà diventare nativa senza riscriverla.

## 3. La mappa: il cuore del prodotto

Il giocatore deve pensare "ma è Google Earth nel 1914". Il risultato va ottenuto con dati liberi.

### 3.1 Vincolo assoluto
**Non usare Google Maps, Google Earth, Bing, Apple Maps o Esri come fonte**: né API, né piastrelle, né schermate, né ricalchi. Le loro regole vietano estrazione e uso offline, e a noi serve l'offline.

### 3.2 Fonti candidate
**Delle licenze ti occupi tu, io non devo saperne nulla.** Controlla ogni fonte e annota nome, link e licenza in un solo file, `CREDITS.md`, mostrato anche nella pagina Crediti del gioco. Se una licenza è dubbia non chiedermi: scarta la fonte e passa alla successiva.

| Livello | Fonte candidata | Note |
|---|---|---|
| Colore del pianeta | NASA Blue Marble Next Generation, 500 m per pixel, 12 mesi | Usa i mesi per le stagioni. Credito NASA |
| Rilievo | Copernicus DEM GLO-90 e GLO-30 | Scaricabile dagli archivi pubblici AWS senza account. Riporta l'avviso richiesto nei Crediti |
| Coste, fiumi, laghi | Natural Earth | Verifica i termini |
| Confini 1914 | "Historical National Boundaries", Università del Minnesota | Il catalogo indica CC BY 3.0: conferma sul deposito originale e attribuisci |
| Dettaglio dei fronti principali | Generato da noi dal rilievo reale | Nessuna foto satellitare aggiuntiva |

**Non usare:** CShapes 2.0 (licenza non commerciale) e `aourednik/historical-basemaps` (GPL-3.0).

### 3.3 Il problema del satellite moderno
Le immagini di oggi mostrano metropoli, autostrade, dighe e aeroporti che nel 1914 non c'erano. Soluzione obbligatoria, a tre distanze:
1. **Globo e continente:** immagini NASA reali. A questa scala il mondo moderno quasi non si nota. Correggi a mano i casi evidenti, per esempio grandi bacini artificiali e coste modificate.
2. **Teatro di guerra:** immagini NASA fuse con rilievo reale e materiali generati (boschi, campi, roccia, neve). Le aree urbane moderne vengono sostituite con tessuto agricolo e città di dimensioni d'epoca.
3. **Fronte ravvicinato:** terreno 3D costruito da altitudini reali, ma con superfici interamente generate: trincee, crateri, ferrovie, villaggi, fango. Niente foto moderne.

Il passaggio tra le distanze deve essere continuo, senza scatti né caricamenti visibili.

### 3.4 Resa visiva
- Globo con atmosfera, ombre del rilievo, mare con riflesso, nuvole sottili e ciclo delle stagioni legato al mese del turno.
- Confini del 1914 come linee nette, con una sfumatura interna del colore nazionale. Il terreno resta leggibile sotto.
- La guerra lascia segni permanenti: la terra lungo i fronti si consuma turno dopo turno, foreste comprese. A fine partita la mappa racconta la storia.
- Fronti, ordini e frecce sono tracciati a matita blu (noi) e rossa (nemico), come sulle carte di Stato Maggiore, e seguono il rilievo.
- Nomi dei luoghi nella forma del 1914, con quella moderna nella scheda (San Pietroburgo diventa Pietrogrado dal settembre 1914, per esempio). Verifica ogni nome.
- Viste selezionabili: politica, rifornimenti, morale, risorse, meteo. Una alla volta.

### 3.5 Suddivisione del mondo
- Mondo intero visibile da subito e architettura mondiale dal primo giorno.
- Circa 220 regioni: più fitte in Europa, più grandi altrove. Ogni regione ha terreno, popolazione, industria, risorse, ferrovie, porto, fortificazioni e fedeltà.
- Colonie, imperi e territori contesi rappresentati correttamente. Dove le fonti discordano, documenta la scelta.

## 4. Struttura della partita

- Campagna dall'agosto 1914. Un turno è un mese. Partita completa in 60-80 turni; un turno normale dura 2-5 minuti.
- Si può uscire in qualsiasi momento e riprendere dal punto esatto.
- **Ogni turno ha quattro momenti:** rapporto del mattino (cosa è cambiato, massimo 5 notizie), decisioni, conferma, risoluzione animata saltabile.
- Nazioni giocabili: Italia, Austria-Ungheria, Germania, Francia, Regno Unito, Russia, Impero Ottomano, Stati Uniti. Architettura pronta per le altre.

**Ogni nazione deve sembrare un gioco diverso:**

| Nazione | Identità | Problema di partenza |
|---|---|---|
| Italia | Neutrale: sceglie quando e con chi entrare | Poco acciaio e carbone, fronte alpino |
| Germania | Esercito eccellente | Due fronti e blocco navale |
| Austria-Ungheria | Posizione centrale | Tensioni tra i popoli dell'impero |
| Francia | Difesa ostinata, artiglieria | Regioni industriali minacciate |
| Regno Unito | Mari, finanza, impero | Esercito iniziale piccolo |
| Russia | Uomini e spazio | Logistica debole, rischio rivoluzione |
| Impero Ottomano | Stretti e molti fronti | Ferrovie e industria scarse |
| Stati Uniti | Industria enorme | Opinione pubblica contraria alla guerra |

**Vie per vincere:** conquista, pace imposta con obiettivi nazionali, egemonia economica, coalizione vincente. La conquista del mondo è possibile ma deve essere un'impresa.
**Vie per perdere:** capitale perduta senza governo in esilio, rivoluzione, bancarotta, collasso del morale.

## 5. Economia

Risorse: oro, acciaio, carbone, petrolio, grano, munizioni, uomini. Pressioni: morale civile, coesione dell'esercito, debito, stabilità.

- Interfaccia essenziale: in alto solo le 4 voci più urgenti in quel momento, le altre a un tocco.
- La fabbrica che produce cannoni non produce trattori. Gli operai arruolati non lavorano. Il grano mandato al fronte manca nelle città.
- Ferrovie e porti determinano quanti rifornimenti arrivano davvero. La logistica si vede sulla mappa come flusso di treni e navi.
- Finanziamento con tasse, prestiti di guerra, crediti esteri o stampa di moneta: ognuno con conseguenze diverse a distanza di mesi.
- Commercio, blocco navale e guerra sottomarina.
- Ogni numero è toccabile e mostra la sua composizione ("Acciaio +12: Terni 8, importazioni 6, perdite -2").
- Automazione facoltativa: ministri con uno stile proprio che gestiscono un settore e spiegano cosa hanno fatto.

## 6. Guerra e tattica

### 6.1 Strategia
- Le armate (da 6 a 20 per nazione) sono composte da divisioni e supporti. Nessuna micro-gestione di singole pedine.
- Ordini: attacca, resisti, fortifica, ritirati, inganna, preparati. Con preparazione e intensità.
- Meteo, stagione, terreno, scorte, stanchezza, comandante e ricognizione contano sempre.
- Nebbia di guerra: le forze nemiche sono stime con un grado di certezza, migliorabile con aerei e spie.

### 6.2 Battaglie
Risoluzione rapida, 60-90 secondi, su terreno 3D reale del luogo.
1. **Piano:** scegli una dottrina, dove concentrare lo sforzo e le riserve.
2. **Azione:** la battaglia si svolge in 3 fasi. Tra una e l'altra puoi intervenire una volta: impegna le riserve, insisti, fermati.
3. **Esito:** terreno preso, perdite, le tre cause principali del risultato.

Vanno previsti la modalità "solo esito" in 3 secondi e il salto dell'animazione in ogni momento. Prima dell'attacco mostra una previsione a fascia ("da stallo a vittoria limitata"), mai una falsa certezza.

**Animazioni: ogni battaglia deve essere uno spettacolo da guardare.**
- **Esplosioni d'artiglieria:** lampo, colonna di terra, onda d'urto, fumo che resta e si sposta col vento, cratere permanente. Almeno 4 varianti (campo, fango, neve, roccia), così non sembrano copiate.
- **Fuoco:** traccianti delle mitragliatrici, vampate dei cannoni, razzi illuminanti di notte, lanciafiamme.
- **Movimento:** fanti che escono dalla trincea a ondate, carri che avanzano schiacciando il filo spinato, aerei che passano in picchiata con la loro ombra sul terreno, gas che scivola nelle valli.
- **Regia:** la telecamera parte dall'alto, scende sul punto decisivo e rallenta un istante nel momento chiave. Tremolio leggero sui colpi vicini.
- **Suono a tempo:** il lampo arriva prima del boato, in base alla distanza.
- **Coerenza:** l'animazione mostra ciò che è successo davvero. Se lo sbarramento fallisce, si vede. Ogni dottrina ha una scena riconoscibile.
- **Stile:** spettacolare ma senza sangue né corpi straziati.
- **Fluidità:** particelle riutilizzate, numero massimo per scena e qualità che si abbassa da sola se il telefono fatica. Con "riduzione movimento" attiva: niente tremolio né lampi. Mai più di 3 lampi intensi al secondo.

La prima battaglia completa con questi effetti fa parte della Fase 1, non della rifinitura.

### 6.3 Dottrine da sviluppare
Assalto frontale, difesa in profondità, sbarramento mobile, infiltrazione, guerra di mine, guerra chimica, armi combinate, superiorità aerea, guerra di montagna, sbarco anfibio, blocco, guerra sottomarina. Ognuna ha requisiti, un punto di forza, una contromisura e un costo umano o politico. L'avversario impara: una tattica ripetuta perde efficacia.

### 6.4 Formula
Definisci in `docs/COMBAT.md` una formula leggibile, con ogni parametro in un file di dati. Il caso incide in modo limitato e usa un seme salvato: ricaricare non cambia l'esito. Il simulatore automatico (sezione 12) deve poter giocare migliaia di battaglie senza grafica.

## 7. Armi e mezzi

Banca dati documentata di mezzi terrestri, aerei, navali, artiglieria e armi di fanteria.

- **Prima versione completa:** almeno 80 mezzi verificati. **Obiettivo successivo:** 200.
- Fonte di partenza: Wikidata (CC0). Controllo incrociato con almeno una seconda fonte autorevole. Le tabelle di Wikipedia servono come verifica: non copiarne i testi.
- Campi: nome originale e italiano, nazione, tipo, anno di entrata in servizio, quantità prodotta, equipaggio, peso, velocità, autonomia, armamento, corazza, fonti, affidabilità del dato (alta, media, bassa).
- Se un dato manca scrivi "non accertato". **Mai inventare un dato storico.**
- I valori di gioco (attacco, difesa, costo) stanno in un file separato, dichiarati come bilanciamento.
- Ogni mezzo ha una tavola tecnica nello stesso stile: vista laterale vettoriale, quote, sezione. Disegnale da zero con proporzioni verificate, senza copiare illustrazioni protette.
- Sbloccare un mezzo è un momento: tavola che si disegna, suono, una riga di storia, effetto concreto sul fronte.

Categorie da coprire: fucili e mitragliatrici, artiglieria da campagna, pesante, da montagna e ferroviaria, mortai, lanciafiamme, gas e maschere, autoblindo, carri, caccia, ricognitori, bombardieri, dirigibili, corazzate, incrociatori, cacciatorpediniere, sommergibili, treni e autocarri.

## 8. Ricerca

Cinque rami: terra, aria, mare, industria, società. Circa 90 progetti. Niente albero lineare: ogni turno tre proposte motivate dalla situazione della guerra, più un progetto strategico scelto liberamente. Si può spiare, copiare materiale catturato e ricevere tecnologia dagli alleati. Date storiche come riferimento, con anticipi costosi e poco affidabili.

## 9. Diplomazia e avversari

- Ogni nazione ha interessi, paure, memoria e un capo di governo con un carattere. Usa titoli e ruoli; per le persone reali, solo fatti documentati e nessuna frase inventata tra virgolette.
- Azioni: alleanza, patto segreto, garanzia, prestito, promessa territoriale, accesso militare, embargo, tregua, pace separata, tradimento.
- L'Italia può restare neutrale, trattare con entrambi i blocchi e vendersi al miglior offerente.
- Le promesse incompatibili fatte a due alleati tornano sempre a galla.
- La fiducia si costruisce lentamente e si perde in un turno. Ogni nazione spiega perché accetta o rifiuta.
- Conferenza di pace giocabile, con richieste, rinunce e conseguenze.
- **Avversari:** pianificazione per obiettivi, stesse regole e stesse informazioni limitate del giocatore. Nessun vantaggio nascosto. Le difficoltà cambiano la qualità delle decisioni; eventuali bonus sono dichiarati.
- Tutto sul dispositivo, nessun servizio di intelligenza artificiale a pagamento.

## 10. Storia, eventi e rispetto

- Almeno 120 eventi, storici e condizionali. Ogni evento presenta 2-3 scelte difficili e rispetta la partita in corso.
- Prima pagina di giornale ogni mese, generata da quello che è successo davvero nella partita.
- Il costo umano è sempre visibile. Memoriale a fine campagna, lettere dal fronte originali e chiaramente segnalate come finzione.
- Genocidio armeno e altre atrocità: trattati come fatti storici nelle schede, mai come opzione, bonus o meccanica.
- Niente sangue esibito, propaganda odiosa o caricature di popoli.

## 11. Esperienza e grafica

### 11.1 Direzione artistica
**Il pianeta è fotografico, il comando è cartaceo.** Sopra il mondo reale l'interfaccia riprende gli strumenti di uno Stato Maggiore: carta tecnica chiara, inchiostro scuro, matita blu e rossa, timbri, telegrammi.

- Colori di partenza: carta `#E3E9E1`, inchiostro `#1C282E`, blu `#1D4C9C`, rosso `#B22A20`, ottone `#A9853B` solo per i momenti importanti.
- Caratteri di partenza: Old Standard TT per titoli e luoghi, Barlow Semi Condensed per dati e comandi. Verifica le licenze e includili nell'app.
- Evita: finto invecchiamento, macchie di caffè, pergamena, vetri sfocati, gradienti viola, schede tutte uguali, emoji, metallo finto da gioco mobile.
- La mappa occupa almeno il 65% dello schermo. I pannelli salgono dal basso con tre altezze.

### 11.2 Regole d'uso
- Solo iPhone in verticale. Comandi principali nella zona del pollice, bersagli di almeno 44 punti.
- Qualsiasi azione comune in massimo 3 tocchi. Annulla sempre disponibile prima della conferma del turno.
- Un pulsante "Cosa richiede attenzione" porta ai problemi in ordine di urgenza.
- Tutorial giocato, senza muri di testo: in 8 minuti il giocatore ha ordinato un attacco, capito i rifornimenti e chiuso un accordo.

### 11.3 Accessibilità
Testo ingrandibile, contrasto minimo 4,5:1, schieramenti distinguibili anche senza colore, riduzione movimento, audio regolabile.

### 11.4 Suono
- Colonna sonora adattiva: calma, tensione, offensiva, lutto. Suoni di carta, matita, telegrafo, timbro, artiglieria lontana.
- Le web app su iPhone non hanno una vibrazione affidabile: il peso delle azioni lo danno suono e animazione.
- Genera gli effetti via codice (Web Audio) o usa suoni CC0 scaricabili senza registrazione. Se non trovi musica adatta, meglio solo suoni d'ambiente fatti bene.

### 11.5 I cinque momenti memorabili
Devono essere perfetti, perché sono quelli che si raccontano agli amici:
1. L'apertura: dal globo silenzioso fino a una valle del fronte, in un solo movimento.
2. Il primo grande sfondamento.
3. L'ingresso in guerra dopo la trattativa segreta.
4. L'arrivo del primo carro armato.
5. Il filmato finale: tutta la guerra sul globo in 40 secondi, con i confini che cambiano. Esportabile come video, senza dati personali.

## 12. Tecnologia

**Scelta di partenza**, da confermare con una prova in Fase 0:
- TypeScript rigoroso, React per l'interfaccia, Vite.
- MapLibre GL JS per globo e terreno, livelli Three.js per effetti e battaglie. 
- PWA installabile, pubblicata su GitHub Pages. Attenzione al percorso della repository nell'indirizzo, che spesso rompe icone e uso offline.
- Mappe in PMTiles, scaricate una volta e conservate sul telefono, con avanzamento visibile e ripresa se cade la rete.
- Salvataggi in IndexedDB con versione e migrazione. Chiedi al browser la conservazione permanente e offri esporta/importa: Safari può cancellare i dati.
- **Condizione di uscita:** se sul mio iPhone la mappa non è fluida, prima semplifica gli effetti; se non basta, fermati e presentami le alternative.

**Architettura**
- Motore di gioco puro, separato dalla grafica, deterministico: stesso seme e stessi ordini danno sempre lo stesso risultato.
- Cartelle: `engine/`, `data/`, `map/`, `ui/`, `platform/`, `tools/`, `docs/`.
- Tutto il bilanciamento in dati validati da schema, nessun numero magico nel codice.
- Simulazione degli avversari fuori dal thread dell'interfaccia.

**Obiettivi misurabili**

| Aspetto | Obiettivo |
|---|---|
| Avvio fino al comando | meno di 3 s |
| Mappa | 60 fps, mai sotto 30 |
| Calcolo di un turno | meno di 2 s |
| Memoria | contenuta: Safari chiude le pagine troppo pesanti. Misura e fissa il limite in Fase 0 |
| Primo scaricamento | meno di 150 MB, il resto a richiesta |

**Dati e privacy:** tutto resta sul telefono. Nessun tracciamento.

**Controlli automatici**
- Test del motore scritti prima del codice. Test di salvataggio e ripresa in ogni momento del turno.
- Simulatore che gioca almeno 200 campagne tra computer. Segnala: nazioni che vincono troppo o mai, tattiche dominanti, economie bloccate, partite infinite.
- Controllo che ogni file esterno compaia in `CREDITS.md`.
- Confronto visivo automatico delle schermate principali.

## 13. Skill, modelli e consumo di token

**Skill da usare se installate.** Controlla all'inizio e dimmi quali mancano.
- `superpowers`: brainstorming per le decisioni aperte, piani, sviluppo guidato dai test, correzione metodica, verifica prima di dichiarare finito.
- `frontend-design`: ogni schermata nuova.
- `design`: critica, accessibilità, testi dell'interfaccia, sistema grafico.
- `dataviz`: grafici di economia e fine partita.

Questo brief vale come progetto approvato: usa il brainstorming solo per ciò che non è deciso qui.

**Quale modello per cosa.** Usa sempre il meno costoso che fa bene il lavoro.

| Modello | Quando |
|---|---|
| **Sonnet 5.6** (`claude-sonnet-5-6`), predefinito | Funzioni già progettate, schermate, animazioni, test, dati, correzioni normali, documenti |
| **Opus 5.6** (`claude-opus-5-6`), solo se serve | Architettura, prova tecnica della mappa, formula di combattimento, avversari, bilanciamento, revisione di fine fase, errori che Sonnet non risolve in 2 tentativi |

- All'inizio di ogni compito scrivi una riga: modello consigliato e perché.
- Non puoi cambiare da solo il modello della sessione. Se quello attivo non è adatto, **fermati e dimmi** quale comando `/model` usare prima di consumare token.
- Finito il lavoro difficile, ricordami di tornare a Sonnet.
- Schema ideale: Opus scrive un piano preciso in `docs/`, Sonnet lo realizza.

Configura i sotto-agenti in `.claude/agents/` indicando il modello di ciascuno: `engine-dev`, `map-dev`, `ui-dev` e `historian` su Sonnet, `balancer` e `reviewer` su Opus. Usali solo quando il compito è davvero separabile: ognuno riparte da zero e consuma token. Mai più di 2 insieme senza il mio ok.

**Regole di risparmio**
- `CLAUDE.md` sotto le 120 righe: regole, comandi, mappa dei documenti. Il resto in `docs/`, letto solo quando serve.
- Aggiorna `docs/STATUS.md` a fine sessione, così si riparte senza rileggere tutto.
- Leggi porzioni di file, non file interi. Elabora i dati grandi con script e mostra solo il riepilogo.
- Dopo 2 tentativi falliti sullo stesso problema fermati, spiega cosa hai capito e proponi una strada diversa.
- Non rifare lavoro già approvato e non aggiungere funzioni non richieste.
- Prima di un lavoro lungo dimmi se è piccolo, medio o grande e aspetta il mio ok se è grande.
- Una funzione per sessione. Quando il contesto si riempie, salva lo stato e proponimi di ripartire puliti.

## 14. Fasi

**Fase 0. Prova di fattibilità.** Globo con immagini NASA, rilievo, confini 1914, discesa continua fino all'Isonzo, una freccia sul terreno. `CREDITS.md` avviato.
*Passa se:* gira fluido su iPhone reale e mi fa dire "wow". Se la mappa non colpisce, non si va avanti.

**Fase 1. Dieci minuti perfetti.** Italia contro Austria-Ungheria, 6 turni, un'offensiva completa, economia di base, una trattativa, 12 mezzi, suono e interfaccia a qualità finale.
*Passa se:* ci gioco per una settimana e mi viene voglia di riaprirlo.

**Fase 2. Europa.** Otto nazioni, economia, ricerca, diplomazia, avversari, 50 mezzi, simulatore.
*Passa se:* campagna completa senza blocchi e nessuna nazione oltre il 25% di vittorie nelle simulazioni.

**Fase 3. Mondo.** Tutte le regioni, colonie, guerra navale, 80 mezzi, 120 eventi, conferenza di pace, filmato finale.

**Fase 4. Rifinitura.** Prestazioni, audio, ritmo, bilanciamento, correzioni nate dalle mie partite.

**Dopo, solo se lo chiedo io:** preparazione al lancio (app nativa, acquisti, inglese, tester, verifiche legali).

## 15. Quando una funzione è finita

Tutte queste condizioni, verificate:
- funziona sul mio iPhone (lo confermo io), anche offline e dopo una chiusura improvvisa;
- ha stati per vuoto, caricamento ed errore, con testi definitivi;
- un nuovo giocatore la capisce senza spiegazioni;
- rispetta accessibilità e obiettivi di prestazione;
- ha test e fonti registrate;
- vista a grandezza reale, non contiene nulla che sembri generico o provvisorio.

A fine fase fai una revisione severa come recensore specializzato: voto da 1 a 10 a mappa, profondità, chiarezza, ritmo, grafica, suono. Sotto l'8 indica cosa manca e correggilo. Il giudizio che conta è il mio dopo averci giocato.

## 16. Cosa devo procurare io

La repository GitHub e il mio iPhone per le prove. Nient'altro: niente nuovi account, niente licenze, niente spese.

---

**Inizia ora** dai 5 rischi e dal piano della Fase 0. Non scrivere codice prima del mio ok.

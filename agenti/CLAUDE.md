# Promemoria per la cartella agenti/

Valgono quando cambi le regole degli agenti. I dettagli stanno in `docs/agenti-routine.md`.

- Ogni file `agente-*.md` è la fonte unica delle regole di un agente. Il prompt della routine ne è una copia (per G&C un riassunto): se cambi un file, aggiorna anche la routine (o le routine) e scrivilo nel commit.
- Prima di cambiare una routine rileggila: Giovanni a volte la cambia parlando con lei.
- Aggiornare il prompt: get → `node scripts/routine-prompt.mjs estrai <risposta> <prompt.txt>` → modifica → update con il testo INTERO (stesso uuid, `environment_id` e `session_context`; i connettori restano) → `confronta` deve dire IDENTICO. I file col prompt contengono token: solo nella cartella temporanea, mai qui né su git.
- Solo controllare una routine: `node scripts/routine-prompt.mjs esamina <risposta> agenti/agente-x.md [parole]` (token mascherati). Gli orari si leggono dal cron vero della risposta di `get`, non dai docs.
- RemoteTrigger: lo ha solo la sessione principale (i sottoagenti no, verificato 13.10 e 11.11). Le risposte di `get`/`update` ripetono il prompt 3 volte: sopra ~50 KB finiscono in un file, sotto entrano in chat (costose: farne poche). `get_run_log` mostra il prompt, quindi anche il token: usarlo solo se serve e non ripeterlo; `list_runs` è sicuro. Le routine fatte in Cowork possono restare ferme in "requires_action": guardare con `list_runs`.
- Prima di dare a un agente nuovi permessi Gmail o IMAP: controllare che nessuna routine attiva sposti mail.
- Nei file di questa cartella mai il token vero (si scrive `<TOKEN>`). Il Capo non ha token nel prompt: glielo aggiunge `agente-subito` al messaggio di avvio.
- Le 3 routine "Bozze mail Ceramex" non sono uguali: mezz'ora ha un PASSO 6 più vecchio e niente blocco RICHIESTE, weekend senza blocco RICHIESTE.
- Il PASSO 7 (prova del prefiltro fatture, 05.11.2026) e i contatori `fatture_*` della FINE stanno solo nella routine delle ore piene: non vanno copiati nelle altre due (`docs/ceramex.md`).
- Il blocco "RICHIESTE DI GIOVANNI" sta in fondo alle regole: calendario, lavoro, privato, G&C ore piene, Ceramex ore piene, archiviazione (blocco 00).
- Lavoro e Privato separati: gli agenti di lavoro non leggono il Privato; l'agente privato vede solo P.
- Posta: gli agenti leggono e propongono (anche il Cestino, solo come proposta). Nessuna mail si sposta, etichetta o cestina se Giovanni non l'ha scelta nell'app. Unica eccezione: le liste di carico.
- Gestionali: si leggono; scrivono solo le routine che lo facevano già, e solo nelle tabelle indicate nelle loro regole. Eccezione nuova (28.11.2026, ok di Giovanni): "Riassunti cantieri G&C" scrive nel gestionale G&C SOLO con `salva_riassunto_ai`.
- Cose rischiose del Capo → `capo_conferme` (due tocchi di Giovanni).
- `agente-sql` rifiuta `net.http_*`, blocchi DO, `plpgsql` e `create function` (18.10.2026): niente di questo nelle regole degli agenti del second brain.
- Niente mail o notifiche di prova. Una prova che fa partire un agente può mandare una notifica al telefono di Giovanni: farla di giorno e dirglielo prima.
- Routine create via API: passare sempre `mcp_connections`, se no prendono TUTTI i connettori dell'account.
- Gestionali dalle routine: si usa il connettore `Supabase_agenti` (id `5325c266-2575-4edd-ba41-8701edb619fa`), non il vecchio "Supabase", che per le modifiche chiede una conferma a cui nessuno risponde (26.10.2026, `docs/agenti-routine.md`).
- Portinaio (23.10.2026; calendario dal 26.10.2026): smistatore, agente G&C e agente calendario li sveglia la funzione `portinaio` solo quando c'è lavoro nuovo (dettagli in `docs/agenti-routine.md`). Nei loro prompt la regola `PORTINAIO-GIRO-COMPLETO` (giro completo e registro) deve restare PRIMA di quella del `<routine-fire-payload>`: senza la riga nel registro il portinaio smette di svegliarli. Se cambi cosa fa un agente, guarda se `portinaio_lavoro` deve guardare anche quella cosa.
- Guardiano (21.10.2026): se aggiungi un agente, ne cambi gli orari o il nome nel registro (`lavori_registro.lavoro`), aggiorna `GIRI`/`GIORNALIERI`/`SETTIMANALI` in `supabase/functions/guardiano/index.ts`, se no dà falsi allarmi o non vede che è fermo.

| File | Routine |
| --- | --- |
| `agente-gc.md` | Agente G&C (ore piene, 7 e 18 + portinaio) `trig_0167WFkRzohRBwGMJKA5PQCi`, (mezz'ora, SPENTA dal 23.10) `trig_01WUMfFZV9XKDSRTwH5HREoz` |
| `agente-note.md` | Agente note lavoro `trig_012xsQNDrzFNnpAszr9gsGBh` |
| `agente-privato.md` | Agente privato `trig_014BzqnSAWeuSq97vzQdwG15` |
| `agente-calendario.md` | Agente calendario `trig_01ExFtoP2zGTkQDT4mnTdzGD` (6:05, 12:05, 18:05 + portinaio, dal 26.10.2026) |
| `agente-ceramex.md` | Bozze mail Ceramex: ore piene `trig_019Tg78tNtVBbxhjWoviuSXr`, mezz'ora `trig_01TZMc3zZgCSK1NAqsDwZfrA`, weekend `trig_01AASJEQ8NHJESnSiyb6pMty` |
| `agente-liste-carico.md` | Archivia liste di carico Ceramex `trig_01KsKntEhDqeUqBkfri43S5f` (6:52, riaccesa il 27.11.2026: il filtro Gmail di Giovanni non andava più); la vecchia Cowork `trig_01EU2Jcao1KofF63X1ze18AQ` è SPENTA dal 27.11.2026 |
| `agente-riepilogo.md` | Cestina Riepilogo Ceramex `trig_013MZvzHbrRNeVLRt84pQSij` (IN PAUSA) |
| `agente-fornitori-gc.md` | Completa fornitori scontrini `trig_01FgTpFW71zzgUVUgmdURN4s` |
| `agente-archiviazione-gc.md` | Archiviazione email G&C `trig_01Go1LUFLhtADpTeZs2GjY8s` |
| `agente-riassunti-gc.md` | Riassunti cantieri G&C `trig_01W8rBtjwLyBWf9AzAh8kcgq` (4:30 `CRON_TZ=Europe/Zurich`, dal 28.11.2026; solo `Supabase_agenti`, registro `agente-gc-riassunti`) |
| `agente-smistatore.md` | Smistatore `trig_01EmGQxMLKmQgRjYHJw77p9L` (7:10 + portinaio) |
| `agente-seguire.md` | Agente da seguire `trig_01DznF5caV1wjdxjt2bH1w2a` |
| `agente-capo.md` | Agente capo `trig_01Hv5Y9LHytXiiX5L3xs2Nuw` (parte solo dal pulsante) |
| `agente-ordini.md` | Ordini Marazzi `trig_01MZAj5mn8whEhDXom22181Y` (Marazzi Group, Poland, Flaviker; dal 02.12.2026 niente note Ceramex) |
| `agente-gruppi.md` | Agente gruppi WhatsApp `trig_013wH46NtfHn87wqJyiqoCTw` (5:30, dal 13.11.2026; nessun connettore, utente `agente_gruppi`; i messaggi li porta di notte `scripts/wa-gruppi.ps1`, vedi `docs/whatsapp.md`) |

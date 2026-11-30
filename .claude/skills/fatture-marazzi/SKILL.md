---
name: fatture-marazzi
description: Scarica i PDF delle fatture Marazzi Group (Marazzi, Ragno ecc.) dal portale B2B, partendo da numeri fattura (es. 226005289). Usala quando Giovanni chiede di scaricare, recuperare o mandare fatture Marazzi/Ragno di un cliente, anche quando i numeri arrivano in una mail (es. Elena Mallardi, ufficio crediti).
---

# Fatture Marazzi dal portale B2B

Insegnata da Giovanni il 30.11.2026 (fatture Qualidomus / RVD Costruzioni per Elena Mallardi).

## Cose da sapere prima
- Portale: https://b2b.marazzigroup.com/group/b2b/documentale (login su `b2b.marazzigroup.com/auth/realms/quake/...`).
- È un portale **diverso** da ebusiness (`portale.mjs` del gestionale Ceramex). Non usare la password di `portale.env`.
- **Il login lo fa Giovanni.** Se la pagina chiede utente e password: fermati e chiedigli di entrare nel riquadro del browser (lui deve essere al PC). L'accesso di solito resta salvato.
- Si usa il browser integrato (`mcp__Claude_Browser__*`).
- **La finestra "Salva" non la puoi cliccare tu**: è dell'app Claude e il blocco non si toglie. Quindi un solo download per giro, e il "Salva" lo clicca Giovanni.
- La freccetta del visore PDF non risponde ai tuoi clic. Usa sempre il tasto **SCARICA** della lista.

## Passi
1. Prendi i numeri fattura (dalla mail o da Giovanni). Se la mail è su Gmail Ceramex, leggila col connettore Gmail.
2. Apri il Documentale con `preview_start {url}`. Se c'è la pagina di login, chiedi a Giovanni di entrare.
3. Nel modulo in alto:
   - **Data da**: una data prima della fattura più vecchia (es. 01/01/2025). Di base la data è recente e le fatture vecchie non escono.
   - **Ricerca libera**: un numero fattura, poi la lente.
4. Controlla la riga trovata (numero, data, cliente, importo) e spunta la casella a sinistra.
5. Ripeti 3-4 per ogni numero. Le spunte si sommano: il numerino su SCARICA sale (1, 2, 3…). Le spunte restano anche ricaricando la pagina, quindi all'inizio guarda il numerino e togli spunte vecchie se ce ne sono.
6. Clicca **SCARICA** una volta sola. Il portale prepara uno ZIP `export-qdoc-AAAAMMGG-HHMM-NN.zip`.
7. Chiedi a Giovanni: "Controlla che la cartella sia Download e clicca Salva". Aspetta il suo "fatto".
8. Estrai lo ZIP in una cartella dello scratchpad e copia i PDF in `%USERPROFILE%\Downloads`. Nomi: `customerInvoice-81-<codice>-<numero>.pdf` (il codice cambia secondo la ditta del gruppo; per trovare una fattura basta il numero).
9. Controlla che ci siano tutti i numeri richiesti e dillo a Giovanni con l'elenco.

## Dopo
- Lo ZIP resta in Download: non cancellarlo senza chiedere.
- Mandare le fatture a qualcuno (cliente, Elena…) è una bozza che invia Giovanni, mai un invio diretto.

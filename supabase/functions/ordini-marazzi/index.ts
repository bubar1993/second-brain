// Conferme d'ordine (12.10.2026 Marazzi; 02.12.2026 anche Marazzi Poland e Flaviker, richiesta di Giovanni):
// ogni 15 minuti (pg_cron) cerca nella Gmail di Giovanni le conferme delle tre fabbriche, scarica il PDF e ne salva
// il testo in ordini_marazzi (colonna fabbrica). Niente intelligenza artificiale qui: cliente, righe e disponibilità
// li legge poi la routine "Ordini Marazzi". Solo lettura della Gmail (permesso gmail.readonly), non cambia niente
// nella casella.
// Recupero (una volta sola): POST {recupero: true, dal: 'AAAA/MM/GG', fabbriche: ['flaviker','poland']} prende anche le
// conferme vecchie, a pagine, al massimo 10 nuove per chiamata; le righe hanno recupero = true (la routine le legge
// dopo quelle nuove, il guardiano non le conta). Si richiama finché "finito" è true.
import { extractText, getDocumentProxy } from 'npm:unpdf@0.12.1'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const COPIA_TOKEN = Deno.env.get('COPIA_TOKEN')
const UTENTE = 'f220cb9e-6628-4fd4-b2ef-f7e5f49d9a54'
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me'
const PAROLE = /(ordine|order|auftrag|bestellung|commande|conferm|confirm|bestätigung)/i
const INOLTRO = /^\s*(i|r|re|aw|wg|tr|fw|fwd|rif)\s*:/i
const NUMERO = /\b20\d{9}\b/g

type Fabbrica = 'marazzi' | 'poland' | 'flaviker'
type Fonte = {
  cerca: string                                 // ricerca Gmail, senza la finestra di tempo
  dal?: number                                  // niente conferme più vecchie (solo Marazzi: dal 12.10.2026)
  oggettoOk?: (oggetto: string) => boolean
  pdfOk: (nome: string) => boolean              // si guarda il nome PRIMA di scaricare
  testoOk: (testo: string) => boolean           // e il testo dopo: PDF che non sono conferme si scartano
  numeri: (oggetto: string, testo: string) => string[]
  rif: (oggetto: string, testo: string) => string | null
  fine?: string                                 // dopo questa scritta ci sono solo condizioni di vendita
}

// Riferimento del cliente dall'oggetto Marazzi: "PO Bardarelli", "Vs rif. ordine MEK5", "Ihre Bestellung …", "Votre réf. …".
function riferimento(oggetto: string) {
  const m = oggetto.match(/(?:\bPO\b|Vs\.? rif\.?(?: ordine)?|Ihre? (?:Bestellung|Ref\.?|Referenz)|Votre (?:r[ée]f\.?|r[ée]f[ée]rence|commande))\s*:?\s*(.+?)\s+-\s+/i)
  return m ? m[1].trim() : null
}
const rifMarazzi = (testo: string) => testo.match(/CUST\. ORD\. NUMBER:\s*(.+?)\s+SHIPMENT PRIORITY/)?.[1]?.trim() || null
const unici = (a: string[]) => [...new Set(a.filter(Boolean))]

const FONTI: Record<Fabbrica, Fonte> = {
  // Conferme automatiche di Marazzi Italia (Marazzi, Ragno): numero d'ordine 2026… nell'oggetto, niente inoltri o risposte.
  marazzi: {
    cerca: 'from:marazzigroup.com has:attachment filename:pdf',
    dal: Date.parse('2026-10-11T22:00:00Z'),
    oggettoOk: (o) => !INOLTRO.test(o) && (o.match(NUMERO) || []).length > 0 && PAROLE.test(o), // NUMERO ha /g: niente .test()
    pdfOk: () => true,
    testoOk: () => true,
    numeri: (o) => unici(o.match(NUMERO) || []),
    rif: (o, t) => rifMarazzi(t) || riferimento(o),
    fine: 'TOTAL NET AMOUNT',
  },
  // Marazzi Poland: Aleksandra risponde alla mail "Bestellung 525RA/…" con il PDF "…Sales_Order_Confirm… <numero>.pdf",
  // stesso formato "Order Confirm Report" di Marazzi Italia. Dalle stesse caselle arrivano anche provvigioni e
  // "open orders": si tengono solo i PDF col nome giusto e col titolo giusto.
  poland: {
    cerca: 'from:(marazzi.pl OR polcolorit.pl) has:attachment filename:pdf',
    pdfOk: (n) => /order_confirm/i.test(n),
    testoOk: (t) => t.includes('Order Confirm Report'),
    numeri: (_o, t) => unici([...t.matchAll(/ORDER NUMBER:\s*(\d{8,})/g)].map((m) => m[1])),
    rif: (_o, t) => rifMarazzi(t),
    fine: 'TOTAL NET AMOUNT',
  },
  // Flaviker (ABK): Sonia manda al cliente "Auftragsbestät. 0000123441 …" con il PDF "DOC_123441.PDF" (in tedesco).
  // Il numero si salva con e senza gli zeri davanti, così Cerca lo trova comunque.
  // Nel testo estratto il valore viene PRIMA dell'etichetta: "123441Nummer", "520/HA022/5446Referenz".
  // Gli inoltri e le risposte (FW:, WG:, R:…) sono copie delle stesse conferme: si saltano.
  flaviker: {
    cerca: 'from:abkgroup.it subject:Auftragsbestät has:attachment filename:pdf',
    oggettoOk: (o) => !INOLTRO.test(o),
    pdfOk: (n) => /^DOC_\d+\.pdf$/i.test(n),
    testoOk: (t) => /AUFTRAGSBEST(AE|Ä)TIGUNG/i.test(t),
    numeri: (o, t) => {
      const trovati = [...t.matchAll(/(\d{4,})\s*Nummer\b|\bNummer\s+(\d{4,})/g)].map((m) => m[1] || m[2])
      if (!trovati.length) trovati.push(o.match(/\b0{2,}(\d{4,})\b/)?.[1] || '')
      return unici(trovati.flatMap((n) => { const c = n.replace(/^0+/, ''); return c ? [c, c.padStart(10, '0')] : [] }))
    },
    rif: (_o, t) => t.match(/(\S+)Referenz\b/)?.[1] || t.match(/\bReferenz\s+(\S+)/)?.[1] || null,
  },
}

const sbHeaders = { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }
async function rest(percorso: string, init: RequestInit = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${percorso}`, { ...init, headers: { ...sbHeaders, ...(init.headers || {}) } })
  if (!r.ok) throw new Error(`${percorso.split('?')[0]} ${r.status} ${(await r.text()).slice(0, 300)}`)
  return r.status === 204 || r.headers.get('content-length') === '0' ? null : r.json()
}

async function accesso() {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('GMAIL_CLIENT_ID')!, client_secret: Deno.env.get('GMAIL_CLIENT_SECRET')!,
      refresh_token: Deno.env.get('GMAIL_REFRESH_TOKEN')!, grant_type: 'refresh_token',
    }),
  })
  const t = await r.json()
  if (!t.access_token) throw new Error(`Collegamento Gmail non valido (${t.error || r.status})`)
  return t.access_token as string
}

async function gmail(token: string, percorso: string) {
  const r = await fetch(`${GMAIL}/${percorso}`, { headers: { Authorization: `Bearer ${token}` } })
  if (!r.ok) throw new Error(`Gmail ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return r.json()
}

type Parte = { filename?: string; mimeType?: string; body?: { attachmentId?: string; data?: string }; parts?: Parte[]; headers?: { name: string; value: string }[] }
const intestazione = (p: Parte, nome: string) => p.headers?.find((h) => h.name.toLowerCase() === nome.toLowerCase())?.value || ''
const pdfDi = (p: Parte): Parte[] => [
  ...((p.filename || '').toLowerCase().endsWith('.pdf') || p.mimeType === 'application/pdf' ? [p] : []),
  ...(p.parts || []).flatMap(pdfDi),
]
const daBase64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const indirizzi = (s: string) => [...new Set((s.match(/[^\s<>",;]+@[^\s<>",;]+/g) || []).map((x) => x.toLowerCase()))]

type Conto = { guardate: number; scartate: number; nuove: number; errori: string[] }

// Una fabbrica: guarda le mail trovate (a pagine), salta quelle già salvate e salva al massimo `quante` righe nuove.
async function leggiFabbrica(token: string, fabbrica: Fabbrica, finestra: string, quante: number, recupero: boolean, conto: Conto) {
  const f = FONTI[fabbrica]
  const q = encodeURIComponent(`${f.cerca} ${finestra}`)
  let pagina: string | undefined
  do {
    const elenco = await gmail(token, `messages?maxResults=50&q=${q}${pagina ? '&pageToken=' + pagina : ''}`)
    pagina = elenco.nextPageToken
    const ids: string[] = (elenco.messages || []).map((m: { id: string }) => m.id)
    if (!ids.length) break
    const gia = new Set((await rest(`ordini_marazzi?select=gmail_message_id&gmail_message_id=in.(${ids.join(',')})`) as { gmail_message_id: string }[])
      .map((r) => r.gmail_message_id))
    for (const id of ids.filter((x) => !gia.has(x))) {
      if (conto.nuove >= quante) return false // non finito: si continua alla prossima chiamata
      conto.guardate++
      try {
        const m = await gmail(token, `messages/${id}?format=full`)
        const p = m.payload as Parte
        const oggetto = intestazione(p, 'Subject')
        const pdf = pdfDi(p).filter((a) => f.pdfOk(a.filename || ''))
        if ((f.dal && Number(m.internalDate) < f.dal) || (f.oggettoOk && !f.oggettoOk(oggetto)) || !pdf.length) { conto.scartate++; continue }
        let testo = ''
        for (const a of pdf) {
          const dati = a.body?.attachmentId
            ? daBase64Url((await gmail(token, `messages/${id}/attachments/${a.body.attachmentId}`)).data)
            : a.body?.data ? daBase64Url(a.body.data) : null
          if (!dati) continue
          const doc = await getDocumentProxy(dati)
          let t = String((await extractText(doc, { mergePages: true })).text)
          if (!f.testoOk(t)) continue // un PDF che non è una conferma (provvigioni, open orders…)
          const fine = f.fine ? t.lastIndexOf(f.fine) : -1
          if (fine > 0) t = t.slice(0, fine + 40)
          testo += (testo ? '\n\n' : '') + t.slice(0, 20000)
        }
        // Marazzi: come prima, anche un PDF illeggibile fa una riga 'errore'. Poland e Flaviker: senza conferma vera, niente riga.
        if (!testo && fabbrica !== 'marazzi') { conto.scartate++; continue }
        await rest('ordini_marazzi?on_conflict=gmail_message_id', {
          method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
          body: JSON.stringify({
            utente_id: UTENTE, gmail_message_id: id, gmail_thread_id: m.threadId, fabbrica, recupero,
            data: new Date(Number(m.internalDate)).toISOString(), oggetto,
            destinatari: indirizzi(intestazione(p, 'To')), numeri: f.numeri(oggetto, testo), riferimento: f.rif(oggetto, testo),
            nome_pdf: pdf.map((a) => a.filename).filter(Boolean).join(', ') || null,
            testo_pdf: testo || null,
            stato: testo ? 'da_leggere' : 'errore', errore: testo ? null : 'PDF non trovato o non leggibile',
          }),
        })
        conto.nuove++
      } catch (e) {
        conto.errori.push(String((e as Error)?.message || e).slice(0, 150))
      }
    }
  } while (pagina)
  return true
}

async function leggi(corpo: { recupero?: boolean; dal?: string; fabbriche?: Fabbrica[] }) {
  const token = await accesso()
  const conto: Conto = { guardate: 0, scartate: 0, nuove: 0, errori: [] }
  const recupero = corpo.recupero === true
  const dal = recupero && /^\d{4}\/\d{2}\/\d{2}$/.test(corpo.dal || '') ? corpo.dal! : null
  const fabbriche = (corpo.fabbriche || ['marazzi', 'poland', 'flaviker']).filter((x) => x in FONTI) as Fabbrica[]
  let finito = true
  for (const fabbrica of fabbriche) {
    if (!(await leggiFabbrica(token, fabbrica, dal ? `after:${dal}` : 'newer_than:3d', recupero ? 10 : 20, recupero, conto))) { finito = false; break }
  }
  if (conto.errori.length && !conto.nuove) throw new Error(conto.errori[0])
  return { ...conto, errori: conto.errori.length, primo_errore: conto.errori[0] || null, finito }
}

Deno.serve(async (req: Request) => {
  if (!COPIA_TOKEN || req.headers.get('x-copia-token') !== COPIA_TOKEN) return new Response('Non autorizzato', { status: 401 })
  const corpo = await req.json().catch(() => ({}))
  const iniziata_il = new Date().toISOString()
  let esito
  try {
    esito = { ok: true, dettagli: await leggi(corpo || {}), errore: null }
  } catch (e) {
    esito = { ok: false, dettagli: null, errore: String((e as Error)?.message || e).slice(0, 500) }
  }
  // Nel registro solo se ha trovato qualcosa di nuovo o se c'è un errore (ogni 15 minuti sarebbero troppe righe).
  if (!esito.ok || (esito.dettagli as { nuove?: number })?.nuove) {
    await rest('lavori_registro', { method: 'POST', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ lavoro: 'ordini-marazzi', iniziata_il, ...esito }) }).catch(() => {})
  }
  return new Response(JSON.stringify(esito), { status: esito.ok ? 200 : 500, headers: { 'Content-Type': 'application/json' } })
})

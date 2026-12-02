import { useEffect, useMemo, useState } from 'react'
import { sb, quando } from './supabase'
import { useCarica, tutte, Stato, Indietro, Icona } from './componenti'

// Ordini (12.10.2026 Marazzi; 02.12.2026 tre fabbriche, richiesta di Giovanni): in alto Marazzi Group (Marazzi e Ragno),
// Marazzi Poland, Flaviker; sotto l'elenco dei clienti (in cima, con "nuovo", quelli con una conferma di oggi o del
// giorno lavorativo prima); toccando un cliente si aprono i suoi ordini, come prima (articoli, m², disponibilità).
// Le conferme le trova la funzione ordini-marazzi, le legge la routine "Ordini Marazzi". Dal 02.12.2026 non fanno
// più note nelle schede: stanno solo qui.
// "Cerca" (13.10.2026): dentro la fabbrica scelta, per cliente/rif./numero, articolo (nome, codice, formato),
// metri quadri (da–a: vale la riga dell'articolo cercato, altrimenti il totale dell'ordine), disponibilità e periodo.

const GMAIL_WEB = 'https://mail.google.com/mail/?authuser=giovannifabris%40ceramex.ch#all/'
const FABBRICHE = [['marazzi', 'Marazzi Group'], ['poland', 'Marazzi Poland'], ['flaviker', 'Flaviker']]
const SENZA = 'senza' // ordini senza scheda cliente
const COLONNE = 'id,data,oggetto,numeri,riferimento,cliente,righe,riepilogo,disponibile,stato,errore,gmail_thread_id,azienda_id,aziende(id,nome)'

// Inizio dei "2 giorni lavorativi" (scelta di Giovanni): oggi e il giorno lavorativo prima.
// Il lunedì si vedono ancora gli ordini del venerdì; sabato e domenica non contano.
function inizioDueGiorniLavorativi(oggi = new Date()) {
  const d = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate())
  const lavorativo = (x) => x.getDay() !== 0 && x.getDay() !== 6
  if (!lavorativo(d)) while (!lavorativo(d)) d.setDate(d.getDate() - 1) // nel weekend: da venerdì
  d.setDate(d.getDate() - 1)
  while (!lavorativo(d)) d.setDate(d.getDate() - 1)
  return d
}
const DISPONIBILE = { si: ['disponibile', 'verde'], in_parte: ['disponibile in parte', 'giallo'], no: ['non ancora disponibile', 'rosso'] }

const VUOTO = { cliente: '', articolo: '', da: '', a: '', disp: '', dal: '', al: '' }
const m2 = (righe) => (righe || []).filter((r) => /m2|m²|mq/i.test(r.unita || '')).reduce((s, r) => s + (Number(r.quantita) || 0), 0)
const numero = (v) => (v === '' ? null : Number(String(v).replace(/'/g, '').replace(',', '.')))
// Lo stesso ordine può arrivare più volte ("Neue", "Ladetermin", PDF corretto): si raggruppa per numero d'ordine.
const chiaveOrdine = (o) => (o.numeri?.length ? [...o.numeri].sort((a, b) => a.length - b.length)[0] : o.id)

// Una scheda per ordine: l'ultima versione, con quante versioni ci sono (le righe arrivano dalla più nuova).
function ultimeVersioni(righe) {
  const per = new Map()
  for (const o of righe) {
    const k = chiaveOrdine(o)
    const g = per.get(k)
    if (g) g.versioni++
    else per.set(k, { ...o, versioni: 1 })
  }
  return [...per.values()]
}

function filtra(ordini, f) {
  const cliente = f.cliente.trim().toLowerCase()
  const articolo = f.articolo.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const da = numero(f.da)
  const a = numero(f.a)
  const nelRange = (q) => (da === null || q >= da) && (a === null || q <= a)
  return ordini.flatMap((o) => {
    if (cliente && ![o.aziende?.nome, o.cliente, o.riferimento, ...(o.numeri || [])].some((x) => String(x || '').toLowerCase().includes(cliente))) return []
    if (f.disp && o.disponibile !== f.disp) return []
    const giorno = (o.data || '').slice(0, 10)
    if (f.dal && giorno < f.dal) return []
    if (f.al && giorno > f.al) return []
    let trovate = null
    if (articolo.length) {
      trovate = (o.righe || []).filter((r) => {
        const testo = [r.articolo, r.codice, r.formato].join(' ').toLowerCase()
        return articolo.every((p) => testo.includes(p)) && nelRange(Number(r.quantita) || 0)
      })
      if (!trovate.length) return []
    } else if ((da !== null || a !== null) && !nelRange(m2(o.righe))) return []
    return [{ ...o, trovate }]
  })
}

function SchedaOrdine({ o, conCliente }) {
  const disp = DISPONIBILE[o.disponibile]
  const cliente = o.aziende?.nome || o.cliente
  return (
    <section className="ordine">
      <div className="ordine-testa">
        {conCliente
          ? (o.aziende ? <a className="ordine-cliente" href={`#/azienda/${o.aziende.id}`}>{cliente}</a>
            : <span className="ordine-cliente">{cliente || 'Cliente da capire'}</span>)
          : <span className="ordine-cliente">Ordine {o.numeri?.[0] || ''}</span>}
        <span className="data-breve">{quando(o.data, true)}</span>
      </div>
      <p className="riga-meta">
        {conCliente && <>Ordine {(o.numeri || []).join(', ')}</>}
        {o.riferimento ? `${conCliente ? ' · ' : ''}rif. ${o.riferimento}` : ''}
        {m2(o.righe) > 0 && ` · ${m2(o.righe).toLocaleString('de-CH', { maximumFractionDigits: 2 })} m²`}
        {disp && <> · <span className={disp[1]}>{disp[0]}</span></>}
        {o.versioni > 1 && ` · ${o.versioni} versioni, questa è l'ultima`}
      </p>
      {o.stato === 'da_leggere' && <p className="nota-piccola">Arrivata da poco: l'agente la legge entro un'ora.</p>}
      {o.stato === 'errore' && <p className="nota-piccola rosso">{o.errore || 'Non sono riuscito a leggerla'}: aprila in Gmail.</p>}
      {o.righe?.length > 0 && (
        <ul className="ordine-righe">
          {o.righe.map((r, i) => (
            <li key={i} className={o.trovate?.includes(r) ? 'trovata' : undefined}>
              <span>{[r.articolo, r.formato].filter(Boolean).join(' ')}</span>
              <span className="ordine-quanto">{r.quantita} {r.unita}</span>
              {r.disponibilita && <span className={'ordine-disp' + (/^disponibile$/i.test(r.disponibilita) ? ' verde' : '')}>{r.disponibilita}</span>}
            </li>
          ))}
        </ul>
      )}
      {o.gmail_thread_id && <a className="nota-piccola" href={GMAIL_WEB + o.gmail_thread_id} target="_blank" rel="noreferrer">Apri in Gmail</a>}
    </section>
  )
}

export function Ordini({ cliente = null, fabbrica: f0 = null }) {
  const fabbrica = FABBRICHE.some(([k]) => k === f0) ? f0 : 'marazzi'
  const [cerca, setCerca] = useState(false)
  const [f, setF] = useState(VUOTO)
  useEffect(() => { setCerca(false); setF(VUOTO) }, [fabbrica, cliente])
  const metti = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const vai = (k, c = null) => { location.hash = `#/ordini${c ? '/' + c : ''}?f=${k}` }

  // Elenco clienti: poche colonne per tutte le conferme della fabbrica.
  // Ordini di un cliente o Cerca: le righe intere (ma mai il testo del PDF).
  const intere = cerca || cliente
  const { dati, errore, carica } = useCarica(async () => {
    if (!intere) {
      return tutte(() => sb.from('ordini_marazzi').select('id,data,numeri,azienda_id,cliente,aziende(id,nome)')
        .eq('fabbrica', fabbrica).order('data', { ascending: false }).order('id'))
    }
    const q = () => {
      let x = sb.from('ordini_marazzi').select(COLONNE).eq('fabbrica', fabbrica)
      if (!cerca && cliente) x = cliente === SENZA ? x.is('azienda_id', null) : x.eq('azienda_id', cliente)
      return x.order('data', { ascending: false }).order('id')
    }
    return tutte(q)
  }, [fabbrica, cliente, cerca])

  const inizio = useMemo(() => inizioDueGiorniLavorativi().toISOString(), [])
  const clienti = useMemo(() => {
    if (intere || !dati) return null
    const per = new Map()
    for (const o of dati) {
      const k = o.azienda_id || SENZA
      let c = per.get(k)
      if (!c) per.set(k, c = { id: k, nome: o.aziende?.nome || (k === SENZA ? 'Cliente da capire' : o.cliente || 'Cliente'), ordini: new Set(), ultima: o.data })
      c.ordini.add(chiaveOrdine(o))
      if (o.data > c.ultima) c.ultima = o.data
    }
    const elenco = [...per.values()].map((c) => ({ ...c, nuovo: c.ultima >= inizio }))
    return elenco.sort((a, b) => (a.nuovo !== b.nuovo ? (a.nuovo ? -1 : 1)
      : a.nuovo ? b.ultima.localeCompare(a.ultima)
        : a.id === SENZA ? 1 : b.id === SENZA ? -1 : a.nome.localeCompare(b.nome, 'it')))
  }, [dati, intere, inizio])

  const pronto = cerca && (f.cliente.trim().length >= 2 || f.articolo.trim().length >= 2 || [f.da, f.a, f.disp, f.dal, f.al].some((v) => v !== ''))
  const trovati = cerca && dati && pronto ? filtra(ultimeVersioni(dati), f) : null
  const delCliente = !cerca && cliente && dati ? ultimeVersioni(dati) : null
  const nomeCliente = cliente === SENZA ? 'Cliente da capire' : delCliente?.[0]?.aziende?.nome || delCliente?.[0]?.cliente || 'Ordini'
  const nomeFabbrica = FABBRICHE.find(([k]) => k === fabbrica)[1]

  return (
    <div className="schermata">
      <div className="testata-con-tasto">
        <Indietro titolo={cliente && !cerca ? nomeCliente : 'Ordini'} />
        <button type="button" className={'tasto-piccolo' + (cerca ? ' attivo' : '')} onClick={() => { setCerca(!cerca); setF(VUOTO) }}>
          {cerca ? 'Chiudi' : <><Icona nome="cerca" size={16} /> Cerca</>}
        </button>
      </div>
      {!cliente && (
        <div className="linguette" role="group" aria-label="Fabbrica">
          {FABBRICHE.map(([k, t]) => (
            <button key={k} type="button" className={'chip' + (fabbrica === k ? ' attivo' : '')} onClick={() => vai(k)}>{t}</button>
          ))}
        </div>
      )}
      {cerca ? (
        <form className="cerca-ordini" onSubmit={(e) => e.preventDefault()}>
          <input type="search" value={f.cliente} onChange={metti('cliente')} placeholder="Cliente, riferimento o n. d'ordine" />
          <input type="search" value={f.articolo} onChange={metti('articolo')} placeholder="Articolo, codice o formato (es. Mystone 60x120)" />
          <div className="riga-campo">
            <input inputMode="decimal" value={f.da} onChange={metti('da')} placeholder="m² da" aria-label="Metri quadri da" />
            <input inputMode="decimal" value={f.a} onChange={metti('a')} placeholder="m² a" aria-label="Metri quadri a" />
          </div>
          <div className="linguette" role="group" aria-label="Disponibilità">
            {[['', 'Tutti'], ['si', 'Disponibili'], ['in_parte', 'In parte'], ['no', 'Non ancora']].map(([k, t]) => (
              <button key={k || 'tutti'} type="button" className={'chip' + (f.disp === k ? ' attivo' : '')} onClick={() => setF((x) => ({ ...x, disp: k }))}>{t}</button>
            ))}
          </div>
          <div className="riga-campo">
            <label className="campo-data">Dal<input type="date" value={f.dal} onChange={metti('dal')} /></label>
            <label className="campo-data">Al<input type="date" value={f.al} onChange={metti('al')} /></label>
          </div>
          <p className="nota-piccola">
            Cerca in tutti gli ordini {nomeFabbrica}. I metri quadri valgono per la riga dell'articolo cercato; senza articolo, per tutto l'ordine.
            {!pronto && ' Scrivi almeno 2 lettere per vedere gli ordini.'}
            {trovati && ` Trovati: ${trovati.length}.`}
            {trovati?.length > 50 && ' Ti mostro i primi 50: scrivi di più per restringere.'}
          </p>
        </form>
      ) : cliente ? (
        <p className="nota-piccola">{nomeFabbrica} · {delCliente ? `${delCliente.length} ${delCliente.length === 1 ? 'ordine' : 'ordini'}, dal più recente` : ''}</p>
      ) : null}
      <Stato carica={carica} errore={errore}
        vuoto={cerca ? (trovati?.length === 0 ? 'Nessun ordine con questi filtri.' : null)
          : cliente ? (delCliente?.length === 0 ? 'Nessun ordine per questo cliente.' : null)
            : (clienti?.length === 0 ? `Nessuna conferma d'ordine ${nomeFabbrica}.` : null)}>
        {cerca ? (trovati && <div className="ordini">{trovati.slice(0, 50).map((o) => <SchedaOrdine key={o.id} o={o} conCliente />)}</div>)
          : cliente ? (delCliente && <div className="ordini">{delCliente.map((o) => <SchedaOrdine key={o.id} o={o} />)}</div>)
            : clienti && (
              <div className="elenco">
                {clienti.map((c) => (
                  <a key={c.id} className="riga riga-azienda" href={`#/ordini/${c.id}?f=${fabbrica}`}>
                    <span className="riga-corpo">
                      <span className="riga-testo">{c.nome}</span>
                      <span className="riga-meta">{c.ordini.size} {c.ordini.size === 1 ? 'ordine' : 'ordini'} · ultimo {quando(c.ultima, true)}</span>
                    </span>
                    {c.nuovo && <span className="badge-nuovo">nuovo</span>}
                  </a>
                ))}
              </div>
            )}
      </Stato>
    </div>
  )
}

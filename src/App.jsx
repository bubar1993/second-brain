import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { sb, AREE, areaDa, leggi, scrivi } from './supabase'
import { AppCtx, Icona, useLargo, haModifiche } from './componenti'
import Accesso from './Accesso'
import Consenso from './Consenso'
import Oggi from './Oggi'
import Aggiungi from './Aggiungi'
import { Dentro, Inbox, ElencoNote, Cestino, VOCI_DENTRO, voceVisibile } from './Dentro'
import { Visita } from './Visita'
import { Agenti, Agente, AGENTI } from './Agenti'
import { Seguire, contaDaSeguire } from './Seguire'
import { Circolari, contaCircolari } from './Circolari'
import { Capo, contaConferme } from './Capo'
import { Notifiche } from './Notifiche'
import { svuotaCoda, nonPartite, riprovaNonPartite } from './coda'

// Le schermate usate meno si scaricano a parte (13.10.2026): l'app si apre prima. Dopo l'avvio si scaricano
// comunque in sottofondo (precarica), così ci sono anche senza rete.
const DA_PRECARICARE = []
function pigra(carica, nome) {
  DA_PRECARICARE.push(carica)
  return lazy(() => carica().then((m) => ({ default: m[nome] })))
}
const caricaAziende = () => import('./Aziende')
const caricaBozze = () => import('./Bozze')
const caricaPersone = () => import('./Persone')
const caricaWhatsApp = () => import('./WhatsApp')
const caricaListe = () => import('./Liste')
const Chiedi = pigra(() => import('./Chiedi'), 'default')
const Persone = pigra(caricaPersone, 'Persone')
const Persona = pigra(caricaPersone, 'Persona')
const Nota = pigra(() => import('./Nota'), 'default')
const Aziende = pigra(caricaAziende, 'Aziende')
const Azienda = pigra(caricaAziende, 'Azienda')
const Bozze = pigra(caricaBozze, 'Bozze')
const Bozza = pigra(caricaBozze, 'Bozza')
const Mail = pigra(caricaBozze, 'Mail')
const Domande = pigra(() => import('./Domande'), 'Domande')
const Gemelli = pigra(() => import('./Gemelli'), 'Gemelli')
const ChatWhatsApp = pigra(caricaWhatsApp, 'ChatWhatsApp')
const ChatContatto = pigra(caricaWhatsApp, 'ChatContatto')
const ModelliWhatsApp = pigra(caricaWhatsApp, 'ModelliWhatsApp')
const CollegaWhatsApp = pigra(caricaWhatsApp, 'CollegaWhatsApp')
const Ordini = pigra(() => import('./Ordini'), 'Ordini')
const Riordino = pigra(() => import('./Riordino'), 'Riordino')
const Bacheca = pigra(() => import('./Bacheca'), 'Bacheca')
const Liste = pigra(caricaListe, 'Liste')
const Garanzie = pigra(caricaListe, 'Garanzie')
const Sveglie = pigra(() => import('./Sveglie'), 'Sveglie')
const Quaderno = pigra(() => import('./Quaderno'), 'Quaderno')
const Rubrica = pigra(() => import('./Rubrica'), 'Rubrica')

const Attesa = () => <div className="schermata"><p className="msg">Un attimo…</p></div>

// Nell'interruttore in alto i loghi delle due ditte al posto di C e G (scelta di Giovanni, 12.10.2026); P resta P.
const LOGHI = { C: '/logo-ceramex.svg', G: '/logo-gc.png' }

export default function App({ condiviso }) {
  const [sessione, setSessione] = useState(undefined)

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSessione(data.session))
    const { data } = sb.auth.onAuthStateChange((_evento, s) => setSessione(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (sessione === undefined) return <div className="avvio" />
  if (!sessione) return <Accesso />
  if (location.pathname === '/oauth/consent') return <Consenso />
  return <Guscio utente={sessione.user} condiviso={condiviso} />
}

function leggiRotta() {
  // second-brain…/bacheca (indirizzo senza #): la bacheca degli agenti.
  const h = location.hash.replace(/^#/, '') || (location.pathname === '/bacheca' ? '/bacheca' : '/oggi')
  const [percorso, query = ''] = h.split('?')
  return { parti: percorso.split('/').filter(Boolean), query: new URLSearchParams(query) }
}

function Guscio({ utente, condiviso }) {
  const [rotta, setRotta] = useState(leggiRotta)
  const [area, setAreaStato] = useState(() => leggi('area') || 'T')
  const [avviso, setAvviso] = useState(null)
  const [inbox, setInbox] = useState(0)
  const timer = useRef(null)
  // Il testo condiviso da un'altra app si usa una volta sola.
  const daCondividere = useRef(condiviso)
  const usaCondiviso = () => {
    const c = daCondividere.current
    daCondividere.current = null
    return c
  }

  // Passi fatti dentro l'app: servono al tasto Dentro per tornare indietro senza uscire dall'app.
  // Ogni pagina della cronologia ha un suo segno: tornando indietro si ritrova la posizione nella lista;
  // una pagina nuova parte dall'alto.
  const passi = useRef(0)
  // L'ultima pagina fuori dal quaderno Note: ritoccando il tasto Note si torna lì.
  const fuoriQuaderno = useRef('#/oggi')
  useEffect(() => {
    try { history.scrollRestoration = 'manual' } catch { /* niente */ }
    const segna = () => { const k = `${Date.now()}-${Math.random()}`; history.replaceState({ k }, ''); return k }
    let attuale = history.state?.k || segna()
    const posizioni = {}
    const ricorda = () => { posizioni[attuale] = window.scrollY }
    // La lista può arrivare dopo (dati dalla rete): riprovo per 2 secondi, smetto se tocchi lo schermo.
    let fino = 0
    const ferma = () => { fino = 0 }
    const ritorna = (y) => {
      fino = Date.now() + 2000
      const prova = () => {
        window.scrollTo(0, y)
        if (Math.abs(window.scrollY - y) > 2 && Date.now() < fino) requestAnimationFrame(prova)
      }
      prova()
    }
    const cambia = () => {
      passi.current++
      const nuova = !history.state?.k
      attuale = nuova ? segna() : history.state.k
      const r = leggiRotta()
      setRotta(r)
      // Le chat del Capo e degli agenti si aprono sempre in fondo, anche tornando indietro (ci pensano loro: sezioni.jsx).
      if (nuova || ['capo', 'agente'].includes(r.parti[0])) { fino = 0; window.scrollTo(0, 0) } else ritorna(posizioni[attuale] || 0)
    }
    window.addEventListener('scroll', ricorda, { passive: true })
    window.addEventListener('touchstart', ferma, { passive: true })
    window.addEventListener('wheel', ferma, { passive: true })
    window.addEventListener('hashchange', cambia)
    return () => {
      window.removeEventListener('scroll', ricorda)
      window.removeEventListener('touchstart', ferma)
      window.removeEventListener('wheel', ferma)
      window.removeEventListener('hashchange', cambia)
    }
  }, [])

  // Le schermate scaricate a parte: in sottofondo qualche secondo dopo l'avvio (poi restano nel telefono).
  useEffect(() => {
    const t = setTimeout(() => DA_PRECARICARE.forEach((c) => c().catch(() => {})), 4000)
    return () => clearTimeout(t)
  }, [])

  const setArea = (a) => { setAreaStato(a); scrivi('area', a) }
  // Avviso in basso; con un'azione (es. "Annulla") resta qualche secondo in più.
  const avvisa = useCallback((testo, azione = null) => {
    clearTimeout(timer.current)
    setAvviso({ testo, azione })
    timer.current = setTimeout(() => setAvviso(null), azione ? 5000 : 2600)
  }, [])
  const vai = (percorso) => { location.hash = percorso }

  // Il telefono tiene l'app aperta per ore: quando torna in primo piano dopo più di 2 minuti
  // si rileggono i dati (e se è uscita una versione nuova dell'app, si carica quella).
  const [giro, setGiro] = useState(0)
  useEffect(() => {
    let nascosta = 0
    async function cambia() {
      if (document.hidden) { nascosta = Date.now(); return }
      // Di ritorno da una telefonata partita dalla scheda persona (almeno 15 secondi, al massimo 3 ore):
      // apri la nota già collegata alla persona, così detti subito com'è andata.
      try {
        const c = JSON.parse(leggi('chiamata') || 'null')
        if (c) {
          scrivi('chiamata', '')
          const durata = Date.now() - c.ora
          if (durata > 15000 && durata < 3 * 3600e3) { location.hash = `/aggiungi?persona=${c.id}&chiamata=1`; return }
        }
      } catch { scrivi('chiamata', '') }
      if (!nascosta || Date.now() - nascosta < 120000) return
      nascosta = 0
      // Stavi correggendo qualcosa (bozza, nota, persona, messaggio…): la schermata resta com'è.
      if (haModifiche()) return
      try {
        const pagina = await (await fetch(`/?versione=${Date.now()}`, { cache: 'no-store' })).text()
        const mio = document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src')
        // Mai mentre stai scrivendo una nota.
        if (mio && !pagina.includes(mio) && !/^#\/(aggiungi|visita)/.test(location.hash)) { location.reload(); return }
      } catch { /* senza rete: si rileggono solo i dati */ }
      setGiro((g) => g + 1)
    }
    document.addEventListener('visibilitychange', cambia)
    return () => document.removeEventListener('visibilitychange', cambia)
  }, [])

  // Numero di cose nell'Inbox e di bozze da approvare. Dal 30.10.2026 non più a ogni cambio schermata (Da seguire
  // scarica fino a 500 note): al massimo una volta al minuto, e subito quando cambi area o l'app torna in primo piano (giro).
  const [bozze, setBozze] = useState(0)
  const [domande, setDomande] = useState(0)
  const [risposte, setRisposte] = useState(0)
  const [riordino, setRiordino] = useState(0)
  const [seguire, setSeguire] = useState(0)
  const [circolari, setCircolari] = useState(0)
  const [conferme, setConferme] = useState(0)
  const ultimoConto = useRef({ ora: 0, giro: -1, area: null })
  useEffect(() => {
    const u = ultimoConto.current
    if (u.giro === giro && u.area === area && Date.now() - u.ora < 60000) return
    ultimoConto.current = { ora: Date.now(), giro, area }
    // Capo: cose da confermare (le risposte e le domande si contano sotto).
    contaConferme().then(setConferme).catch(() => {})
    // Da seguire (promesse scadute + problemi fermi) e circolari non lette, solo Ceramex e G&C.
    contaDaSeguire(area).then(setSeguire).catch(() => {})
    contaCircolari(area).then(setCircolari).catch(() => {})
    // Mail con la cartella/etichetta proposta, da spostare: info@ (G&C) e Gmail (Ceramex), secondo l'area.
    if (area !== 'P') {
      let qr = sb.from('riordino_mail').select('id', { count: 'exact', head: true }).eq('stato', 'proposta').not('cartella_proposta', 'is', null)
      if (area !== 'T') qr = qr.eq('casella', area === 'C' ? 'ceramex' : 'gc')
      qr.then(({ count }) => setRiordino(count || 0))
    } else setRiordino(0)
    // Risposte degli agenti non ancora lette (schermata Agenti): solo degli agenti che si vedono nell'area scelta,
    // così il numero porta sempre a qualcosa che trovi (13.10.2026).
    sb.from('richieste_agenti').select('id', { count: 'exact', head: true }).not('risposta_il', 'is', null).is('vista_il', null)
      .in('agente', AGENTI.filter((a) => area === 'T' || a.aree.includes(area)).map((a) => a.codice))
      .then(({ count }) => setRisposte(count || 0))
    sb.from('note').select('id', { count: 'exact', head: true })
      .is('area', null).is('eliminata_il', null)
      .then(({ count }) => setInbox(count || 0))
    // Bozze da approvare dell'area scelta (G&C da info@, Ceramex dalla Gmail).
    let qb = sb.from('bozze').select('id', { count: 'exact', head: true }).eq('stato', 'proposta')
    if (area !== 'T') qb = qb.eq('area', area)
    qb.then(({ count }) => setBozze(count || 0))
    // Le domande contano come nella loro schermata: quelle dell'area scelta più quelle senza area.
    let qd = sb.from('domande').select('id', { count: 'exact', head: true }).is('risposta_il', null)
      .or(`mostra_dal.is.null,mostra_dal.lte.${new Date().toISOString()}`)
    if (area !== 'T') qd = qd.or(`area.eq.${area},area.is.null`)
    qd.then(({ count }) => setDomande(count || 0))
  }, [rotta, giro, area])

  // Note e spesa scritte senza rete (coda.js): partono all'avvio, quando torna la rete e quando riapri l'app.
  useEffect(() => {
    const manda = () => svuotaCoda().then((n) => {
      const ko = nonPartite()
      if (ko.length) {
        const cosa = ko.length === 1 ? 'Una cosa scritta senza rete non è partita' : `${ko.length} cose scritte senza rete non sono partite`
        avvisa(`${cosa} (${String(ko[0].errore).slice(0, 80)}). È ancora sul telefono.`, { etichetta: 'Riprova', fai: () => { riprovaNonPartite(); manda() } })
      } else if (n) avvisa(n === 1 ? 'Tornata la rete: ho mandato la cosa scritta senza rete' : `Tornata la rete: ho mandato le ${n} cose scritte senza rete`)
    }).catch(() => {})
    const t = setTimeout(manda, 3000)
    const visibile = () => { if (!document.hidden) manda() }
    window.addEventListener('online', manda)
    document.addEventListener('visibilitychange', visibile)
    return () => { clearTimeout(t); window.removeEventListener('online', manda); document.removeEventListener('visibilitychange', visibile) }
  }, [avvisa])

  // Sotto il tasto Capo (14.10.2026, scelta di Giovanni): chat col Capo, Domande per te, Agenti e la mappa.
  // Il numero sul tasto somma conferme da dare, risposte degli agenti da leggere e domande.
  const capo = conferme + risposte + domande
  const numeri = { conferme, risposte, domande }

  const largo = useLargo()
  const [primo, secondo] = rotta.parti
  if (primo !== 'quaderno') fuoriQuaderno.current = location.hash || '#/oggi'
  let schermata
  // Sul PC: elenco aziende a sinistra e scheda a destra, come la posta.
  if (largo && (primo === 'aziende' || primo === 'azienda')) {
    schermata = (
      <div className="diviso">
        <div className="diviso-elenco"><Aziende scelta={primo === 'azienda' ? secondo : null} /></div>
        <div className="diviso-scheda">
          {primo === 'azienda' ? <Azienda key={secondo} id={secondo} cantiere={rotta.query.get('cantiere')} /> : <p className="msg vuoto-diviso">Scegli un'azienda a sinistra.</p>}
        </div>
      </div>
    )
  } else if (largo && (primo === 'bozze' || primo === 'bozza')) {
    schermata = (
      <div className="diviso">
        <div className="diviso-elenco"><Bozze key={bozze} scelta={primo === 'bozza' ? secondo : null} /></div>
        <div className="diviso-scheda">
          {primo === 'bozza' ? <Bozza key={secondo} id={secondo} /> : <p className="msg vuoto-diviso">Scegli una bozza a sinistra.</p>}
        </div>
      </div>
    )
  } else switch (primo) {
    case 'aggiungi': schermata = <Aggiungi key={rotta.query.toString()} usaCondiviso={usaCondiviso} personaId={rotta.query.get('persona')}
      aziendaId={rotta.query.get('azienda')} chiamata={rotta.query.has('chiamata')} detta={rotta.query.has('detta')}
      cantiereId={rotta.query.get('cantiere')} temaId={rotta.query.get('tema')} areaQuaderno={rotta.query.get('area')} capo={rotta.query.has('capo')} />; break
    case 'chiedi': schermata = <Chiedi />; break
    case 'dentro': schermata = <Dentro inbox={inbox} bozze={bozze} riordino={riordino} seguire={seguire} circolari={circolari} />; break
    case 'riordino': schermata = <Riordino />; break
    case 'seguire': schermata = <Seguire />; break
    case 'circolari': schermata = <Circolari />; break
    case 'agenti': schermata = <Agenti />; break
    case 'capo': schermata = <Capo />; break
    case 'bacheca': schermata = <Bacheca />; break
    case 'ordini': schermata = <Ordini cliente={secondo || null} fabbrica={rotta.query.get('f')} />; break
    case 'agente': schermata = <Agente key={secondo} codice={secondo} />; break
    case 'inbox': schermata = <Inbox />; break
    case 'note': schermata = <ElencoNote />; break
    case 'cestino': schermata = <Cestino />; break
    case 'persone': schermata = <Persone />; break
    case 'persona': schermata = <Persona key={secondo} id={secondo} />; break
    case 'aziende': schermata = <Aziende />; break
    case 'azienda': schermata = <Azienda key={secondo} id={secondo} cantiere={rotta.query.get('cantiere')} />; break
    case 'nota': schermata = <Nota key={secondo} id={secondo} />; break
    case 'bozze': schermata = <Bozze />; break
    case 'bozza': schermata = <Bozza key={secondo} id={secondo} />; break
    case 'mail': schermata = <Mail key={secondo} chiave={secondo} />; break
    case 'domande': schermata = <Domande />; break
    case 'gemelli': schermata = <Gemelli />; break
    case 'liste': schermata = <Liste key={rotta.query.toString()} scelta={rotta.query.has('spesa') ? 'spesa' : null} />; break
    case 'garanzie': schermata = <Garanzie />; break
    case 'sveglie': schermata = <Sveglie />; break
    case 'quaderno': schermata = <Quaderno parti={rotta.parti.slice(1)} query={rotta.query} />; break
    case 'rubrica': schermata = <Rubrica key={secondo || 'elenco'} parti={rotta.parti.slice(1)} />; break
    case 'notifiche': schermata = <Notifiche />; break
    case 'visita': schermata = <Visita key={secondo} id={secondo} />; break
    case 'whatsapp': schermata = secondo === 'modelli' ? <ModelliWhatsApp /> : secondo === 'collega' ? <CollegaWhatsApp /> : secondo ?<ChatContatto key={secondo} waId={secondo} /> : <ChatWhatsApp />; break
    default: schermata = <Oggi inbox={inbox} bozze={bozze} domande={domande} risposte={risposte} riordino={riordino} seguire={seguire} conferme={conferme} />
  }
  const sottoCapo = ['capo', 'domande', 'agenti', 'agente', 'bacheca'].includes(primo)
  const tasto = sottoCapo ? 'capo' : ['oggi', 'aggiungi', 'chiedi'].includes(primo) ? primo : primo ? null : 'oggi'
  const sezioneLato = primo === 'azienda' ? 'aziende' : primo === 'persona' ? 'persone' : primo === 'bozza' ? 'bozze'
    : sottoCapo ? 'capo' : primo || 'oggi'

  // Ritoccando Oggi quando ci sei già: torna in cima alla pagina.
  const inCima = (e) => {
    if (tasto !== 'oggi') return
    e.preventDefault()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function esci() {
    scrivi('impronta-rimandata', '')
    await sb.auth.signOut()
  }

  return (
    <AppCtx.Provider value={{ area, setArea, avvisa, vai, utente, numeri }}>
      {/* Menu a sinistra: si vede solo sul PC (stile.css). */}
      <nav className="lato" aria-label="Menu">
        <a href="#/oggi" className="marchio">Second Brain</a>
        <a href="#/aggiungi" className={'lato-aggiungi' + (sezioneLato === 'aggiungi' ? ' attivo' : '')}>
          <Icona nome="piu" size={20} /><span>Aggiungi</span>
        </a>
        {[['oggi', 'Oggi'], ['chiedi', 'Chiedi'], ['capo', 'Capo'], ['quaderno', 'Note'], null, ['aziende', 'Aziende'], ['seguire', 'Da seguire'], ['bozze', 'Bozze'], ['riordino', 'Riordino casella'], ['ordini', 'Ordini'], ['circolari', 'Circolari'], ['persone', 'Persone'], ['rubrica', 'Rubrica'], ['gemelli', 'Gemelli'], ['liste', 'Liste'], ['garanzie', 'Garanzie'], ['sveglie', 'Sveglie'], ['whatsapp', 'WhatsApp'],
          ['inbox', 'Inbox'], ['note', 'Tutte le note'], ['notifiche', 'Notifiche'], ['cestino', 'Cestino']]
          .filter((v) => !v || voceVisibile(VOCI_DENTRO.find((x) => x.chiave === v[0]) || {}, area)).map((v, i) => v ? (
          <a key={v[0]} href={`#/${v[0]}`} className={'lato-voce' + (sezioneLato === v[0] ? ' attivo' : '')}
            onClick={v[0] === 'oggi' ? inCima : undefined}>
            <Icona nome={v[0] === 'chiedi' ? 'cerca' : v[0]} size={20} /><span>{v[1]}</span>
            {v[0] === 'inbox' && inbox > 0 && <span className="lato-badge">{inbox}</span>}
            {v[0] === 'bozze' && bozze > 0 && <span className="lato-badge">{bozze}</span>}
            {v[0] === 'riordino' && riordino > 0 && <span className="lato-badge">{riordino}</span>}
            {v[0] === 'seguire' && seguire > 0 && <span className="lato-badge">{seguire}</span>}
            {v[0] === 'circolari' && circolari > 0 && <span className="lato-badge">{circolari}</span>}
            {v[0] === 'capo' && capo > 0 && <span className="lato-badge">{capo}</span>}
          </a>
        ) : <hr key={i} />)}
        <button type="button" className="lato-voce lato-esci" onClick={esci}><Icona nome="esci" size={20} /><span>Esci</span></button>
      </nav>

      <header className="barra">
        <div className="interruttore" role="group" aria-label="Aree"
          style={{ '--i': ['T', ...AREE.map((a) => a.codice)].indexOf(area), '--cur': area === 'T' ? 'var(--testo)' : areaDa(area).colore }}>
          <span className="cursore" aria-hidden="true" />
          <button type="button" className={area === 'T' ? 'attivo' : ''} onClick={() => setArea('T')}>Tutte</button>
          {AREE.map((a) => (
            <button key={a.codice} type="button" style={{ '--c': a.colore }}
              className={'area' + (area === a.codice ? ' attivo' : '')}
              onClick={() => setArea(a.codice)} aria-label={a.nome} title={a.nome}>
              {LOGHI[a.codice] ? <img className="logo-area" src={LOGHI[a.codice]} alt="" /> : a.codice}
            </button>
          ))}
        </div>
        {/* Quaderno Note (13.10.2026): dove prima c'era il tasto Dentro. Sul PC è nel menu a sinistra. */}
        {/* Ritoccato quando sei già nel quaderno: torni dov'eri prima di entrarci (come il tasto Dentro). */}
        <a href="#/quaderno" className={'tasto-dentro' + (primo === 'quaderno' ? ' attivo' : '')} aria-label={primo === 'quaderno' ? 'Chiudi le Note' : 'Quaderno Note'} title="Note"
          onClick={(e) => {
            if (primo !== 'quaderno') return
            e.preventDefault()
            vai(fuoriQuaderno.current)
          }}>
          <Icona nome="quaderno" />
        </a>
      </header>

      {/* Nuovo "giro" = la schermata si rimonta e rilegge i dati (Aggiungi no: perderesti il testo). */}
      <main key={primo === 'aggiungi' || primo === 'visita' ? primo : giro}><Suspense fallback={<Attesa />}>{schermata}</Suspense></main>

      <nav className="tasti">
        <a href="#/oggi" className={tasto === 'oggi' ? 'attivo' : ''} onClick={inCima}>
          <Icona nome="oggi" /><span>Oggi</span>
        </a>
        {/* Dentro accanto a Oggi (scelta di Giovanni, 13.10.2026). Ritoccato quando sei già in Dentro: torna dove eri (o a Oggi). */}
        <a href="#/dentro" className={'tasto-sotto-dentro' + (primo === 'dentro' ? ' attivo' : '')} aria-label={primo === 'dentro' ? 'Chiudi Dentro' : 'Dentro'}
          onClick={(e) => {
            if (primo !== 'dentro') return
            e.preventDefault()
            if (passi.current > 0) history.back()
            else vai('#/oggi')
          }}>
          <span className="icona-badge"><Icona nome="dentro" />{inbox > 0 && <span className="badge">{inbox}</span>}</span>
          <span>Dentro</span>
        </a>
        <a href="#/aggiungi" className={'aggiungi' + (tasto === 'aggiungi' ? ' attivo' : '')} aria-label="Aggiungi">
          <span className="alone" aria-hidden="true" />
          <span className="anello" aria-hidden="true" />
          <span className="cuore"><Icona nome="piu" size={28} /></span>
        </a>
        <a href="#/chiedi" className={tasto === 'chiedi' ? 'attivo' : ''}>
          <Icona nome="cerca" /><span>Chiedi</span>
        </a>
        {/* Capo (13.10.2026): l'agente a cui scrivi o detti; nel posto che era libero accanto a Chiedi. */}
        <a href="#/capo" className={tasto === 'capo' ? 'attivo' : ''}>
          <span className="icona-badge"><Icona nome="capo" />{capo > 0 && <span className="badge">{capo}</span>}</span>
          <span>Capo</span>
        </a>
      </nav>

      {avviso && (
        <div className={'avviso' + (avviso.azione ? ' con-azione' : '')} role="status">
          {avviso.testo}
          {avviso.azione && (
            <button type="button" onClick={() => { clearTimeout(timer.current); setAvviso(null); avviso.azione.fai() }}>
              {avviso.azione.etichetta}
            </button>
          )}
        </div>
      )}
    </AppCtx.Provider>
  )
}

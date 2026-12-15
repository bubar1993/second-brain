import { useEffect, useState } from 'react'
import { sb } from './supabase'

// Pagina /oauth/consent: un'app AI (Claude o Muse di Meta, connettore "Second Brain", solo lettura) chiede il permesso di leggere.
// Supabase manda qui con ?authorization_id=… dopo che Giovanni è entrato con l'impronta.
// Si accetta solo se si torna a claude.ai / claude.com o all'indirizzo esatto di Muse (12.12.2026, ok di Giovanni,
// antagonista): qualsiasi altro sito viene rifiutato.
const SITI_OK = ['claude.ai', 'claude.com']
const MUSE = 'https://agent.meta.ai/api/hatch/oauth/callback'
const sitoOk = (url) => {
  try {
    const u = new URL(url)
    if (u.origin + u.pathname === MUSE) return true
    return SITI_OK.some((s) => u.hostname === s || u.hostname.endsWith('.' + s))
  } catch { return false }
}
const nomeRitorno = (url) => {
  try { const u = new URL(url); return u.origin + u.pathname === MUSE ? 'agent.meta.ai (Muse di Meta)' : u.hostname } catch { return '?' }
}

export default function Consenso() {
  const id = new URLSearchParams(location.search).get('authorization_id')
  const [dati, setDati] = useState(null)
  const [errore, setErrore] = useState(id ? null : 'Richiesta senza codice.')
  const [occupato, setOccupato] = useState(false)
  const [giaCollegato, setGiaCollegato] = useState(null)

  useEffect(() => {
    if (!id) return
    sb.auth.oauth.getAuthorizationDetails(id).then(({ data, error }) => {
      if (error) return setErrore(error.message)
      // Già acconsentito prima (12.12.2026, antagonista): non si torna più da soli all'app. Si mostra la pagina e
      // Giovanni preme "Torna all'app": così un link mandato da un estraneo non basta, serve un suo tocco.
      // Se preme Annulla, il codice nell'indirizzo non arriva mai all'app e nessun token parte.
      if (data.redirect_url && !data.authorization_id) {
        if (sitoOk(data.redirect_url)) setGiaCollegato(data.redirect_url)
        else setErrore('Richiesta da un sito sconosciuto: rifiutata.')
        return
      }
      setDati(data)
    })
  }, [id])

  if (giaCollegato) return (
    <div className="schermata consenso">
      <h1>App AI già collegata</h1>
      <p>Questa app ({nomeRitorno(giaCollegato)}) ha già il permesso di <b>leggere</b> il tuo second brain e i gestionali G&C e Ceramex.</p>
      <p className="msg">Continua solo se hai appena premuto "Collega" in Claude o in Muse sul TUO telefono o PC. Se ti è arrivato un link da qualcuno: Annulla.</p>
      <div className="consenso-tasti">
        <button type="button" className="tasto-grande" onClick={() => { location.href = giaCollegato }}>Torna all'app</button>
        <button type="button" className="tasto-piccolo" onClick={() => { location.href = '/' }}>Annulla</button>
      </div>
    </div>
  )

  async function decidi(si) {
    setOccupato(true)
    const r = si && sitoOk(dati.redirect_uri)
      ? await sb.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true })
      : await sb.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true })
    if (r.error) { setErrore(r.error.message); setOccupato(false); return }
    if (sitoOk(r.data.redirect_url)) location.href = r.data.redirect_url
    else location.href = '/'
  }

  const fidato = dati && sitoOk(dati.redirect_uri)
  return (
    <div className="schermata consenso">
      <h1>Collegare un'app AI?</h1>
      {errore && <p className="msg rosso">{errore}</p>}
      {!errore && !dati && <p className="msg">Controllo la richiesta…</p>}
      {dati && (
        <>
          <p><b>{dati.client?.name || 'Un programma'}</b> chiede di <b>leggere</b> il tuo second brain
            (note, schede di ditte e persone, appuntamenti, promemoria, ordini Ceramex, mail G&C e WhatsApp), il gestionale G&C
            (clienti, cantieri, offerte, fatture, pagamenti, ordini fornitore, costi e prezzi d'acquisto) e il gestionale Ceramex
            (mail con i prezzi dati ai clienti, offerte, fatture e incassi, spese, conto economico con i salari).</p>
          <p className="nota-piccola">Codice del programma: {dati.client?.id || dati.client?.client_id || '?'}</p>
          <p className="nota-piccola">Solo lettura: non può scrivere, cambiare o cancellare niente. Puoi scollegarlo quando vuoi dalle impostazioni dell'app (Claude o Muse).</p>
          <p className="nota-piccola">Torna a: {fidato ? nomeRitorno(dati.redirect_uri) : dati.redirect_uri}</p>
          <p className="msg">Consenti solo se hai appena premuto "Collega" in Claude o in Muse sul TUO telefono o PC. Se ti è arrivato un link da qualcuno: Rifiuta.</p>
          {!fidato && <p className="msg rosso">Questo indirizzo non è né Claude né Muse: la richiesta non si può accettare.</p>}
          <div className="consenso-tasti">
            <button type="button" className="tasto-grande" disabled={occupato || !fidato} onClick={() => decidi(true)}>Consenti</button>
            <button type="button" className="tasto-piccolo" disabled={occupato} onClick={() => decidi(false)}>Rifiuta</button>
          </div>
        </>
      )}
    </div>
  )
}

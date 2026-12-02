-- Ordini di tre fabbriche (02.12.2026, ok di Giovanni): Marazzi Group (Marazzi e Ragno), Marazzi Poland, Flaviker.
-- La tabella resta ordini_marazzi (la usano routine, guardiano e agenti). fabbrica la scrive solo la funzione
-- ordini-marazzi. recupero = conferma vecchia presa una volta sola (Flaviker e Poland da settembre 2026): la routine
-- la legge dopo quelle nuove e il guardiano non la conta. Da oggi le conferme non fanno più note nelle schede:
-- stanno solo nella pagina Ordini (scelta di Giovanni).
set lock_timeout = '5s';

alter table public.ordini_marazzi
  add column fabbrica text not null default 'marazzi' check (fabbrica in ('marazzi', 'poland', 'flaviker')),
  add column recupero boolean not null default false;

create index ordini_marazzi_fabbrica_idx on public.ordini_marazzi (fabbrica, data desc);
drop index if exists public.ordini_marazzi_stato_idx;
create index ordini_marazzi_stato_idx on public.ordini_marazzi (recupero, data) where stato = 'da_leggere';

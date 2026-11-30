-- Campioni: basta "Spedito" (richiesta di Giovanni, 30.11.2026).
-- Prima: da_spedire → in_viaggio → arrivato, con due tocchi ("Spedito" e poi "Arrivato").
-- Adesso: da_spedire → spedito, e il campione è chiuso.
-- Solo in aggiunta: i vecchi valori restano ammessi, così un'app vecchia rimasta in memoria sul telefono
-- o un giro della routine a metà non danno errore. Le righe 'arrivato' restano come sono (è la verità).
-- Per tornare indietro: update campioni set stato = 'in_viaggio' where stato = 'spedito'; poi rimettere il check di prima.

alter table public.campioni drop constraint campioni_stato_check;
alter table public.campioni add constraint campioni_stato_check
  check (stato in ('da_spedire', 'spedito', 'annullato', 'in_viaggio', 'arrivato'));

update public.campioni set stato = 'spedito' where stato = 'in_viaggio';

select stato, count(*) n from public.campioni group by 1 order by 1;

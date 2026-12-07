-- Integração com o CRM (rodar uma vez no SQL Editor do Supabase).
alter table contracts add column if not exists "crmReservaId" varchar(64);
alter table contracts add column if not exists "imovelCodigo" varchar(50);
alter table contracts add column if not exists "corretorNome" varchar(255);
create unique index if not exists contracts_crm_reserva_id_unique on contracts ("crmReservaId");

-- Integração com o CRM (rodar uma vez no SQL Editor do Supabase).
alter table contracts add column if not exists "crmReservaId" varchar(64);
alter table contracts add column if not exists "imovelCodigo" varchar(50);
alter table contracts add column if not exists "corretorNome" varchar(255);
-- Imóvel no contrato
alter table contracts add column if not exists "iptu" decimal(12,2);
alter table contracts add column if not exists "proprietarioTelefone" varchar(20);
alter table contracts add column if not exists "imovelDados" jsonb;
-- Ciclo com o CRM: dados do contrato, versão dos dados e cancelamento
alter type contract_status add value if not exists 'cancelado';
alter table contracts add column if not exists "contratoDados" jsonb;
alter table contracts add column if not exists "crmVersao" integer default 1;
alter table contracts add column if not exists "canceladoEm" timestamp;
alter table contracts add column if not exists "canceladoMotivo" varchar(255);
create unique index if not exists contracts_crm_reserva_id_unique on contracts ("crmReservaId");

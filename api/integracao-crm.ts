// Integração com o CRM Globank.
// O CRM é o dono de reservas, chaves e agenda. Quando uma reserva é assinada lá,
// o CRM chama POST /api/integracao/reservas-assinadas e o ERP cria o contrato (uma vez só por reserva).
// O CRM consulta GET /api/integracao/contratos?crmReservaId=... para mostrar a situação do contrato.
// Autenticação: header "Authorization: Bearer <CRM_INTEGRATION_SECRET>".

import { timingSafeEqual } from "crypto";
import { eq, inArray } from "drizzle-orm";
import type { Express, Request, Response, NextFunction } from "express";
import { contracts, type ContratoDados, type ImovelDados } from "../drizzle/schema";
import { getDb } from "./db";

const STATUS_LABEL: Record<string, string> = {
  pendente_elaboracao: "Pendente elaboração",
  em_elaboracao: "Em elaboração",
  contrato_enviado: "Contrato enviado",
  contrato_assinado: "Contrato assinado",
  troca_titularidade_pagamento: "Troca de titularidade",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

/** Enquanto o contrato está nestas situações, o CRM ainda pode corrigir os dados ou cancelar. */
export const EDITAVEL = ["pendente_elaboracao", "em_elaboracao"];
/** Depois destas, cancelar só por distrato no próprio ERP. */
export const NAO_CANCELA = ["contrato_assinado", "troca_titularidade_pagamento", "concluido"];

export type ReservaAssinada = {
  crmReservaId: string;
  clienteNome: string;
  clienteTelefone: string | null;
  clienteEmail: string | null;
  imovelCodigo: string | null;
  endereco: string | null;
  cep: string | null;
  valorAluguel: number | null;
  condominio: number | null;
  iptu: number | null;
  garantia: string | null;
  locacaoTipo: "residencial" | "comercial" | null;
  proprietario: string | null;
  proprietarioTelefone: string | null;
  imovel: ImovelDados | null;
  contrato: ContratoDados | null;
  payloadVersion: number;
  corretorNome: string | null;
  dataInicio: string | null;
  observacoes: string | null;
};

const txt = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const inteiro = (v: unknown) => {
  const n = num(v);
  return n == null ? null : Math.round(n);
};

/** Características do imóvel: só os campos conhecidos, cada um limpo. Nada útil → null. */
export function imovelDados(v: unknown): ImovelDados | null {
  if (!v || typeof v !== "object") return null;
  const b = v as Record<string, unknown>;
  const d: ImovelDados = {
    tipo: txt(b.tipo, 100), bairro: txt(b.bairro, 120), cidade: txt(b.cidade, 120),
    quartos: inteiro(b.quartos), suites: inteiro(b.suites), banheiros: inteiro(b.banheiros), vagas: inteiro(b.vagas), areaM2: num(b.areaM2),
  };
  return Object.values(d).some((x) => x != null) ? d : null;
}

const QUEM = ["locatario", "locador"] as const;
const INDICES = ["igpm", "ipca", "ivar", "inpc", "outro"];
const quem = (v: unknown) => (QUEM.includes(v as (typeof QUEM)[number]) ? (v as (typeof QUEM)[number]) : null);

/** Dados do contrato: só os campos conhecidos, cada um limpo. Nada útil → null. */
export function contratoDados(v: unknown): ContratoDados | null {
  if (!v || typeof v !== "object") return null;
  const b = v as Record<string, unknown>;
  const prazo = inteiro(b.prazoMeses), venc = inteiro(b.diaVencimento);
  const indice = txt(b.indiceReajuste, 10);
  const d: ContratoDados = {
    matriculaRI: txt(b.matriculaRI, 60), cartorioRI: txt(b.cartorioRI, 160), inscricaoIptu: txt(b.inscricaoIptu, 60), unidade: txt(b.unidade, 80),
    prazoMeses: prazo != null && prazo >= 1 && prazo <= 240 ? prazo : null,
    diaVencimento: venc != null && venc >= 1 && venc <= 31 ? venc : null,
    indiceReajuste: indice && INDICES.includes(indice) ? indice : null,
    condominioPor: quem(b.condominioPor), iptuPor: quem(b.iptuPor),
  };
  return Object.values(d).some((x) => x != null) ? d : null;
}

/** Valida o corpo enviado pelo CRM. Devolve a reserva ou a lista de problemas. */
export function validarReserva(body: unknown): { ok: true; r: ReservaAssinada } | { ok: false; erros: string[] } {
  const b = (body ?? {}) as Record<string, unknown>;
  const erros: string[] = [];
  const crmReservaId = txt(b.crmReservaId, 64);
  const clienteNome = txt(b.clienteNome, 255);
  if (!crmReservaId) erros.push("crmReservaId é obrigatório");
  if (!clienteNome) erros.push("clienteNome é obrigatório");
  const tipo = txt(b.locacaoTipo, 20);
  if (tipo && tipo !== "residencial" && tipo !== "comercial") erros.push("locacaoTipo deve ser residencial ou comercial");
  const dataInicio = txt(b.dataInicio, 40);
  if (dataInicio && Number.isNaN(Date.parse(dataInicio))) erros.push("dataInicio inválida");
  if (erros.length) return { ok: false, erros };
  return {
    ok: true,
    r: {
      crmReservaId: crmReservaId!,
      clienteNome: clienteNome!,
      clienteTelefone: txt(b.clienteTelefone, 20),
      clienteEmail: txt(b.clienteEmail, 255),
      imovelCodigo: txt(b.imovelCodigo, 50),
      endereco: txt(b.endereco, 1000),
      cep: txt(b.cep, 20),
      valorAluguel: num(b.valorAluguel),
      condominio: num(b.condominio),
      iptu: num(b.iptu),
      garantia: txt(b.garantia, 100),
      locacaoTipo: (tipo as ReservaAssinada["locacaoTipo"]) ?? null,
      proprietario: txt(b.proprietario, 255),
      proprietarioTelefone: txt(b.proprietarioTelefone, 20),
      imovel: imovelDados(b.imovel),
      contrato: contratoDados(b.contrato),
      payloadVersion: inteiro(b.payloadVersion) ?? 1,
      corretorNome: txt(b.corretorNome, 255),
      dataInicio,
      observacoes: txt(b.observacoes, 4000),
    },
  };
}

/** Confere o segredo compartilhado sem vazar tempo de comparação. */
export function segredoConfere(header: string | undefined, segredo: string | undefined): boolean {
  if (!segredo || segredo.length < 24 || !header?.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(segredo);
  return a.length === b.length && timingSafeEqual(a, b);
}

function exigirSegredo(req: Request, res: Response, next: NextFunction) {
  if (!process.env.CRM_INTEGRATION_SECRET) {
    res.status(503).json({ error: "Integração com o CRM não configurada" });
    return;
  }
  if (!segredoConfere(req.headers.authorization, process.env.CRM_INTEGRATION_SECRET)) {
    res.status(401).json({ error: "Não autorizado" });
    return;
  }
  next();
}

/** Reenvio do CRM: versão mais nova e contrato em elaboração → atualiza; versão velha → ignora; contrato adiantado → recusa. */
export function decidirReenvio(c: { status: string | null; crmVersao: number | null }, versao: number): "atualizar" | "ignorar" | "recusar" {
  if (versao <= (c.crmVersao ?? 1)) return "ignorar";
  return EDITAVEL.includes(c.status ?? "pendente_elaboracao") ? "atualizar" : "recusar";
}

const situacao = (c: typeof contracts.$inferSelect) => ({
  contratoId: c.id,
  crmReservaId: c.crmReservaId,
  status: c.status,
  statusLabel: STATUS_LABEL[c.status ?? ""] ?? c.status,
  dataInicioContrato: c.dataInicioContrato,
  atualizadoEm: c.updatedAt,
  versao: c.crmVersao,
  canceladoMotivo: c.canceladoMotivo,
});

export function registerIntegracaoCrm(app: Express) {
  app.post("/api/integracao/reservas-assinadas", exigirSegredo, async (req, res) => {
    const v = validarReserva(req.body);
    if (!v.ok) {
      res.status(422).json({ error: "Dados inválidos", detalhes: v.erros });
      return;
    }
    const db = await getDb();
    if (!db) {
      res.status(503).json({ error: "Banco indisponível" });
      return;
    }
    const r = v.r;
    const campos = {
      clientName: r.clienteNome,
      clientPhone: r.clienteTelefone,
      clientEmail: r.clienteEmail,
      imovelCodigo: r.imovelCodigo,
      endereco: r.endereco,
      cep: r.cep,
      valorAluguel: r.valorAluguel != null ? r.valorAluguel.toFixed(2) : null,
      condominio: r.condominio != null ? r.condominio.toFixed(2) : null,
      iptu: r.iptu != null ? r.iptu.toFixed(2) : null,
      garantia: r.garantia,
      locacaoTipo: r.locacaoTipo,
      proprietario: r.proprietario,
      proprietarioTelefone: r.proprietarioTelefone,
      imovelDados: r.imovel,
      contratoDados: r.contrato,
      corretorNome: r.corretorNome,
      dataInicioContrato: r.dataInicio ? new Date(r.dataInicio) : null,
      observacoes: r.observacoes,
    };
    try {
      // Primeira vez: cria. A mesma reserva reenviada não cria outro contrato.
      const inseridos = await db
        .insert(contracts)
        .values({ crmReservaId: r.crmReservaId, crmVersao: r.payloadVersion, ...campos })
        .onConflictDoNothing({ target: contracts.crmReservaId })
        .returning();
      if (inseridos.length) {
        res.status(201).json({ criado: true, ...situacao(inseridos[0]) });
        return;
      }
      const [c] = await db.select().from(contracts).where(eq(contracts.crmReservaId, r.crmReservaId)).limit(1);
      const decisao = decidirReenvio(c, r.payloadVersion);
      if (decisao === "recusar") {
        res.status(409).json({ error: "Contrato não aceita alterações nesta situação", ...situacao(c) });
        return;
      }
      if (decisao === "ignorar") {
        res.status(200).json({ criado: false, ...situacao(c) });
        return;
      }
      const [atualizado] = await db
        .update(contracts)
        .set({ ...campos, crmVersao: r.payloadVersion, updatedAt: new Date() })
        .where(eq(contracts.id, c.id))
        .returning();
      res.status(200).json({ criado: false, atualizado: true, ...situacao(atualizado) });
    } catch (e) {
      console.error("[Integração CRM] falha ao gravar reserva", r.crmReservaId, e);
      res.status(500).json({ error: "Falha ao gravar o contrato" });
    }
  });

  app.post("/api/integracao/reservas/:crmReservaId/cancelar", exigirSegredo, async (req, res) => {
    const id = txt(req.params.crmReservaId, 64);
    const motivo = txt((req.body ?? {}).motivo, 255) ?? "Cancelado pelo CRM";
    const db = await getDb();
    if (!db) {
      res.status(503).json({ error: "Banco indisponível" });
      return;
    }
    const [c] = id ? await db.select().from(contracts).where(eq(contracts.crmReservaId, id)).limit(1) : [];
    if (!c) {
      res.status(404).json({ error: "Contrato não encontrado" });
      return;
    }
    if (c.status === "cancelado") {
      res.json(situacao(c));
      return;
    }
    if (NAO_CANCELA.includes(c.status ?? "")) {
      res.status(409).json({ error: "Contrato já assinado: faça o distrato no ERP", ...situacao(c) });
      return;
    }
    const [cancelado] = await db
      .update(contracts)
      .set({ status: "cancelado", canceladoEm: new Date(), canceladoMotivo: motivo, updatedAt: new Date() })
      .where(eq(contracts.id, c.id))
      .returning();
    res.json(situacao(cancelado));
  });

  app.get("/api/integracao/contratos", exigirSegredo, async (req, res) => {
    const raw = req.query.crmReservaId;
    const ids = (Array.isArray(raw) ? raw : [raw])
      .flatMap((x) => (typeof x === "string" ? x.split(",") : []))
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 100);
    if (!ids.length) {
      res.status(422).json({ error: "Informe crmReservaId" });
      return;
    }
    const db = await getDb();
    if (!db) {
      res.status(503).json({ error: "Banco indisponível" });
      return;
    }
    const rows = await db.select().from(contracts).where(inArray(contracts.crmReservaId, ids));
    res.json({ contratos: rows.map(situacao) });
  });
}

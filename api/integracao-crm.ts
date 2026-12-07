// Integração com o CRM Globank.
// O CRM é o dono de reservas, chaves e agenda. Quando uma reserva é assinada lá,
// o CRM chama POST /api/integracao/reservas-assinadas e o ERP cria o contrato (uma vez só por reserva).
// O CRM consulta GET /api/integracao/contratos?crmReservaId=... para mostrar a situação do contrato.
// Autenticação: header "Authorization: Bearer <CRM_INTEGRATION_SECRET>".

import { timingSafeEqual } from "crypto";
import { eq, inArray } from "drizzle-orm";
import type { Express, Request, Response, NextFunction } from "express";
import { contracts, type ImovelDados } from "../drizzle/schema";
import { getDb } from "./db";

const STATUS_LABEL: Record<string, string> = {
  pendente_elaboracao: "Pendente elaboração",
  em_elaboracao: "Em elaboração",
  contrato_enviado: "Contrato enviado",
  contrato_assinado: "Contrato assinado",
  troca_titularidade_pagamento: "Troca de titularidade",
  concluido: "Concluído",
};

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

const situacao = (c: typeof contracts.$inferSelect) => ({
  contratoId: c.id,
  crmReservaId: c.crmReservaId,
  status: c.status,
  statusLabel: STATUS_LABEL[c.status ?? ""] ?? c.status,
  dataInicioContrato: c.dataInicioContrato,
  atualizadoEm: c.updatedAt,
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
    try {
      // Idempotente: a mesma reserva reenviada não cria outro contrato.
      const inseridos = await db
        .insert(contracts)
        .values({
          crmReservaId: r.crmReservaId,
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
          corretorNome: r.corretorNome,
          dataInicioContrato: r.dataInicio ? new Date(r.dataInicio) : null,
          observacoes: r.observacoes,
        })
        .onConflictDoNothing({ target: contracts.crmReservaId })
        .returning();
      const criado = inseridos.length > 0;
      const [c] = criado ? inseridos : await db.select().from(contracts).where(eq(contracts.crmReservaId, r.crmReservaId)).limit(1);
      res.status(criado ? 201 : 200).json({ criado, ...situacao(c) });
    } catch (e) {
      console.error("[Integração CRM] falha ao gravar reserva", r.crmReservaId, e);
      res.status(500).json({ error: "Falha ao gravar o contrato" });
    }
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

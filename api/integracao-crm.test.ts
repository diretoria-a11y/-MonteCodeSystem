import { describe, expect, it } from "vitest";
import { contratoDados, decidirReenvio, imovelDados, segredoConfere, validarReserva } from "./integracao-crm";

const SEGREDO = "x".repeat(32);

describe("integração CRM", () => {
  it("aceita a reserva mínima e limpa os campos", () => {
    const v = validarReserva({ crmReservaId: " abc ", clienteNome: "Cliente Teste", valorAluguel: "1500.5", condominio: -3, locacaoTipo: "residencial" });
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.r.crmReservaId).toBe("abc");
      expect(v.r.valorAluguel).toBe(1500.5);
      expect(v.r.condominio).toBeNull();
      expect(v.r.locacaoTipo).toBe("residencial");
    }
  });

  it("guarda o imóvel no contrato: IPTU, telefone do proprietário e características", () => {
    const v = validarReserva({
      crmReservaId: "r1", clienteNome: "Cliente", iptu: 1234.56, proprietarioTelefone: "5538988887777",
      imovel: { tipo: "Apartamento", bairro: "Centro", cidade: "Montes Claros", quartos: 3, vagas: "1", areaM2: 98.5, extra: "ignorado" },
    });
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.r.iptu).toBe(1234.56);
      expect(v.r.proprietarioTelefone).toBe("5538988887777");
      expect(v.r.imovel).toEqual({ tipo: "Apartamento", bairro: "Centro", cidade: "Montes Claros", quartos: 3, suites: null, banheiros: null, vagas: 1, areaM2: 98.5 });
    }
    expect(imovelDados({})).toBeNull();
    expect(imovelDados("x")).toBeNull();
  });

  it("dados do contrato: limpa e descarta valores fora da faixa", () => {
    expect(contratoDados({ matriculaRI: " 12.345 ", prazoMeses: 30, diaVencimento: 40, indiceReajuste: "ipca", condominioPor: "locatario", iptuPor: "x" }))
      .toEqual({ matriculaRI: "12.345", cartorioRI: null, inscricaoIptu: null, unidade: null, prazoMeses: 30, diaVencimento: null, indiceReajuste: "ipca", condominioPor: "locatario", iptuPor: null });
    expect(contratoDados({ indiceReajuste: "dolar" })).toBeNull();
    const v = validarReserva({ crmReservaId: "r1", clienteNome: "C", payloadVersion: 3 });
    expect(v.ok && v.r.payloadVersion).toBe(3);
  });

  it("reenvio: atualiza versão nova em elaboração, ignora velha, recusa contrato adiantado", () => {
    expect(decidirReenvio({ status: "em_elaboracao", crmVersao: 1 }, 2)).toBe("atualizar");
    expect(decidirReenvio({ status: "pendente_elaboracao", crmVersao: null }, 2)).toBe("atualizar");
    expect(decidirReenvio({ status: "em_elaboracao", crmVersao: 2 }, 2)).toBe("ignorar");
    expect(decidirReenvio({ status: "contrato_assinado", crmVersao: 1 }, 2)).toBe("recusar");
    expect(decidirReenvio({ status: "cancelado", crmVersao: 1 }, 2)).toBe("recusar");
  });

  it("recusa sem id, sem cliente, tipo ou data inválidos", () => {
    const v = validarReserva({ locacaoTipo: "rural", dataInicio: "ontem" });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.erros).toHaveLength(4);
  });

  it("confere o segredo", () => {
    expect(segredoConfere(`Bearer ${SEGREDO}`, SEGREDO)).toBe(true);
    expect(segredoConfere(`Bearer ${SEGREDO}y`, SEGREDO)).toBe(false);
    expect(segredoConfere(SEGREDO, SEGREDO)).toBe(false);
    expect(segredoConfere(undefined, SEGREDO)).toBe(false);
    expect(segredoConfere("Bearer curto", "curto")).toBe(false); // segredo fraco nunca vale
  });
});

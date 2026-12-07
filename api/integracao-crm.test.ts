import { describe, expect, it } from "vitest";
import { segredoConfere, validarReserva } from "./integracao-crm";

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

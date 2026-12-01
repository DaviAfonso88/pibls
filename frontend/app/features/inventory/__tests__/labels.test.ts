import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { INVENTORY_UNITS, formatQuantity } from "../labels";
import { inventoryMessages, inventoryRuleMessages } from "../messages";

// O Vite reescreve `new URL("literal", import.meta.url)` em endereço http; por isso o caminho sai de fileURLToPath.
const here = dirname(fileURLToPath(import.meta.url));
const business = readFileSync(
  resolve(here, "../../../../../backend/lang/pt_BR/business.php"),
  "utf8",
);

const NBSP = String.fromCharCode(0x00a0);

describe("quantidade com unidade", () => {
  it("usa o singular só para uma", () => {
    expect(formatQuantity(1, "PACOTE")).toBe(`1${NBSP}pacote`);
    expect(formatQuantity(0, "PACOTE")).toBe(`0${NBSP}pacotes`);
    expect(formatQuantity(30, "GALAO")).toBe(`30${NBSP}galões`);
  });

  it("separa o milhar em pt-BR", () => {
    expect(formatQuantity(1200, "UNIDADE")).toBe(`1.200${NBSP}unidades`);
  });

  it("tem singular e plural para toda unidade", () => {
    for (const unit of INVENTORY_UNITS) {
      expect(formatQuantity(1, unit)).not.toBe(formatQuantity(2, unit).replace("2", "1"));
    }
  });
});

describe("textos do almoxarifado x textos do backend", () => {
  it.each(Object.entries(inventoryRuleMessages))(
    "BR-090 a BR-100: %s existe em business.php",
    (_rule, text) => {
      expect(business).toContain(`'${text}'`);
    },
  );

  it("BR-099 conta os itens a repor no singular e no plural", () => {
    expect(inventoryMessages.restockCard(1)).toBe("1 item precisa de reposição");
    expect(inventoryMessages.restockCard(4)).toBe("4 itens precisam de reposição");
  });
});

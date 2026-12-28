import { test } from "node:test";
import assert from "node:assert/strict";
import { COLOMBIA_DEPARTMENTS } from "../src/data/colombia.ts";

const find = (name) => COLOMBIA_DEPARTMENTS.find((d) => d.name === name);

test("colombia: 32 departamentos más Bogotá D.C., sin nombres repetidos", () => {
  assert.equal(COLOMBIA_DEPARTMENTS.length, 33);
  const names = COLOMBIA_DEPARTMENTS.map((d) => d.name);
  assert.equal(new Set(names).size, names.length);
});

test("colombia: todo departamento tiene municipios y ninguno se repite dentro del departamento", () => {
  for (const d of COLOMBIA_DEPARTMENTS) {
    assert.ok(d.cities.length > 0, `${d.name} sin municipios`);
    assert.equal(new Set(d.cities).size, d.cities.length, `${d.name} tiene municipios repetidos`);
    for (const c of d.cities) assert.equal(c, c.trim(), `${d.name}: "${c}" tiene espacios sobrantes`);
  }
});

test("colombia: las ciudades dependen del departamento elegido", () => {
  assert.ok(find("Antioquia").cities.includes("Medellín"));
  assert.ok(!find("Antioquia").cities.includes("Cali"));
  assert.ok(find("Valle del Cauca").cities.includes("Cali"));
  assert.deepEqual(find("Bogotá D.C.").cities, ["Bogotá"]);
});

test("colombia: nombres con tildes bien codificados", () => {
  assert.ok(find("Atlántico"));
  assert.ok(find("Boyacá"));
  const todo = JSON.stringify(COLOMBIA_DEPARTMENTS);
  assert.ok(!todo.includes("Ã"), "hay texto con codificación dañada");
});

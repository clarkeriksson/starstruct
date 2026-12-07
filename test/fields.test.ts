import { describe, test, expect } from "vitest";
import {
  SumType,
  ProductType,
  ArrayType,
  SimpleType,
  sizeof,
} from "../src/index";
import {
  RuntimeStructType,
  Utf16StringType,
  Utf8StringType,
} from "../src/definition";

describe(sizeof.name, () => {
  const Age = SumType([
    { tag: "number", type: SimpleType.Uint8 },
    { tag: "string", type: Utf8StringType(4) },
  ]);

  const Person = ProductType([
    { key: "name", type: Utf16StringType(32) },
    { key: "age", type: Age },
    { key: "siblingIds", type: ArrayType(SimpleType.Uint32, 32) },
  ]);

  const Family = ArrayType(Person, 32);

  const Neighborhood = ProductType([
    { key: "zip", type: Utf8StringType(16) },
    { key: "families", type: ArrayType(Family, 128) },
  ]);

  const sizeOfAge = 5;
  const sizeOfPerson = 32 + sizeOfAge + 32 * 5;
  const sizeOfFamily = sizeOfPerson * 32;
  const sizeOfNeighborhood = 16 + sizeOfFamily * 128;

  test(`sizeof(Age) is ${sizeOfAge} bytes`, () => {
    expect(sizeof(Age)).toBe(sizeOfAge);
  });

  test(`sizeof(Person) is ${sizeOfPerson} bytes`, () => {
    expect(sizeof(Person)).toBe(sizeOfPerson);
  });

  test(`sizeof(Family) is ${sizeOfFamily} bytes`, () => {
    expect(sizeof(Family)).toBe(sizeOfFamily);
  });

  test(`sizeof(Neighborhood) is ${sizeOfNeighborhood} bytes`, () => {
    expect(sizeof(Neighborhood)).toBe(sizeOfNeighborhood);
  });
});

import { describe, test, expect } from "vitest";
import { Infer, alloc, at, deref, free, to, write } from "../src/definition";
import { type Pointer } from "../src/pointers";
import { num, array, utf8, product, sum, sizeOf } from "../src";

//init();

const Age = sum(
  {
    number: num.u8,
    string: utf8(4),
  },
  { packed: true },
);

const Person = product(
  {
    id: num.u32,
    name: utf8(32),
    age: Age,
    siblingIds: array(num.u32, 32),
  },
  { packed: true },
);

const Family = array(Person, 32);

const Neighborhood = product({
  zip: utf8(16),
  families: array(Family, 128),
});

const sizeOfAge = 5;
const sizeOfPerson = 32 + sizeOfAge + 32 * 4 + 4;
const sizeOfFamily = sizeOfPerson * 32;
const sizeOfNeighborhood = 16 + sizeOfFamily * 128;

describe(sizeOf.name, () => {
  test(`sizeof(Age) is ${sizeOfAge} bytes`, () => {
    expect(sizeOf(Age)).toBe(sizeOfAge);
  });

  test(`sizeof(Person) is ${sizeOfPerson} bytes`, () => {
    expect(sizeOf(Person)).toBe(sizeOfPerson);
  });

  test(`sizeof(Family) is ${sizeOfFamily} bytes`, () => {
    expect(sizeOf(Family)).toBe(sizeOfFamily);
  });

  test(`sizeof(Neighborhood) is ${sizeOfNeighborhood} bytes`, () => {
    expect(sizeOf(Neighborhood)).toBe(sizeOfNeighborhood);
  });
});

describe("number actions", () => {
  let numPtr: Pointer<number>;
  test("alloc should run", () => {
    numPtr = alloc(num.u16);
  });
  test("write should work", () => {
    write(numPtr, 1045);
    expect(deref(numPtr)).toBe(1045);
  });
  test("free should work", () => {
    free(numPtr);
    console.log(deref(numPtr));
  });
});

describe("person actions", () => {
  let personPtr: Pointer<Infer<typeof Person>>;
  test("alloc should run", () => {
    personPtr = alloc(Person);
    write(to(personPtr, "name"), "Clark Eriksson");
    write(at(to(personPtr, "siblingIds"), 4), 103);
  });
  test("write should work", () => {
    const ptrToAge = to(personPtr, "age");
    write(ptrToAge, { tag: "string", value: "100" });
  });
  test("neighborhood alloc", () => {
    const neighborhoodPtr = alloc(Neighborhood);
    free(neighborhoodPtr);
    const nextNeighborhoodPtr = alloc(Neighborhood);
    expect(neighborhoodPtr).toBe(nextNeighborhoodPtr);

    const familyPtr = at(to(neighborhoodPtr, "families"), 0);
  });
});

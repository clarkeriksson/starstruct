import { describe, test, expect } from "vitest";
import { num, array, utf8, product, sum, sizeof } from "../src/index";
import { getGlobalState } from "../src/memory";
import { Infer, Pointer } from "../src/definition";

const { heap } = getGlobalState();

describe(sizeof.name, () => {
  const Age = sum(
    {
      number: num.u8,
      string: utf8(4),
    },
    { packed: true },
  );

  const Person = product(
    {
      name: utf8(32),
      age: Age,
      siblingIds: array(num.u32, 32),
    },
    { packed: true },
  );

  const Family = array(Person, 32);

  const Neighborhood = product(
    {
      zip: utf8(16),
      families: array(Family, 128),
    },
    { packed: true },
  );

  const sizeOfAge = 5;
  const sizeOfPerson = 32 + sizeOfAge + 32 * 4;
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

describe("number actions", () => {
  let numPtr: Pointer<number>;
  test("alloc should run", () => {
    numPtr = heap.alloc(num.u16);
    console.log(numPtr);
  });
  test("write should work", () => {
    num.u16.write(numPtr, 1045);
    expect(num.u16.deref(numPtr)).toBe(1045);
  });
  test("free should work", () => {
    heap.free(num.u16, numPtr);
    console.log(num.u16.deref(numPtr));
  });
});

describe("person actions", () => {
  const Age = sum(
    {
      number: num.u8,
      string: utf8(4),
    },
    { packed: true },
  );

  const Person = product(
    {
      name: utf8(32),
      age: Age,
      siblingIds: array(num.u32, 32),
    },
    { packed: true },
  );

  let personPtr: Pointer<Infer<typeof Person>>;
  test("alloc should run", () => {
    personPtr = heap.alloc(Person);
    console.log(personPtr);
  });
  test("write should work", () => {
    const ptrToAge = Person.ptrTo(personPtr, "age");
    Age.write(ptrToAge, { tag: "string", value: "100" });
    console.log(Age.deref(ptrToAge));
  });
});

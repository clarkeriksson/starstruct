import { test, bench } from "vitest";
import {
  alloc,
  iterate,
  array,
  at as _at,
  deref as _deref,
  num,
  product,
  to as _to,
  utf8,
  write,
} from "../src";
import { Infer, sizeOf } from "../src/definition";
import { pack, Pointer, unpackOffset, unpackTypeId } from "../src/pointers";

const at = _at;
const to = _to;
const deref = _deref;

const COUNT = 90000;

const User = product({
  id: num.u32,
  name: num.u32,
  key2: num.u16,
  key3: num.u16,
  key4: num.u16,
});

const UserArray = array(User, COUNT);

const usersPtr = alloc(UserArray);

for (let i = 0; i < COUNT; i++) {
  const curr = at(usersPtr, i);
  const currId = to(curr, "id");

  write(currId, i);
}

const beforeNative = process.memoryUsage();

type User = Infer<typeof User>;
const users: User[] = [];
for (let i = 0; i < COUNT; i++) {
  users.push({
    id: i,
    name: i,
    key2: i,
    key3: i,
    key4: i,
  });
}

const afterNative = process.memoryUsage();
console.log(beforeNative.heapUsed);
console.log(afterNative.heapUsed);
console.log(sizeOf(UserArray));
console.log((afterNative.heapUsed - beforeNative.heapUsed) / sizeOf(UserArray));
console.log((afterNative.heapUsed - beforeNative.heapUsed) / 2 ** 21);

const ptrs: Pointer<any>[] = [];
for (let i = 0; i < COUNT; i++) {
  ptrs.push(
    pack(
      Math.floor(Math.random() * 2 ** 16),
      Math.floor(Math.random() * 2 ** 8),
    ),
  );
}

let offsetTotal = 0;
let typeTotal = 0;
bench(
  "ptr unpacking",
  () => {
    for (let i = 0; i < ptrs.length; i++) {
      offsetTotal += unpackOffset(ptrs[i]);
      typeTotal += unpackTypeId(ptrs[i]);
    }
  },
  {
    warmupTime: 100,
  },
);

let total = 0;
const precomputed: Pointer<number>[] = [];
for (let i = 0; i < COUNT; i++) {
  precomputed.push(to(at(usersPtr, i), "id"));
}

total = 0;

bench(
  "loop",
  () => {
    let curr = 0;
    for (let i = 0; i < COUNT; i++) {
      const val = deref(to(at(usersPtr, i), "id"));
      curr += val;
      curr = curr >> 0;
      const test = ((val % 9) - 100) >> 0;
      curr += (test + (curr % 3)) >> 0;
      curr = curr >> 0;
      curr %= 2;
      if (curr > total) curr += 1;
    }
    total += curr;
  },
  {
    warmupTime: 100,
  },
);

total = 0;

bench(
  "native loop",
  () => {
    let curr = 0;
    for (let i = 0; i < COUNT; i++) {
      const val = users[i].id;
      curr += val >> 0;
      curr = curr >> 0;
      const test = ((val % 9) - 100) >> 0;
      curr += (test + (curr % 3)) >> 0;
      curr = curr >> 0;
      curr %= 2;
      if (curr > total) curr += 1;
    }
    total += curr;
  },
  {
    warmupTime: 100,
  },
);

console.log(total);

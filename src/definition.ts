import { getGlobalConfig } from "./config";
import { Writable } from "./global";
import { getHeap } from "./memory";
import { Meta } from "./metadata";

declare const PointerBrand: unique symbol;
export type Pointer<T> = number & { readonly [PointerBrand]: T };

export interface DataType<T> {
  readonly id: number;
  readonly sizeof: number;
  readonly alignof: number;
  deref(ptr: Pointer<T>): T;
  write(ptr: Pointer<T>, value: T): void;
}

export type Infer<D extends DataType<any>> =
  D extends DataType<infer T> ? T : never;

export interface StructOptions {
  readonly packed?: boolean;
}

export interface ArrayDataType<T> extends DataType<T[]> {
  at(ptr: Pointer<T[]>, index: number): Pointer<T>;
}

export interface ProductDataType<
  Fields extends Record<string, DataType<any>>,
> extends DataType<{ [K in keyof Fields]: Infer<Fields[K]> }> {
  readonly offsets: { readonly [K in keyof Fields]: number };
  ptrTo<K extends keyof Fields>(
    ptr: Pointer<{ [P in keyof Fields]: Infer<Fields[P]> }>,
    key: K,
  ): Pointer<Infer<Fields[K]>>;
}

export interface SumDataType<
  Variants extends Record<string, DataType<any>>,
> extends DataType<SumType<Variants>> {
  readTag(ptr: Pointer<SumType<Variants>>): keyof Variants;
  payloadPtr<K extends keyof Variants>(
    ptr: Pointer<SumType<Variants>>,
    variant: K,
  ): Pointer<Infer<Variants[K]>>;
}

function createPrimitive<T>(
  sizeof: number,
  alignof: number,
  read: (ptr: number) => T,
  write: (ptr: number, value: T) => void,
): DataType<T> {
  const dataType: Writable<DataType<T>> = {
    id: -1,
    sizeof,
    alignof,
    deref: (ptr) => read(ptr),
    write: (ptr, val) => write(ptr, val),
  };
  dataType.id = Meta.addDataType(dataType);
  return dataType;
}

const heap = getHeap();

const { typeTagByteSize } = getGlobalConfig();

export const num = {
  u8: createPrimitive<number>(
    1,
    1,
    (p) => heap.view.getUint8(p),
    (p, v) => heap.view.setUint8(p, v),
  ),
  u16: createPrimitive<number>(
    2,
    2,
    (p) => heap.view.getUint16(p, true),
    (p, v) => heap.view.setUint16(p, v, true),
  ),
  u32: createPrimitive<number>(
    4,
    4,
    (p) => heap.view.getUint32(p, true),
    (p, v) => heap.view.setUint32(p, v, true),
  ),
  u64: createPrimitive<bigint>(
    8,
    8,
    (p) => heap.view.getBigUint64(p, true),
    (p, v) => heap.view.setBigUint64(p, v, true),
  ),
  i8: createPrimitive<number>(
    1,
    1,
    (p) => heap.view.getInt8(p),
    (p, v) => heap.view.setInt8(p, v),
  ),
  i16: createPrimitive<number>(
    2,
    2,
    (p) => heap.view.getInt16(p, true),
    (p, v) => heap.view.setInt16(p, v, true),
  ),
  i32: createPrimitive<number>(
    4,
    4,
    (p) => heap.view.getInt32(p, true),
    (p, v) => heap.view.setInt32(p, v, true),
  ),
  i64: createPrimitive<bigint>(
    8,
    8,
    (p) => heap.view.getBigInt64(p, true),
    (p, v) => heap.view.setBigInt64(p, v, true),
  ),
  f32: createPrimitive<number>(
    4,
    4,
    (p) => heap.view.getFloat32(p, true),
    (p, v) => heap.view.setFloat32(p, v, true),
  ),
  f64: createPrimitive<number>(
    8,
    8,
    (p) => heap.view.getFloat64(p, true),
    (p, v) => heap.view.setFloat64(p, v, true),
  ),
};

export function utf8(capacity: number): DataType<string> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const dataType: Writable<DataType<string>> = {
    id: -1,
    sizeof: capacity,
    alignof: 1,
    deref(ptr) {
      const bytes = new Uint8Array(heap.buffer, ptr, capacity);
      const end = bytes.indexOf(0);
      return decoder.decode(end === -1 ? bytes : bytes.subarray(0, end));
    },
    write(ptr, value) {
      const target = new Uint8Array(heap.buffer, ptr, capacity);
      target.fill(0);
      encoder.encodeInto(value, target);
    },
  };
  dataType.id = Meta.addDataType(dataType);
  return dataType;
}

export function array<T>(
  element: DataType<T>,
  capacity: number,
): ArrayDataType<T> {
  const dataType: Writable<ArrayDataType<T>> = {
    id: -1,
    sizeof: element.sizeof * capacity,
    alignof: element.alignof,
    at(ptr, index) {
      if (index < 0 || index >= capacity) {
        throw new RangeError(`Index ${index} is out of bounds.`);
      }
      return (ptr + index * element.sizeof) as Pointer<T>;
    },
    deref(ptr) {
      const out = new Array<T>(capacity);
      for (let i = 0; i < capacity; i++) {
        out[i] = element.deref((ptr + i * element.sizeof) as Pointer<T>);
      }
      return out;
    },
    write(ptr, value) {
      for (let i = 0; i < capacity; i++) {
        element.write((ptr + i * element.sizeof) as Pointer<T>, value[i]);
      }
    },
  };
  dataType.id = Meta.addDataType(dataType);
  return dataType;
}

function alignUp(offset: number, align: number): number {
  return align <= 1 ? offset : (offset + align - 1) & ~(align - 1);
}

export function product<Fields extends Record<string, DataType<any>>>(
  fields: Fields,
  options?: StructOptions,
): ProductDataType<Fields> {
  type Result = { [K in keyof Fields]: Infer<Fields[K]> };
  const packed = options?.packed ?? false;

  const layout: Array<{
    key: keyof Fields;
    offset: number;
    type: DataType<any>;
  }> = [];
  const offsets = {} as Record<keyof Fields, number>;
  let offset = 0;
  let maxAlign = 1;

  for (const key of Object.keys(fields) as Array<keyof Fields>) {
    const fieldType = fields[key];
    const fieldAlign = packed ? 1 : fieldType.alignof;
    maxAlign = Math.max(maxAlign, fieldAlign);
    offset = alignUp(offset, fieldAlign);
    offsets[key] = offset;

    layout.push({ key, offset, type: fieldType });
    offset += fieldType.sizeof;
  }

  const dataType: Writable<ProductDataType<Fields>> = {
    id: -1,
    sizeof: alignUp(offset, maxAlign),
    alignof: maxAlign,
    offsets,
    ptrTo(ptr, key) {
      return (ptr + offsets[key]) as Pointer<any>;
    },
    deref(ptr) {
      const obj = {} as Result;
      for (const field of layout) {
        obj[field.key] = field.type.deref((ptr + field.offset) as Pointer<any>);
      }
      return obj;
    },
    write(ptr, value) {
      for (const field of layout) {
        field.type.write(
          (ptr + field.offset) as Pointer<any>,
          value[field.key],
        );
      }
    },
  };

  dataType.id = Meta.addDataType(dataType);
  return dataType;
}

export type SumType<Variants extends Record<string, DataType<any>>> = {
  [K in keyof Variants]: { tag: K; value: Infer<Variants[K]> };
}[keyof Variants];

export function sum<Variants extends Record<string, DataType<any>>>(
  variants: Variants,
  options?: StructOptions,
): SumDataType<Variants> {
  const packed = options?.packed ?? false;
  const tags = Object.keys(variants) as Array<keyof Variants>;
  const tagToIndex = new Map<keyof Variants, number>();
  let maxPayloadSize = 0;
  let maxPayloadAlign = 1;

  tags.forEach((tag, index) => {
    tagToIndex.set(tag, index);
    const v = variants[tag];
    maxPayloadSize = Math.max(maxPayloadSize, v.sizeof);
    if (!packed) {
      maxPayloadAlign = Math.max(maxPayloadAlign, v.alignof);
    }
  });

  // 1-byte tag, followed by aligned payload
  const payloadOffset = alignUp(1, maxPayloadAlign);
  const totalSize = alignUp(payloadOffset + maxPayloadSize, maxPayloadAlign);

  const dataType: Writable<SumDataType<Variants>> = {
    id: -1,
    sizeof: totalSize,
    alignof: maxPayloadAlign,
    readTag(ptr) {
      return tags[heap.view.getUint8(ptr)];
    },
    payloadPtr(ptr) {
      return (ptr + payloadOffset) as Pointer<any>;
    },
    deref(ptr) {
      const tagIndex = heap.view.getUint8(ptr);
      const tag = tags[tagIndex];
      const variantType = variants[tag];
      return {
        tag,
        value: variantType.deref((ptr + payloadOffset) as Pointer<any>),
      } as SumType<Variants>;
    },
    write(ptr, data) {
      const tagIndex = tagToIndex.get(data.tag)!;
      heap.view.setUint8(ptr, tagIndex);
      variants[data.tag].write(
        (ptr + payloadOffset) as Pointer<any>,
        data.value,
      );
    },
  };

  dataType.id = Meta.addDataType(dataType);
  return dataType;
}

export function sizeof(type: DataType<any>): number {
  return type.sizeof;
}

export function deref<T>(ptr: Pointer<T>): T {
  const type = Meta.getDataType(heap.view.getUint16(ptr));
  return type!.deref((ptr + typeTagByteSize) as Pointer<any>);
}

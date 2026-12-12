import { type Writable } from "./global";
import { getHeap } from "./memory";
import { getDataType, addDataType } from "./metadata";
import { type Pointer, unpackTypeId, offset, unpackOffset } from "./pointers";
const heap = getHeap();

const alignUp = (offset: number, align: number): number =>
  align <= 1 ? offset : (offset + align - 1) & ~(align - 1);

export const sizeOf = (type: DataType<any>) => type.size;
export const alignOf = (type: DataType<any>) => type.align;

/**
 * Represents a data structure that can be written to the global library heap.
 *
 * @param T - The type returned when dereferencing data of this struct type.
 */
export interface DataType<T> {
  readonly id: number;
  readonly size: number;
  readonly align: number;
  deref(ptr: Pointer<T>): T;
  write(ptr: Pointer<T>, value: T): void;
}

/**
 * Represents the type returned when dereferencing data of the given struct type.
 *
 * @param D - The struct type.
 */
export type Infer<D extends DataType<any>> =
  D extends DataType<infer T> ? T : never;

/**
 * Represents public options on defining a {@link DataType}.
 */
export interface StructOptions {
  readonly packed?: boolean;
}

export interface ArrayDataType<T> extends DataType<T[]> {
  readonly element: DataType<T>;
  readonly capacity: number;
  at(ptr: Pointer<T[]>, index: number): Pointer<T>;
}

export interface ProductDataType<
  Fields extends Record<string, DataType<any>>,
> extends DataType<{ [K in keyof Fields]: Infer<Fields[K]> }> {
  readonly offsets: { readonly [K in keyof Fields]: number };
  readonly fields: { readonly [K in keyof Fields]: DataType<Fields[K]> };
  to<K extends keyof Fields>(
    ptr: Pointer<{ [P in keyof Fields]: Infer<Fields[P]> }>,
    key: K,
  ): Pointer<Infer<Fields[K]>>;
}

export interface SumDataType<
  Variants extends Record<string, DataType<any>>,
> extends DataType<SumType<Variants>> {
  readonly variants: { readonly [K in keyof Variants]: DataType<Variants[K]> };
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
    size: sizeof,
    align: alignof,
    deref: (ptr) => read(ptr),
    write: (ptr, val) => write(ptr, val),
  };
  dataType.id = addDataType(dataType);
  return dataType;
}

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
    size: capacity,
    align: 1,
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
  dataType.id = addDataType(dataType);
  return dataType;
}

export function array<T>(
  element: DataType<T>,
  capacity: number,
): ArrayDataType<T> {
  const dataType: Writable<ArrayDataType<T>> = {
    id: -1,
    element,
    size: element.size * capacity,
    align: element.align,
    capacity,
    at(ptr, index) {
      if (index < 0 || index >= capacity) {
        throw new RangeError(`Index ${index} is out of bounds.`);
      }
      return (ptr + index * element.size) as Pointer<T>;
    },
    deref(ptr) {
      const out = new Array<T>(capacity);
      for (let i = 0; i < capacity; i++) {
        out[i] = element.deref((ptr + i * element.size) as Pointer<T>);
      }
      return out;
    },
    write(ptr, value) {
      for (let i = 0; i < capacity; i++) {
        element.write((ptr + i * element.size) as Pointer<T>, value[i]);
      }
    },
  };
  dataType.id = addDataType(dataType);
  return dataType;
}

export function iterate<const T, const U>(
  ptr: Pointer<T[]>,
  ptrFn: (value: Pointer<T>) => Pointer<U>,
  fn: (value: U) => void,
): void {
  const type = getDataType(unpackTypeId(ptr)) as ArrayDataType<T>;
  const cap = type.capacity;
  const size = type.size;
  const first = ptrFn(at(ptr, 0));
  fn(deref(first));
  const firstOff = unpackOffset(first);
  for (let i = 1; i < cap; i++) {
    const val = deref((firstOff + i * size) as Pointer<U>);
    fn(val);
  }
}

export function to<
  const P extends Record<string, unknown>,
  const K extends keyof P,
>(ptr: Pointer<P>, key: K): Pointer<P[K]> {
  const dataType: ProductDataType<{ [Key in keyof P]: DataType<P[Key]> }> =
    getDataType(unpackTypeId(ptr)) as any;
  const keyType = dataType.fields[key];
  const keyOffset = dataType.offsets[key];
  return offset(ptr, keyOffset, keyType.id);
}

export function at<const E extends unknown>(
  ptr: Pointer<E[]>,
  index: number,
): Pointer<E> {
  const dataType: ArrayDataType<E> = getDataType(unpackTypeId(ptr)) as any;
  const elementType = dataType.element;
  return offset(ptr, elementType.size * index, elementType.id);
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
    const fieldAlign = packed ? 1 : fieldType.align;
    maxAlign = Math.max(maxAlign, fieldAlign);
    offset = alignUp(offset, fieldAlign);
    offsets[key] = offset;

    layout.push({ key, offset, type: fieldType });
    offset += fieldType.size;
  }

  const dataType: Writable<ProductDataType<Fields>> = {
    id: -1,
    fields,
    size: alignUp(offset, maxAlign),
    align: maxAlign,
    offsets,
    to(ptr, key) {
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

  dataType.id = addDataType(dataType);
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
    maxPayloadSize = Math.max(maxPayloadSize, v.size);
    if (!packed) {
      maxPayloadAlign = Math.max(maxPayloadAlign, v.align);
    }
  });

  // 1-byte tag, followed by aligned payload
  const payloadOffset = alignUp(1, maxPayloadAlign);
  const totalSize = alignUp(payloadOffset + maxPayloadSize, maxPayloadAlign);

  const dataType: Writable<SumDataType<Variants>> = {
    id: -1,
    variants,
    size: totalSize,
    align: maxPayloadAlign,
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

  dataType.id = addDataType(dataType);
  return dataType;
}

export function deref<T>(ptr: Pointer<T>): T {
  const type = getDataType(unpackTypeId(ptr));
  return type!.deref(unpackOffset(ptr) as Pointer<any>);
}

export function write<T>(ptr: Pointer<T>, value: T): void {
  const type = getDataType(unpackTypeId(ptr));
  return type!.write(unpackOffset(ptr) as Pointer<any>, value);
}

export const alloc: (typeof heap)["alloc"] = heap.alloc.bind(heap);
export const free = (ptr: Pointer<any>) => {
  const type = getDataType(unpackTypeId(ptr))!;
  heap.free(type, ptr);
};

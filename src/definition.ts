import { Pretty } from "./global";
import { getGlobalState } from "./memory";

declare const PointerBrand: unique symbol;
export type Pointer<T> = number & { readonly [PointerBrand]: T };

export interface DataType<T> {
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
  return {
    sizeof,
    alignof,
    deref: (ptr) => read(ptr),
    write: (ptr, val) => write(ptr, val),
  };
}

const { heap } = getGlobalState();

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
  return {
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
}

export function array<T>(
  element: DataType<T>,
  capacity: number,
): ArrayDataType<T> {
  return {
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

  return {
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

  return {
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
}

export function sizeof(type: DataType<any>): number {
  return type.sizeof;
}

// import { Pretty } from "./global";
// import { StructPointer, getGlobalState } from "./memory";

// const TypeBrand: unique symbol = Symbol();

// const NumericTypeBrand = Symbol();
// const StringTypeBrand = Symbol();
// const ArrayTypeBrand = Symbol();
// const ProductTypeBrand = Symbol();
// const SumTypeBrand = Symbol();

// export interface StructTypeBase {
//   readonly sizeof: number;
// }

// interface NumericType<
//   T extends number | bigint = number | bigint,
// > extends StructTypeBase {
//   readonly [TypeBrand]: typeof NumericTypeBrand;
// }

// const Uint8: NumericType<number> = {
//   [TypeBrand]: NumericTypeBrand,
//   sizeof: 1,
// };

// const Uint16: NumericType<number> = {
//   [TypeBrand]: NumericTypeBrand,
//   sizeof: 2,
// };

// const Uint32: NumericType<number> = {
//   [TypeBrand]: NumericTypeBrand,
//   sizeof: 4,
// };

// const Uint64: NumericType<bigint> = {
//   [TypeBrand]: NumericTypeBrand,
//   sizeof: 8,
// };

// const Int8: NumericType<number> = {
//   [TypeBrand]: NumericTypeBrand,
//   sizeof: 1,
// };

// const Int16: NumericType<number> = {
//   [TypeBrand]: NumericTypeBrand,
//   sizeof: 2,
// };

// const Int32: NumericType<number> = {
//   [TypeBrand]: NumericTypeBrand,
//   sizeof: 4,
// };

// const Int64: NumericType<bigint> = {
//   [TypeBrand]: NumericTypeBrand,
//   sizeof: 8,
// };

// const Float32: NumericType<number> = {
//   [TypeBrand]: NumericTypeBrand,
//   sizeof: 4,
// };

// const Float64: NumericType<number> = {
//   [TypeBrand]: NumericTypeBrand,
//   sizeof: 8,
// };

// export const NumericType = {
//   Uint8,
//   Uint16,
//   Uint32,
//   Uint64,
//   Int8,
//   Int16,
//   Int32,
//   Int64,
//   Float32,
//   Float64,
// } as const;

// export interface ArrayType<
//   Element extends StructTypeBase = StructTypeBase,
// > extends StructTypeBase {
//   readonly element: Element;
//   readonly capacity: number;
// }

// class ArrayTypeImpl<
//   Element extends StructTypeBase = StructTypeBase,
// > implements ArrayType<Element> {
//   readonly element: Element;
//   readonly capacity: number;

//   readonly sizeof: number;

//   constructor(element: Element, capacity: number) {
//     this.element = element;
//     this.capacity = capacity;
//     this.sizeof = element.sizeof * capacity;
//   }
// }

// export function ArrayType<const T extends StructTypeBase = StructTypeBase>(
//   element: T,
//   capacity: number,
// ): ArrayType<T> {
//   return new ArrayTypeImpl(element, capacity);
// }

// interface Utf8StringType extends StructTypeBase {
//   readonly capacity: number;
// }

// class Utf8StringTypeImpl implements Utf8StringType {
//   private static readonly uint8SizeOf: number = NumericType.Uint8.sizeof;
//   readonly capacity: number;

//   readonly sizeof: number;

//   constructor(capacity: number) {
//     this.capacity = capacity;
//     this.sizeof = Utf8StringTypeImpl.uint8SizeOf * capacity;
//   }
// }

// export function Utf8StringType(capacity: number): Utf8StringType {
//   return new Utf8StringTypeImpl(capacity);
// }

// interface Utf16StringType extends StructTypeBase {
//   readonly capacity: number;
// }

// class Utf16StringTypeImpl implements Utf16StringType {
//   private static readonly uint16SizeOf: number = NumericType.Uint16.sizeof;
//   readonly capacity: number;

//   readonly sizeof: number;

//   constructor(capacity: number) {
//     this.capacity = capacity;
//     this.sizeof = Utf16StringTypeImpl.uint16SizeOf * capacity;
//   }
// }

// export function Utf16StringType(capacity: number): Utf16StringType {
//   return new Utf16StringTypeImpl(capacity);
// }

// interface ProductField {
//   readonly key: string;
//   readonly type: StructTypeBase;
// }

// interface ProductType<
//   Fields extends readonly ProductField[] = readonly ProductField[],
// > extends StructTypeBase {
//   readonly fields: Fields;
// }

// class ProductTypeImpl<
//   Fields extends readonly ProductField[] = readonly ProductField[],
// > implements ProductType<Fields> {
//   readonly fields: Fields;

//   readonly sizeof: number;

//   constructor(fields: Fields) {
//     this.fields = fields;
//     let size: number = 0;
//     for (let i = 0; i < this.fields.length; i++) {
//       const fieldType = this.fields[i].type;
//       size += fieldType.sizeof;
//     }
//     this.sizeof = size;
//   }
// }

// export function ProductType<
//   const Fields extends readonly ProductField[] = readonly ProductField[],
// >(fields: Fields): ProductType<Fields> {
//   return new ProductTypeImpl(fields);
// }

// interface SumVariant {
//   readonly tag: string;
//   readonly type: StructTypeBase;
// }

// interface SumType<
//   Variants extends readonly SumVariant[] = readonly SumVariant[],
// > extends StructTypeBase {
//   readonly variants: Variants;
// }

// class SumTypeImpl<
//   Variants extends readonly SumVariant[] = readonly SumVariant[],
// > implements SumType<Variants> {
//   readonly variants: Variants;

//   readonly sizeof: number;

//   constructor(variants: Variants) {
//     this.variants = variants;
//     let largestVariantSize: number = 0;
//     for (let i = 0; i < this.variants.length; i++) {
//       const variantType = this.variants[i].type;
//       const variantSize = variantType.sizeof;
//       if (variantSize > largestVariantSize) largestVariantSize = variantSize;
//     }
//     largestVariantSize += 1;
//     this.sizeof = largestVariantSize;
//   }
// }

// export function SumType<
//   const Variants extends readonly SumVariant[] = readonly SumVariant[],
// >(variants: Variants): SumType<Variants> {
//   return new SumTypeImpl(variants);
// }

// export function sizeof(type: StructTypeBase): number {
//   return type.sizeof;
// }

// export type StructType =
//   | NumericType
//   | ArrayType
//   | ProductType
//   | SumType
//   | Utf8StringType
//   | Utf16StringType;

// export type RuntimeStructType<T extends StructTypeBase> =
//   T extends NumericType<infer NumType>
//     ? NumType
//     : T extends ArrayType<infer E>
//       ? RuntimeStructType<E>[]
//       : T extends Utf8StringType | Utf16StringType
//         ? string
//         : T extends ProductType<infer Fields>
//           ? {
//               -readonly [F in Fields[number] as F["key"]]: RuntimeStructType<
//                 F["type"]
//               >;
//             }
//           : T extends SumType<infer Variants>
//             ? RuntimeStructType<Variants[number]["type"]>
//             : never;

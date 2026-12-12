declare const PointerBrand: unique symbol;

/**
 * Represents a number with offset and type information encoded into it.
 *
 * @param T - The runtime type of the data pointed to.
 */
export type Pointer<T> = number & { readonly [PointerBrand]: T };

export const SHIFT_32 = 0x100000000;

// /**
//  * Packs offset and type information into a {@link Pointer}.
//  *
//  * @param offset - Byte offset to encode.
//  * @param typeId - Type id to encode.
//  *
//  * @returns Packed {@link Pointer}.
//  */
// export const pack = <T = any>(offset: number, typeId: number): Pointer<T> => {
//   return (typeId * SHIFT_32 + (offset >>> 0)) as Pointer<T>;
// };

// /**
//  * Resolves the byte offset encoded in a {@link Pointer}.
//  *
//  * @param ptr - The {@link Pointer} to decode from.
//  *
//  * @returns Resolved byte offset.
//  */
// export const unpackOffset = (ptr: Pointer<any>): number => ptr >>> 0;

// /**
//  * Resolves the type id encoded in a {@link Pointer}.
//  *
//  * @param ptr - The {@link Pointer} to decode from.
//  *
//  * @returns Resolved type id.
//  */
// export const unpackTypeId = (ptr: Pointer<any>): number =>
//   Math.floor(ptr / SHIFT_32);

// /**
//  * Returns an altered copy of the given {@link Pointer} with the encoded offset shifted and the type id optionally changed.
//  *
//  * @param ptr - The input {@link Pointer}.
//  * @param deltaOffset - The change to apply to the encoded offset.
//  * @param nextTypeId - The type id of the returned {@link Pointer}.
//  *
//  * @returns The altered {@link Pointer} copy.
//  */
// export const offset = <T, U = T>(
//   ptr: Pointer<T>,
//   deltaOffset: number,
//   nextTypeId: number = unpackTypeId(ptr),
// ): Pointer<U> =>
//   (nextTypeId * SHIFT_32 + (((ptr >>> 0) + deltaOffset) >>> 0)) as Pointer<U>;

const OFFSET_BITS = 24;
const OFFSET_MASK = (1 << OFFSET_BITS) - 1; // 0x00ffffff

export const pack = <T = any>(offset: number, typeId: number): Pointer<T> =>
  ((typeId << OFFSET_BITS) | (offset & OFFSET_MASK)) as Pointer<T>;

export const unpackOffset = (ptr: Pointer<any>): number => ptr & OFFSET_MASK;

export const unpackTypeId = (ptr: Pointer<any>): number => ptr >>> OFFSET_BITS;

export const offset = <T, U = T>(
  ptr: Pointer<T>,
  deltaOffset: number,
  nextTypeId?: number,
): Pointer<U> => {
  // Fast path: when typeId doesn't change, just add deltaOffset directly!
  if (nextTypeId === undefined) {
    return ((ptr + deltaOffset) >>> 0) as Pointer<U>;
  }
  return (((nextTypeId << OFFSET_BITS) |
    ((ptr + deltaOffset) & OFFSET_MASK)) >>>
    0) as Pointer<U>;
};

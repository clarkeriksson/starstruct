export enum SimpleType {
  Uint8,
  Uint16,
  Uint32,
  Int8,
  Int16,
  Int32,
}

export namespace SimpleType {
  export function sizeof(type: SimpleType): number {
    switch (type) {
      case SimpleType.Uint8:
      case SimpleType.Int8: {
        return 1;
      }
      case SimpleType.Uint16:
      case SimpleType.Int16: {
        return 2;
      }
      case SimpleType.Uint32:
      case SimpleType.Int32: {
        return 4;
      }
      default: {
        return -1;
      }
    }
  }

  export function reader(
    view: DataView,
    type: SimpleType,
    offset: number
  ): (start: number) => number {
    switch (type) {
      case SimpleType.Uint8: {
        return (start: number) => view.getUint8(start + offset);
      }
      case SimpleType.Uint16: {
        return (start: number) => view.getUint16(start + offset);
      }
      case SimpleType.Uint32: {
        return (start: number) => view.getUint32(start + offset);
      }
      case SimpleType.Int8: {
        return (start: number) => view.getInt8(start + offset);
      }
      case SimpleType.Int16: {
        return (start: number) => view.getInt16(start + offset);
      }
      case SimpleType.Int32: {
        return (start: number) => view.getInt32(start + offset);
      }
    }
  }
}

interface ArrayType<T extends StructType = StructType> {
  readonly element: T;
  readonly capacity: number;
  sizeof(): number;
  reader(
    view: DataView,
    offset: number
  ): (start: number) => RuntimeStructType<ArrayType<T>>;
}

const ArrayTypePrototype = {
  sizeof<const T extends StructType>(this: ArrayType<T>): number {
    if (typeof this.element === "object") {
      return this.element.sizeof() * this.capacity;
    } else {
      return SimpleType.sizeof(this.element) * this.capacity;
    }
  },
};

export function ArrayType<const T extends StructType = StructType>(
  element: T,
  capacity: number
): ArrayType<T> {
  return Object.setPrototypeOf({ element, capacity }, ArrayTypePrototype);
}

interface Utf8StringType {
  readonly capacity: number;
  sizeof(): number;
}

const Uint8SizeOf = SimpleType.sizeof(SimpleType.Uint8);
const Utf8StringTypePrototype = {
  sizeof(this: Utf8StringType): number {
    return Uint8SizeOf * this.capacity;
  },
};

export function Utf8StringType(capacity: number): Utf8StringType {
  return Object.setPrototypeOf({ capacity }, Utf8StringTypePrototype);
}

interface Utf16StringType {
  readonly capacity: number;
  sizeof(): number;
}

const Uint16SizeOf = SimpleType.sizeof(SimpleType.Uint16);
const Utf16StringTypePrototype = {
  sizeof(this: Utf16StringType): number {
    return Uint16SizeOf * this.capacity;
  },
};

export function Utf16StringType(capacity: number): Utf16StringType {
  return Object.setPrototypeOf({ capacity }, Utf16StringTypePrototype);
}

interface ProductField {
  readonly key: string;
  readonly type: StructType;
}

interface ProductType<
  Fields extends readonly ProductField[] = readonly ProductField[]
> {
  readonly fields: Fields;
  sizeof(): number;
}

const ProductTypePrototype = {
  sizeof<
    const Fields extends readonly ProductField[] = readonly ProductField[]
  >(this: ProductType<Fields>): number {
    let elementSize: number = 0;
    for (let i = 0; i < this.fields.length; i++) {
      let fieldSize = 0;
      const fieldType = this.fields[i].type;
      if (typeof fieldType === "object") {
        fieldSize = fieldType.sizeof();
      } else {
        fieldSize = SimpleType.sizeof(fieldType);
      }
      elementSize += fieldSize;
    }
    return elementSize;
  },
};

export function ProductType<
  const Fields extends readonly ProductField[] = readonly ProductField[]
>(fields: Fields): ProductType<Fields> {
  return Object.setPrototypeOf({ fields }, ProductTypePrototype);
}

interface SumVariant {
  readonly tag: string;
  readonly type: StructType;
}

interface SumType<
  Variants extends readonly SumVariant[] = readonly SumVariant[]
> {
  readonly variants: Variants;
  sizeof(): number;
}

const SumTypePrototype = {
  sizeof<const Variants extends readonly SumVariant[] = readonly SumVariant[]>(
    this: SumType<Variants>
  ): number {
    let largestSize: number = 0;
    for (let i = 0; i < this.variants.length; i++) {
      const variantType = this.variants[i].type;
      let variantSize = 0;
      if (typeof variantType === "object") {
        variantSize = variantType.sizeof();
      } else {
        variantSize = SimpleType.sizeof(variantType);
      }
      if (variantSize > largestSize) largestSize = variantSize;
    }
    largestSize += 1;
    return largestSize;
  },
};

export function SumType<
  const Variants extends readonly SumVariant[] = readonly SumVariant[]
>(variants: Variants): SumType<Variants> {
  return Object.setPrototypeOf({ variants }, SumTypePrototype);
}

export type StructType =
  | SimpleType
  | ArrayType
  | ProductType
  | SumType
  | Utf8StringType
  | Utf16StringType;

export function sizeof(type: StructType): number {
  if (typeof type === "object") {
    return type.sizeof();
  } else {
    return SimpleType.sizeof(type);
  }
}

export type RuntimeStructType<T extends StructType> = T extends
  | SimpleType.Uint8
  | SimpleType.Uint16
  | SimpleType.Uint32
  | SimpleType.Int8
  | SimpleType.Int16
  | SimpleType.Int32
  ? number
  : T extends ArrayType<infer E>
  ? RuntimeStructType<E>[]
  : T extends Utf8StringType | Utf16StringType
  ? string
  : T extends ProductType<infer Fields>
  ? {
      -readonly [F in Fields[number] as F["key"]]: RuntimeStructType<F["type"]>;
    }
  : T extends SumType<infer Variants>
  ? RuntimeStructType<Variants[number]["type"]>
  : never;

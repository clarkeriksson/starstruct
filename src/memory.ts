import { RuntimeStructType, StructType } from "./definition";

declare const PointerType: unique symbol;
export type StructPointer<T extends StructType = StructType> = {
  [PointerType]: T;
};

function pointer<T extends StructType = StructType>(
  raw: number
): StructPointer<T> {
  return raw as unknown as StructPointer<T>;
}

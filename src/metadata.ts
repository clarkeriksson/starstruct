import { DataType } from "./definition";

export interface InternalStarStructMetadata {
  getDataType<T = any>(id: number): DataType<T> | null;
  addDataType(type: DataType<any>): number;
}

const dataTypeMap: DataType<any>[] = [];

const Meta: InternalStarStructMetadata = {
  getDataType<T = any>(id: number): DataType<T> | null {
    return dataTypeMap[id] ?? null;
  },
  addDataType(type: DataType<any>): number {
    return dataTypeMap.push(type) - 1;
  },
} as const;

export { Meta };

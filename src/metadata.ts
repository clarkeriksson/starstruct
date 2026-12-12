import { DataType } from "./definition";

const dataTypeMap: DataType<any>[] = [];

function getDataType<T = any>(id: number): DataType<T> | null {
  return dataTypeMap[id] ?? null;
}

function addDataType(type: DataType<any>): number {
  return dataTypeMap.push(type) - 1;
}

export { dataTypeMap, getDataType, addDataType };

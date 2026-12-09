import { getGlobalConfig } from "./config";
import { DataType, Infer, Pointer } from "./definition";

function nextPowerOfTwo(value: number): number {
  return 1 << (32 - Math.clz32(value - 1));
}

export class SlabHeap {
  readonly buffer: ArrayBuffer;
  readonly view: DataView;
  private bumpOffset = 8;

  private freeLists = new Map<number, number>();

  constructor(byteLength: number) {
    this.buffer = new ArrayBuffer(byteLength);
    this.view = new DataView(this.buffer);
  }

  public alloc<T extends DataType<any>>(
    type: T,
    alignment = 8,
  ): Pointer<Infer<T>> {
    const bucketSize = Math.max(8, nextPowerOfTwo(type.sizeof));
    const head = this.freeLists.get(bucketSize) ?? 0;

    if (head !== 0) {
      const nextFree = this.view.getUint32(head, true);
      this.freeLists.set(bucketSize, nextFree);
      return head as Pointer<Infer<T>>;
    }

    const alignedOffset =
      (this.bumpOffset + (alignment - 1)) & ~(alignment - 1);
    if (alignedOffset + bucketSize > this.view.byteLength) {
      throw new RangeError("Global struct heap out of memory.");
    }

    this.bumpOffset = alignedOffset + bucketSize;
    return alignedOffset as Pointer<Infer<T>>;
  }

  public free<T extends DataType<any>>(type: T, ptr: Pointer<Infer<T>>): void {
    if (ptr === 0) return;
    const bucketSize = Math.max(8, nextPowerOfTwo(type.sizeof));
    const currentHead = this.freeLists.get(bucketSize) ?? 0;

    this.view.setUint32(ptr, currentHead, true);
    this.freeLists.set(bucketSize, ptr);
  }
}

const HEAP_KEY = Symbol.for(
  `@clark-eriksson/starstruct.internal-global-heap.v${__PACKAGE_VERSION__}`,
);

function getGlobalRoot(): Record<PropertyKey, unknown> {
  if (typeof globalThis !== "undefined")
    return globalThis as Record<PropertyKey, unknown>;
  if (typeof window !== "undefined")
    return window as unknown as Record<PropertyKey, unknown>;
  if (typeof self !== "undefined")
    return self as unknown as Record<PropertyKey, unknown>;
  return {};
}

export function getHeap(): SlabHeap {
  const root = getGlobalRoot();
  let heap = root[HEAP_KEY] as SlabHeap | undefined;

  if (!heap) {
    const config = getGlobalConfig();
    heap = new SlabHeap(config.maxHeapByteSize);
    Object.defineProperty(root, HEAP_KEY, {
      value: heap,
      enumerable: false,
      configurable: false,
      writable: false,
    });
  }

  return heap;
}

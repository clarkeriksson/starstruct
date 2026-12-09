export interface StarStructOptions {
  maxTypeDefinitions?: number;
  maxHeapByteSize?: number;
}

export interface StarStructGlobalConfig extends Required<StarStructOptions> {
  readonly typeTagByteSize: number;
}

let activeConfig: StarStructGlobalConfig | null = null;

const DEFAULT_OPTIONS: Required<StarStructOptions> = {
  maxTypeDefinitions: 2 ** 16,
  maxHeapByteSize: 2 ** 16,
};

export function init(options?: StarStructOptions): void {
  const maxTypeDefinitions =
    options?.maxTypeDefinitions ?? DEFAULT_OPTIONS.maxTypeDefinitions;
  const typeTagByteSize = Math.ceil(Math.log2(maxTypeDefinitions) / 8);

  activeConfig = {
    maxTypeDefinitions,
    maxHeapByteSize:
      options?.maxHeapByteSize ?? DEFAULT_OPTIONS.maxHeapByteSize,
    typeTagByteSize,
  };
}

export function getGlobalConfig(): StarStructGlobalConfig {
  if (!activeConfig)
    throw new Error(
      "[StarStruct] Library not initialized. Call init(options) first.",
    );
  return activeConfig;
}

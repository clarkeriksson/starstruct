export interface StarStructOptions {
  maxHeapByteSize?: number;
}

export interface StarStructGlobalConfig extends Required<StarStructOptions> {}

let activeConfig: StarStructGlobalConfig | null = null;

const DEFAULT_OPTIONS: Required<StarStructOptions> = {
  maxHeapByteSize: 2 ** 16,
};

export function init(options?: StarStructOptions): void {
  activeConfig = {
    maxHeapByteSize:
      options?.maxHeapByteSize ?? DEFAULT_OPTIONS.maxHeapByteSize,
  };
}

export function getGlobalConfig(): StarStructGlobalConfig {
  if (activeConfig === null)
    throw new Error(
      `[${__PACKAGE_NAME__}] Library not initialized. Call init(options) first.`
    );
  return activeConfig;
}

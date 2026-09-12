export interface PrototypeStorage {
  readonly mode: 'memory'
  readonly label: string
}

// Phase 1 deliberately keeps state in Pinia memory. This adapter marks the future storage boundary
// without pretending that a persistent save system already exists.
export const prototypeStorage: PrototypeStorage = {
  mode: 'memory',
  label: 'Mock 自动保存 · 仅本次打开有效',
}

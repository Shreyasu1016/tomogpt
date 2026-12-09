import type { CareAction, PetView } from '@shared/types'

/** Care actions the frontend can request. `soothe` is sent before the backend branch lands and is handled gracefully. */
export type TomoCareAction = CareAction | 'soothe'

export interface TomoWish {
  type: string
  copy: string
  createdAt: string
  expiresAt: string
}

export interface MemoryJarEntry {
  id: string | number
  title: string
  copy: string
  at: string
}

export interface FieldNote {
  id: string | number
  title: string
  copy: string
  at: string
}

/**
 * Optional growth-layer fields promised by the backend branch. shared/types.ts is owned by the
 * backend lane, so the frontend intersects these locally and renders every panel conditionally.
 */
export type TomoPetExtras = Partial<{
  fullness: number
  energy: number
  bond: number
  xp: number
  stageLevel: number
  stageName: string
  evolutionForm: string | null
  careSignature: string
  careMix: Record<string, number>
  wish: TomoWish | null
  lastSeenAt: string
  memoryJar: MemoryJarEntry[]
  fieldNotes: FieldNote[]
}>

export type TomoPet = PetView & TomoPetExtras

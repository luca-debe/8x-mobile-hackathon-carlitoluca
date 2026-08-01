/**
 * The frontend's view of the contract.
 *
 * Deliberately a re-export of the root `shared/contract.ts` rather than a
 * copy. That file is the single source of truth for both halves of the repo,
 * and a copy would let the two drift silently.
 */
export type * from '@shared/contract'

/**
 * The frontend's view of the contract.
 *
 * Deliberately a re-export of `mock/contract.ts` rather than a copy — SPEC.md
 * claims that file is the single source of truth for both sides, and a copy
 * would let the two drift silently.
 */
export type * from '../../mock/contract'

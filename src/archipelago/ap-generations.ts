/**
 * Archipelago `generations` option: the Mono Generation challenge widened to several generations. Kept in a module
 * without imports, read by the challenge and set by the Archipelago manager when entering
 * the mode (and cleared when leaving it).
 */
export const apGenerations: { allowed: ReadonlySet<number> | null } = { allowed: null };

/** Sets the generations allowed by the seed (`null`, or a single generation: the usual Mono Generation) */
export function setApGenerations(generations: readonly number[] | null): void {
  apGenerations.allowed = generations && generations.length > 1 ? new Set(generations) : null;
}

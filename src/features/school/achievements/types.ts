/** The kind of star (PRD 7.6, API design 10.5d). */
export const STAR_TIERS = { silver: 1, gold: 2, platinum: 3 } as const;

/** One star given to a student, as ACH-01 lists it. */
export interface Achievement {
  id: string;
  /** One of {@link STAR_TIERS}; a kind this version does not know still counts in the total. */
  tier: number;
  description: string;
  /** Who gave it; a star a background job made has no ID. */
  createdBy: { id: string | null };
  createdAt: string;
}

/** ACH-01: the stars a student has earned, by kind, and the list they come from, newest first. */
export interface Stars {
  stars: { total: number; silver: number; gold: number; platinum: number };
  achievements: Achievement[];
}

/** ACH-02. */
export interface NewStar {
  tier: number;
  description: string;
}

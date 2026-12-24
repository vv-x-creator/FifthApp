import type { Photo, PhotoPet } from '../photo';

/** One year with the game. Numbers of things nobody counted before are null. */
export interface YearReview {
  of: number;
  /** All pets raised, and what the latest of them looked like, the newest first. */
  raised: number;
  pets: PhotoPet[];
  gifts: number;
  /** Goals the family reached together. */
  goals: number;
  games: number | null;
  visits: number | null;
  /** Kinds of things in the collection. */
  finds: number;
  photo: Photo | null;
}
/** What is counted during a year, and the review of the one before. */
export interface YearLog {
  of: number;
  /** Whether everything has been counted from the beginning. */
  whole: boolean;
  /** The first pet of the year. */
  first: number;
  games: number;
  visits: number;
  /** The last year whose review has been shown by itself. */
  told: number;
  last: YearReview | null;
}
export const newYearLog = (of: number): YearLog => ({ of, whole: true, first: 1, games: 0, visits: 0, told: 0, last: null });

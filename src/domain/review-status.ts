import type { ReviewProgress } from './snapshot.js';

export type StudyDirection = 'forward' | 'reverse';

export function isRemembered(progress?: ReviewProgress): boolean {
  return progress?.reviews?.at(-1)?.remembered ?? ((progress?.known ?? 0) > 0);
}

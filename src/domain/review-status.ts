import type { Card } from './snapshot.js';

export function isRemembered(card: Card): boolean {
  return card.reviews?.at(-1)?.remembered ?? ((card.known ?? 0) > 0);
}

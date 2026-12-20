import { useEffect, useState } from 'react';
import { api } from './api';

export interface CardRef {
  id: number;
  name: string;
  slug: string;
  photo_url?: string;
  /** False until the card has a booking link: the home screen offers to set one up. */
  has_booking?: boolean;
}

const KEY = 'app:my-card';

/** The signed-in person's cards plus the one this phone has picked as "my card" (remembered in localStorage). */
export function useMyCard(onAuthError: (err: unknown) => void) {
  const [cards, setCards] = useState<CardRef[] | null>(null);
  const [slug, setSlugState] = useState(() => localStorage.getItem(KEY) ?? '');

  useEffect(() => {
    api<{ cards: CardRef[] }>('/api/me/cards')
      .then((d) => setCards(d.cards))
      .catch((err) => {
        setCards([]);
        onAuthError(err);
      });
  }, [onAuthError]);

  const setSlug = (s: string) => {
    localStorage.setItem(KEY, s);
    setSlugState(s);
  };

  const card = cards?.find((c) => c.slug === slug) ?? (cards?.length === 1 ? cards[0] : undefined);
  return { cards, card, setSlug };
}

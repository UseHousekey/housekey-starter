export const THINGS = ['lamp', 'plant', 'cat', 'guitar', 'books', 'balloon', 'cake', 'telescope'] as const;
export const LIGHTS = { sun: '#ffc94a', peach: '#ff9d5c', rose: '#ff7f96', mint: '#5fd9a6', sky: '#63bdf7', violet: '#a98bfa' } as const;

export type Thing = (typeof THINGS)[number];
export type Light = keyof typeof LIGHTS;

export interface Neighbour {
  id: string;
  name: string;
  lit: boolean;
  today: boolean;
  answered: boolean;
  thing: Thing;
  light: Light;
}

export interface HouseState {
  day: string;
  question: string | null;
  people: Neighbour[];
  myAnswer: string | null;
  answers: { id: string; text: string }[] | null;
}

/** What asking today's question answers: the house, and whether the others were told. */
export interface AskedState extends HouseState {
  announced: boolean;
}

export type Phase = 'dawn' | 'day' | 'dusk' | 'night';

export function phaseAt(hour: number): Phase {
  if (hour < 6 || hour >= 21) return 'night';
  if (hour < 9) return 'dawn';
  return hour < 17 ? 'day' : 'dusk';
}

/** The house module's live topic: something changed, load the house again. */
export const CHANGES = 'house.changes';

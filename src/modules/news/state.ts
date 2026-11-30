// the papers: headlines from everything that happens

export interface Story {
  id: number;
  day: number;
  headline: string;
  body: string;
  kind: "event" | "congress" | "court" | "politics" | "economy" | "world" | "poll";
  weight: number; // how big a story it is
}

export interface NewsState {
  stories: Story[];
  nextId: number;
  paperName: string;
}

export function initNewsState(): NewsState {
  return { stories: [], nextId: 1, paperName: "The Washington Ledger" };
}

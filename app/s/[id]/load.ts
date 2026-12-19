import "server-only";
import { cache } from "react";
import { z } from "zod";
import { deckSchema, type Deck } from "@/lib/deck";
import { publicClient } from "@/lib/supabase";

type Row = { year: number; title: string; body: string | null; deck: unknown };
export type SharedRecapData = {
  year: number;
  title: string;
  body: string | null;
  deck: Deck | null;
};

// One lookup per request, shared by the page, its metadata and the preview image.
export const loadShared = cache(
  async (id: string): Promise<SharedRecapData | null> => {
    if (!z.uuid().safeParse(id).success) return null;
    const client = publicClient();
    if (!client) throw new Error("Supabase is not configured");
    const { data, error } = await client
      .rpc("read_shared_recap", { link_id: id })
      .maybeSingle<Row>();
    if (error) throw new Error("Could not load the shared recap.");
    if (!data) return null;
    const deck = data.deck ? deckSchema.safeParse(data.deck) : null;
    return {
      year: data.year,
      title: data.title,
      body: data.body,
      deck: deck?.success ? deck.data : null,
    };
  },
);

import type { AppState } from "../types";

/** A mutation recipe: receives a private, mutable copy of the latest state and may return a value. */
export type Recipe<T> = (draft: AppState) => T;

/**
 * Storage abstraction. The UI and all business actions talk only to a DataAdapter,
 * so you can move from the out-of-the-box browser adapter (localStorage + BroadcastChannel)
 * to the server adapter (PostgreSQL / Supabase through /api/state) with one env variable.
 *
 *  - init()        loads the initial state (async so remote adapters can fetch)
 *  - snapshot()    latest known state, synchronous
 *  - apply(recipe) runs the recipe on the freshest state, persists it, notifies other clients.
 *                  Remote adapters retry on version conflicts, so concurrent devices never
 *                  overwrite each other's changes.
 *  - subscribe()   fires when the state changes (from this or another client)
 */
export interface DataAdapter {
  readonly name: string;
  init(): Promise<AppState>;
  snapshot(): AppState;
  apply<T>(recipe: Recipe<T>): Promise<T>;
  subscribe(listener: (state: AppState) => void): () => void;
}

export function cloneState(s: AppState): AppState {
  return typeof structuredClone === "function" ? structuredClone(s) : (JSON.parse(JSON.stringify(s)) as AppState);
}

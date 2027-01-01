import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const state = vi.hoisted(() => ({ rows: [] as unknown[], error: null as null | { message: string }, calls: [] as unknown[] }));
vi.mock("@/integrations/supabase/client", () => {
  const chain = (): any => {
    const q: any = {
      select: () => q,
      in: (_c: string, v: string[]) => { state.calls.push(v); return q; },
      order: () => q,
      limit: () => Promise.resolve({ data: state.error ? null : state.rows, error: state.error }),
    };
    return q;
  };
  return { supabase: { from: () => chain() } };
});

import Fixtures from "./Fixtures";

const row = { id: "m1", event_id: "e1", round: 1, match_number: 1, status: "pending", score_a: null, score_b: null, prediction_deadline: null, team_a: { name: "Aces" }, team_b: { name: "Bolts" } };
const view = () => render(<MemoryRouter><Fixtures /></MemoryRouter>);

describe("Fixtures page", () => {
  beforeEach(() => { state.rows = []; state.error = null; state.calls = []; });

  it("shows a loading state, then the matches", async () => {
    state.rows = [row];
    view();
    expect(screen.getByLabelText("Loading content")).toBeInTheDocument();
    expect(await screen.findByText("Aces")).toBeInTheDocument();
  });
  it("shows an empty state that matches the active filter", async () => {
    view();
    expect(await screen.findByText("No fixtures published")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Live" }));
    expect(await screen.findByText("Nothing live right now")).toBeInTheDocument();
  });
  it("applies the status filter to the query", async () => {
    view();
    await screen.findByText("No fixtures published");
    fireEvent.click(screen.getByRole("button", { name: "Finished" }));
    await waitFor(() => expect(state.calls.at(-1)).toEqual(["completed", "walkover", "abandoned"]));
    expect(screen.getByRole("button", { name: "Finished" })).toHaveAttribute("aria-pressed", "true");
  });
  it("shows an error with retry instead of claiming there are no fixtures", async () => {
    state.error = { message: "boom" };
    view();
    expect(await screen.findByText("Fixtures could not be loaded")).toBeInTheDocument();
    expect(screen.queryByText("No fixtures published")).toBeNull();
    state.error = null; state.rows = [row];
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Aces")).toBeInTheDocument();
  });
});

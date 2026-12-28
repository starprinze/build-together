import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";

const auth = vi.hoisted(() => ({ value: { user: null as unknown, canManage: false, loading: false } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth.value }));

import AdminGuard from "./AdminGuard";

const Where = () => { const l = useLocation(); return <p>at {l.pathname}{l.search}</p>; };
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/login" element={<Where />} />
        <Route path="/organizer" element={<AdminGuard><p>dashboard</p></AdminGuard>} />
        <Route path="/organizer/teams" element={<AdminGuard><p>teams</p></AdminGuard>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AdminGuard", () => {
  it("sends signed-out visitors to organiser login and remembers the page", () => {
    auth.value = { user: null, canManage: false, loading: false };
    renderAt("/organizer/teams");
    expect(screen.getByText(/at \/admin\/login\?redirect=%2Forganizer%2Fteams/)).toBeInTheDocument();
  });
  it("lets a signed-in account without an organisation reach onboarding", () => {
    auth.value = { user: { id: "u" }, canManage: false, loading: false };
    renderAt("/organizer");
    expect(screen.getByText("dashboard")).toBeInTheDocument();
  });
  it("keeps accounts without a role out of deeper organiser pages", () => {
    auth.value = { user: { id: "u" }, canManage: false, loading: false };
    renderAt("/organizer/teams");
    expect(screen.getByText("dashboard")).toBeInTheDocument();
    expect(screen.queryByText("teams")).not.toBeInTheDocument();
  });
  it("admits organisation members", () => {
    auth.value = { user: { id: "u" }, canManage: true, loading: false };
    renderAt("/organizer/teams");
    expect(screen.getByText("teams")).toBeInTheDocument();
  });
});

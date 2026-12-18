import React from "react";
import { render, screen, waitFor, act } from "@testing-library/react";
import { AuthProvider, useAuth } from "./AuthContext";
import { api, setOnSessionExpired } from "./api";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

let expiredHandler = null;

vi.mock("./api", () => ({
  api: {
    getMe: vi.fn(),
    logout: vi.fn(),
  },
  setOnSessionExpired: vi.fn((cb) => {
    expiredHandler = cb;
  }),
}));

function TestComponent() {
  const { user, isLoadingUser, logout } = useAuth();

  if (isLoadingUser) return <div>Loading...</div>;
  if (!user) return <div>No User</div>;

  return (
    <div>
      <div>User: {user.username}</div>
      <button onClick={logout}>Logout</button>
    </div>
  );
}

describe("AuthContext", () => {
  beforeEach(() => {
    localStorage.clear();
    expiredHandler = null;
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("consults /api/me via HttpOnly cookies and sets user when session is valid", async () => {
    api.getMe.mockResolvedValueOnce({ username: "testuser" });

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>,
    );

    expect(screen.getByText("Loading...")).toBeDefined();

    await waitFor(() => {
      expect(screen.getByText("User: testuser")).toBeDefined();
    });

    expect(api.getMe).toHaveBeenCalledWith({ skipSessionExpiredRedirect: true });
    expect(setOnSessionExpired).toHaveBeenCalled();
  });

  it("sets user to null and clears legacy localStorage if getMe fails", async () => {
    localStorage.setItem("access_token", "legacy-token");
    localStorage.setItem("refresh_token", "legacy-refresh");
    api.getMe.mockRejectedValueOnce(new Error("Unauthorized"));

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("No User")).toBeDefined();
    });

    expect(localStorage.getItem("access_token")).toBeNull();
    expect(localStorage.getItem("refresh_token")).toBeNull();
  });

  it("clears user when session expiration callback fires", async () => {
    api.getMe.mockResolvedValueOnce({ username: "testuser" });

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("User: testuser")).toBeDefined();
    });

    act(() => {
      expiredHandler?.();
    });

    await waitFor(() => {
      expect(screen.getByText("No User")).toBeDefined();
    });
  });
});

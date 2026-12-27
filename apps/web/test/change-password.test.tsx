import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordDialog } from "@/components/auth/ChangePasswordDialog";
import { AuthProvider, useAuth } from "@/hooks/useAuth";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

function SessionProbe() {
  const { user } = useAuth();
  return <span data-testid="user">{user?.email ?? "guest"}</span>;
}

const setup = async (changePassword: (authorization: string) => Response) => {
  const calls: string[] = [];
  let refreshCount = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request, options?: RequestInit) => {
      const path = new URL(String(input)).pathname.replace("/api/v1", "");
      calls.push(path);
      if (path === "/auth/csrf") return jsonResponse({ csrfToken: "csrf" });
      if (path === "/auth/refresh") {
        refreshCount += 1;
        return jsonResponse({ accessToken: `access-token-${refreshCount}` });
      }
      if (path === "/auth/me") {
        return jsonResponse({ user: { id: "user-1", email: "user@example.com" } });
      }
      if (path === "/auth/password") {
        return changePassword(
          (options?.headers as Record<string, string>).Authorization,
        );
      }
      throw new Error(`Unexpected request: ${path}`);
    }),
  );

  render(
    <AuthProvider>
      <SessionProbe />
      <ChangePasswordDialog />
    </AuthProvider>,
  );
  await waitFor(() =>
    expect(screen.getByTestId("user")).toHaveTextContent("user@example.com"),
  );
  fireEvent.click(screen.getByRole("button", { name: "Trocar senha" }));
  fireEvent.change(await screen.findByLabelText("Senha atual"), {
    target: { value: "Current1!" },
  });
  fireEvent.change(screen.getByLabelText("Nova senha"), {
    target: { value: "Replacement1!" },
  });
  fireEvent.change(screen.getByLabelText("Confirmar nova senha"), {
    target: { value: "Replacement1!" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Atualizar senha" }));
  return calls;
};

describe("change password", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("reports a wrong current password on its field and keeps the session", async () => {
    const calls = await setup(() =>
      jsonResponse({ message: "Current password is invalid" }, 400),
    );

    expect(await screen.findByText("Senha atual incorreta")).toBeInTheDocument();
    expect(screen.getByLabelText("Senha atual")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Nova senha")).toHaveValue("Replacement1!");
    expect(screen.getByTestId("user")).toHaveTextContent("user@example.com");
    expect(calls.filter((path) => path === "/auth/password")).toHaveLength(1);
    expect(calls.filter((path) => path === "/auth/refresh")).toHaveLength(1);
  });

  it("still renews an expired access token and retries once", async () => {
    const calls = await setup((authorization) =>
      authorization === "Bearer access-token-2"
        ? jsonResponse({ ok: true })
        : jsonResponse({ message: "Invalid token" }, 401),
    );

    await waitFor(() =>
      expect(screen.queryByLabelText("Senha atual")).not.toBeInTheDocument(),
    );
    expect(calls.filter((path) => path === "/auth/password")).toHaveLength(2);
    expect(screen.getByTestId("user")).toHaveTextContent("user@example.com");
  });

  it("still ends the session when the renewed token is rejected", async () => {
    await setup(() => jsonResponse({ message: "Invalid token" }, 401));

    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("guest"),
    );
  });
});

/**
 * Verifies the validation messages of the sign-in and sign-up forms, and that
 * invalid input never reaches the auth calls.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { useAuth } from "@/hooks/useAuth";
import Auth from "@/pages/Auth";

const translate = (key: string) => key;

vi.mock("@/hooks/useAuth", () => ({ useAuth: vi.fn() }));
vi.mock("@/hooks/useI18n", () => ({ useI18n: () => ({ t: translate }) }));

const signIn = vi.fn();
const signUp = vi.fn();

const renderAuth = (mode: "login" | "signup") => {
  const { container } = render(
    <MemoryRouter>
      <Auth />
    </MemoryRouter>,
  );
  if (mode === "signup") fireEvent.click(screen.getByText("auth.noAccount"));
  return (values: { email: string; password: string; confirm?: string }) => {
    fireEvent.change(screen.getByLabelText("auth.email"), {
      target: { value: values.email },
    });
    const [password, confirm] = Array.from(
      container.querySelectorAll<HTMLInputElement>("input[type=password]"),
    );
    fireEvent.change(password, { target: { value: values.password } });
    if (confirm) {
      fireEvent.change(confirm, { target: { value: values.confirm ?? "" } });
    }
    fireEvent.submit(container.querySelector("form")!);
  };
};

describe("Auth form validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signIn.mockResolvedValue({ error: null });
    signUp.mockResolvedValue({ error: null });
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      loading: false,
      accessToken: null,
      signUp,
      signIn,
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      signOut: vi.fn(),
    });
  });

  it("rejects an invalid email and an empty password on sign-in", async () => {
    renderAuth("login")({ email: "not-an-email", password: "" });

    expect(await screen.findByText("auth.emailInvalid")).toBeInTheDocument();
    expect(screen.getByText("auth.passwordRequired")).toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("submits valid sign-in credentials", async () => {
    renderAuth("login")({ email: "user@example.com", password: "x" });

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith("user@example.com", "x"),
    );
  });

  it.each([
    ["Ab1!", "auth.passwordMinLength"],
    ["abcdefg1!", "auth.passwordUpper"],
    ["ABCDEFG1!", "auth.passwordLower"],
    ["Abcdefgh!", "auth.passwordNumber"],
    ["Abcdefgh1", "auth.passwordSymbol"],
  ])("rejects the weak password %s on sign-up", async (password, message) => {
    renderAuth("signup")({
      email: "user@example.com",
      password,
      confirm: password,
    });

    expect(await screen.findByText(message, { selector: "p" })).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("rejects a password confirmation that does not match", async () => {
    renderAuth("signup")({
      email: "user@example.com",
      password: "Abcdefg1!",
      confirm: "Abcdefg1?",
    });

    expect(await screen.findByText("auth.passwordMismatch")).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("submits a valid sign-up", async () => {
    renderAuth("signup")({
      email: "user@example.com",
      password: "Abcdefg1!",
      confirm: "Abcdefg1!",
    });

    await waitFor(() =>
      expect(signUp).toHaveBeenCalledWith("user@example.com", "Abcdefg1!"),
    );
  });
});

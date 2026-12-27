import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TransactionForm } from "@/components/transactions/TransactionForm";
import { QuoteBadge } from "@/features/investments/components/shared";
import { useFormatter } from "@/hooks/useFormatter";
import {
  ApiAsset,
  ApiInvestment,
  ApiPortfolioDividendReceipt,
  ApiSavingsGoal,
  ApiTransaction,
  mapAsset,
  mapGoal,
  mapInvestment,
  mapPortfolioDividendReceipt,
  mapTransaction,
} from "@/lib/api-mappers";
import Goals from "@/pages/Goals";
import Transactions from "@/pages/Transactions";

const { mockedUseTransactions, mockedUseSavingsGoals } = vi.hoisted(() => ({
  mockedUseTransactions: vi.fn(),
  mockedUseSavingsGoals: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "user-1", email: "user@example.com" },
    loading: false,
  }),
}));
vi.mock("@/hooks/useTransactions", () => ({
  useTransactions: mockedUseTransactions,
}));
vi.mock("@/hooks/useSavingsGoals", () => ({
  useSavingsGoals: mockedUseSavingsGoals,
}));
vi.mock("@/hooks/useCategories", () => ({
  useCategories: () => ({ categories: [] }),
}));
vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

// The API serializes PostgreSQL DATE columns as midnight UTC.
const API_DATE = "2026-12-20T00:00:00.000Z";
const CREATED_AT = "2026-12-01T12:00:00.000Z";

const apiTransaction: ApiTransaction = {
  id: "tx-1",
  userId: "user-1",
  categoryId: null,
  description: "Mercado",
  amount: "99.90",
  type: "expense",
  date: API_DATE,
  isRecurring: false,
  createdAt: CREATED_AT,
};

const apiGoal: ApiSavingsGoal = {
  id: "goal-1",
  userId: "user-1",
  name: "Viagem",
  targetAmount: "3000",
  currentAmount: "100",
  targetDate: API_DATE,
  color: "#10b981",
  createdAt: CREATED_AT,
};

const apiAsset = {
  id: "asset-1",
  ticker: "QA3",
  fixedIncomeRate: null,
  fixedIncomeBaseDate: API_DATE,
  observedAt: null,
} as ApiAsset;

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const originalTimeZone = process.env.TZ;

describe.each([
  ["America/Sao_Paulo", 180],
  ["UTC", 0],
  ["Asia/Tokyo", -540],
])("calendar dates in %s", (timeZone, offset) => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TZ = timeZone;
    expect(new Date(API_DATE).getTimezoneOffset()).toBe(offset);
  });

  afterEach(() => {
    cleanup();
    if (originalTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimeZone;
  });

  const renderTransactions = () => {
    mockedUseTransactions.mockReturnValue({
      transactions: [mapTransaction(apiTransaction)],
      isLoading: false,
      isError: false,
      isFetchNextPageError: false,
      refetch: vi.fn(),
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      addTransaction: { isPending: false, mutateAsync: vi.fn() },
      updateTransaction: { isPending: false, mutateAsync: vi.fn() },
      deleteTransaction: { mutate: vi.fn() },
    });
    return render(<Transactions />);
  };

  it("lists a transaction on the day it was recorded", () => {
    renderTransactions();

    expect(screen.getByText("20 de dez.")).toBeInTheDocument();
  });

  it("filters transactions by an inclusive calendar day", () => {
    const { container } = renderTransactions();
    const [from, to] = container.querySelectorAll('input[type="date"]');

    fireEvent.change(from, { target: { value: "2026-12-20" } });
    fireEvent.change(to, { target: { value: "2026-12-20" } });
    expect(screen.getByText("Mercado")).toBeInTheDocument();

    fireEvent.change(from, { target: { value: "2026-12-19" } });
    fireEvent.change(to, { target: { value: "2026-12-19" } });
    expect(screen.queryByText("Mercado")).not.toBeInTheDocument();
  });

  it("keeps the transaction date when it is edited without changing it", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <TransactionForm
        categories={[]}
        onSubmit={onSubmit}
        initialValues={mapTransaction(apiTransaction)}
        submitLabel="Salvar"
      />,
    );

    expect(container.querySelector('input[type="date"]')).toHaveValue(
      "2026-12-20",
    );
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ date: "2026-12-20" });
  });

  it("shows and keeps the goal deadline when the goal is edited", async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    mockedUseSavingsGoals.mockReturnValue({
      goals: [mapGoal(apiGoal)],
      isLoading: false,
      addGoal: { isPending: false, mutateAsync: vi.fn() },
      updateGoal: { isPending: false, mutateAsync },
      deleteGoal: { mutate: vi.fn() },
    });
    const { container } = render(<Goals />);

    expect(screen.getByText(/20\/12\/2026/)).toBeInTheDocument();

    const editIcon = container.querySelector("svg.lucide-pen");
    fireEvent.click(editIcon!.closest("button")!);
    fireEvent.click(
      await screen.findByRole("button", { name: "Salvar alterações" }),
    );

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({
      target_date: "2026-12-20",
    });
  });

  it("keeps every other date-only field on its calendar day", () => {
    const receipt = mapPortfolioDividendReceipt({
      amountPerShare: "1",
      taxes: "0",
      quantity: null,
      grossAmount: null,
      totalAmount: null,
      exDate: API_DATE,
      paymentDate: API_DATE,
      receivedAt: API_DATE,
      asset: apiAsset,
    } as ApiPortfolioDividendReceipt);
    const investment = mapInvestment({ startDate: API_DATE } as ApiInvestment);
    const { result } = renderHook(() => useFormatter());

    for (const value of [
      receipt.ex_date,
      receipt.payment_date,
      receipt.received_at,
      investment.start_date,
      mapAsset(apiAsset).fixed_income_base_date,
    ]) {
      expect(result.current.formatDate(value!)).toBe("20/12/2026");
    }
  });

  it("shows a quote valued for a calendar day on that day", () => {
    const { result } = renderHook(() => useFormatter());

    render(
      <QuoteBadge
        status="estimated"
        quotedAt={API_DATE}
        formatDate={result.current.formatDate}
      />,
    );

    expect(screen.getByText("20/12/2026")).toBeInTheDocument();
  });
});

describe("quote timestamps", () => {
  afterEach(() => {
    cleanup();
    if (originalTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimeZone;
  });

  it("still shows a real instant in the user's time zone", () => {
    process.env.TZ = "America/Sao_Paulo";
    const { result } = renderHook(() => useFormatter());

    render(
      <QuoteBadge
        status="current"
        quotedAt="2026-12-21T01:30:00.000Z"
        formatDate={result.current.formatDate}
      />,
    );

    expect(screen.getByText("20/12/2026")).toBeInTheDocument();
  });
});

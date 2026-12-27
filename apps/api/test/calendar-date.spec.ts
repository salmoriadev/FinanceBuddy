import { GoalsService } from "../src/modules/goals/goals.service";
import { InvestmentsService } from "../src/modules/investments/investments.service";
import { TransactionsService } from "../src/modules/transactions/transactions.service";

const STORED = new Date("2026-12-20T00:00:00.000Z");

describe.each([
  ["a date", "2026-12-20"],
  ["late evening in São Paulo", "2026-12-20T22:30:00-03:00"],
  ["early morning in Tokyo", "2026-12-20T07:00:00+09:00"],
  ["a serialized DATE column", "2026-12-20T00:00:00.000Z"],
])("calendar dates sent as %s", (_label, input) => {
  it("stores the transaction on the day that was sent", async () => {
    const repository = {
      create: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
      importMany: jest.fn().mockResolvedValue({}),
    };
    const service = new TransactionsService(repository as never, {} as never);
    const transaction = {
      description: "Mercado",
      amount: 10,
      type: "expense" as const,
      date: input,
    };

    await service.create("user-1", transaction as never);
    await service.update("user-1", "tx-1", { date: input } as never);
    await service.import("user-1", { transactions: [transaction] } as never);

    expect(repository.create.mock.calls[0][1].date).toEqual(STORED);
    expect(repository.update.mock.calls[0][2].date).toEqual(STORED);
    expect(repository.importMany.mock.calls[0][1][0].date).toEqual(STORED);
  });

  it("stores the goal deadline on the day that was sent", async () => {
    const repository = {
      create: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    };
    const service = new GoalsService(repository as never);

    await service.create("user-1", { targetDate: input } as never);
    await service.update("user-1", "goal-1", { targetDate: input } as never);

    expect(repository.create.mock.calls[0][1].targetDate).toEqual(STORED);
    expect(repository.update.mock.calls[0][2].targetDate).toEqual(STORED);
  });

  it("stores the investment start date on the day that was sent", async () => {
    const repository = { create: jest.fn().mockResolvedValue({}) };
    const service = new InvestmentsService(repository as never, {} as never);

    await service.create("user-1", { startDate: input } as never);

    expect(repository.create.mock.calls[0][1].startDate).toEqual(STORED);
  });
});

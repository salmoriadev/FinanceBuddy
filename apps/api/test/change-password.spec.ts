import argon2 from "argon2";
import { BadRequestException, UnauthorizedException } from "@nestjs/common";
import { AuthService } from "../src/modules/auth/auth.service";

const CURRENT_PASSWORD = "Current1!";
const NEW_PASSWORD = "Replacement1!";

describe("AuthService.changePassword", () => {
  let passwordHash: string;
  const repository = {
    findUserById: jest.fn(),
    updatePassword: jest.fn(),
    revokeUserTokens: jest.fn(),
  };
  const securityEvents = { record: jest.fn() };
  const service = new AuthService(
    repository as never,
    { get: jest.fn() } as never,
    {} as never,
    securityEvents as never,
  );

  beforeAll(async () => {
    passwordHash = await argon2.hash(CURRENT_PASSWORD);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    repository.findUserById.mockResolvedValue({ id: "user-1", passwordHash });
  });

  it("rejects a wrong current password as invalid input, not as a lost session", async () => {
    const attempt = service.changePassword("user-1", {
      currentPassword: "Wrong1!!",
      newPassword: NEW_PASSWORD,
    });

    await expect(attempt).rejects.toThrow(BadRequestException);
    await expect(attempt).rejects.toThrow("Current password is invalid");
    expect(repository.updatePassword).not.toHaveBeenCalled();
    expect(repository.revokeUserTokens).not.toHaveBeenCalled();
    expect(securityEvents.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        type: "password_change_failed",
        severity: "medium",
      }),
    );
  });

  it("still answers unauthorized when the user no longer exists", async () => {
    repository.findUserById.mockResolvedValue(null);

    await expect(
      service.changePassword("user-1", {
        currentPassword: CURRENT_PASSWORD,
        newPassword: NEW_PASSWORD,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it("revokes every refresh token after a successful change", async () => {
    await service.changePassword("user-1", {
      currentPassword: CURRENT_PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect(repository.updatePassword).toHaveBeenCalledTimes(1);
    expect(repository.revokeUserTokens).toHaveBeenCalledWith("user-1");
  });
});

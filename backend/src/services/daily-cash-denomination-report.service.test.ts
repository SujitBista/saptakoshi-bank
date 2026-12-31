import { beforeEach, describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "@saptakoshi/shared";
import { query } from "../config/database";
import * as userRepository from "../repositories/user.repository";
import {
  getDailyCashDenominationReportById,
  listDailyCashDenominationReport,
} from "./daily-cash-denomination.service";

vi.mock("../config/database", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../config/database")>();

  return {
    ...actual,
    query: vi.fn(),
  };
});

vi.mock("../repositories/user.repository");

const adminUser: userRepository.UserWithBranchRow = {
  id: 1,
  branch_id: null,
  full_name: "Admin",
  username: "admin",
  email: "admin@saptakoshi.com",
  password_hash: "secret",
  role: USER_ROLES.ADMIN,
  is_active: true,
  must_reset_password: false,
  created_at: new Date("2026-07-01T00:00:00.000Z"),
  updated_at: new Date("2026-07-01T00:00:00.000Z"),
  branch_code: null,
  branch_name: null,
};

const tellerUser: userRepository.UserWithBranchRow = {
  ...adminUser,
  id: 9,
  branch_id: 3,
  full_name: "Sita Teller",
  username: "sita",
  email: "sita@saptakoshi.com",
  role: USER_ROLES.TELLER,
  branch_code: "BRT003",
  branch_name: "Dharan Branch",
};

const adminAuth = {
  id: 1,
  email: adminUser.email,
  role: USER_ROLES.ADMIN,
  branch_id: null,
};

describe("listDailyCashDenominationReport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(userRepository.findById).mockResolvedValue(adminUser);
  });

  it("lists active branches with submitted and missing teller rows", async () => {
    vi.mocked(query)
      .mockResolvedValueOnce([{ count: "3" }])
      .mockResolvedValueOnce([
        {
          branch_id: 3,
          branch_code: "BRT003",
          branch_name: "Dharan Branch",
          status: "SUBMITTED",
          denomination_id: 21,
          teller_id: 9,
          teller_name: "Sita Teller",
          submitted_at: new Date("2026-12-31T04:15:00.000Z"),
          total_amount: "15000",
        },
        {
          branch_id: 3,
          branch_code: "BRT003",
          branch_name: "Dharan Branch",
          status: "SUBMITTED",
          denomination_id: 22,
          teller_id: 10,
          teller_name: "Hari Teller",
          submitted_at: new Date("2026-12-31T05:00:00.000Z"),
          total_amount: "8000",
        },
        {
          branch_id: 4,
          branch_code: "BRT004",
          branch_name: "Itahari Branch",
          status: "NOT_SUBMITTED",
          denomination_id: null,
          teller_id: null,
          teller_name: null,
          submitted_at: null,
          total_amount: null,
        },
      ])
      .mockResolvedValueOnce([{ count: "2" }])
      .mockResolvedValueOnce([
        {
          submitted_branch_count: "1",
          submission_count: "2",
          total_cash_amount: "23000",
        },
      ]);

    const result = await listDailyCashDenominationReport({
      authenticatedUser: adminAuth,
      date: "2026-12-31",
      page: 1,
      limit: 10,
    });

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("UNION ALL"),
      ["2026-12-31"]
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("ORDER BY branch_code ASC"),
      ["2026-12-31", 10, 0]
    );
    expect(result.summary).toEqual({
      branchCount: 2,
      submittedBranchCount: 1,
      notSubmittedBranchCount: 1,
      submissionCount: 2,
      totalCashAmount: 23000,
    });
    expect(result.data).toEqual([
      {
        branchId: 3,
        branchCode: "BRT003",
        branchName: "Dharan Branch",
        status: "SUBMITTED",
        denominationId: 21,
        tellerId: 9,
        tellerName: "Sita Teller",
        submittedAt: "2026-12-31T04:15:00.000Z",
        totalAmount: 15000,
      },
      {
        branchId: 3,
        branchCode: "BRT003",
        branchName: "Dharan Branch",
        status: "SUBMITTED",
        denominationId: 22,
        tellerId: 10,
        tellerName: "Hari Teller",
        submittedAt: "2026-12-31T05:00:00.000Z",
        totalAmount: 8000,
      },
      {
        branchId: 4,
        branchCode: "BRT004",
        branchName: "Itahari Branch",
        status: "NOT_SUBMITTED",
        denominationId: null,
        tellerId: null,
        tellerName: null,
        submittedAt: null,
        totalAmount: null,
      },
    ]);
  });

  it("applies branch, teller, and submission status filters", async () => {
    vi.mocked(query)
      .mockResolvedValueOnce([{ count: "1" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ count: "1" }])
      .mockResolvedValueOnce([
        {
          submitted_branch_count: "0",
          submission_count: "0",
          total_cash_amount: 0,
        },
      ]);

    await listDailyCashDenominationReport({
      authenticatedUser: adminAuth,
      date: "2026-12-31",
      branchId: "3",
      tellerId: "9",
      status: "NOT_SUBMITTED",
      page: 1,
      limit: 10,
    });

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("NOT_SUBMITTED"),
      ["2026-12-31", 3, 9]
    );
    expect(vi.mocked(query).mock.calls[0]?.[0]).not.toContain("UNION ALL");
  });

  it("rejects non-admin users", async () => {
    vi.mocked(userRepository.findById).mockResolvedValue(tellerUser);

    await expect(
      listDailyCashDenominationReport({
        authenticatedUser: {
          id: 9,
          email: tellerUser.email,
          role: USER_ROLES.TELLER,
          branch_id: 3,
        },
        date: "2026-12-31",
      })
    ).rejects.toEqual(
      expect.objectContaining({
        message: "Forbidden",
        statusCode: 403,
      })
    );
  });
});

describe("getDailyCashDenominationReportById", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(userRepository.findById).mockResolvedValue(adminUser);
  });

  it("returns the denomination-wise breakdown for admins", async () => {
    vi.mocked(query).mockResolvedValueOnce([
      {
        id: 21,
        branch_id: 3,
        teller_id: 9,
        denomination_date: new Date("2026-12-31T00:00:00.000Z"),
        thousand_count: 10,
        five_hundred_count: 2,
        one_hundred_count: 0,
        fifty_count: 0,
        twenty_count: 0,
        ten_count: 0,
        five_count: 0,
        two_count: 0,
        one_count: 0,
        coin_10_count: 0,
        coin_5_count: 0,
        coin_2_count: 0,
        coin_1_count: 0,
        total_amount: 11000,
        notes: "Counter verified",
        created_at: new Date("2026-12-31T04:15:00.000Z"),
        updated_at: new Date("2026-12-31T04:15:00.000Z"),
        branch_code: "BRT003",
        branch_name: "Dharan Branch",
        teller_name: "Sita Teller",
      },
    ]);

    const result = await getDailyCashDenominationReportById({
      authenticatedUser: adminAuth,
      id: 21,
    });

    expect(result.branchName).toBe("Dharan Branch");
    expect(result.tellerName).toBe("Sita Teller");
    expect(result.thousandCount).toBe(10);
    expect(result.fiveHundredCount).toBe(2);
    expect(result.totalAmount).toBe(11000);
    expect(result.notes).toBe("Counter verified");
  });

  it("rejects tellers from viewing another submission through the admin report", async () => {
    vi.mocked(userRepository.findById).mockResolvedValue(tellerUser);

    await expect(
      getDailyCashDenominationReportById({
        authenticatedUser: {
          id: 9,
          email: tellerUser.email,
          role: USER_ROLES.TELLER,
          branch_id: 3,
        },
        id: 21,
      })
    ).rejects.toEqual(
      expect.objectContaining({
        message: "Forbidden",
        statusCode: 403,
      })
    );
  });
});

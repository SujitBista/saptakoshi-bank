import { beforeEach, describe, expect, it, vi } from "vitest";
import * as userActivityRepository from "../repositories/user-activity.repository";
import { listUserActivities, recordUserActivity } from "./user-activity.service";

vi.mock("../repositories/user-activity.repository", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../repositories/user-activity.repository")>();

  return {
    ...actual,
    insertUserActivity: vi.fn(),
    findUserActivities: vi.fn(),
    countUserActivities: vi.fn(),
    getUserActivitySummary: vi.fn(),
  };
});

describe("user-activity.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("records a staff action", async () => {
    await recordUserActivity({
      userId: 4,
      action: "SIGNED_IN",
      description: "Signed in to the staff portal",
    });

    expect(userActivityRepository.insertUserActivity).toHaveBeenCalledWith({
      userId: 4,
      action: "SIGNED_IN",
      description: "Signed in to the staff portal",
      ipAddress: null,
    });
  });

  it("stores the IP address of a sign-in", async () => {
    await recordUserActivity({
      userId: 4,
      action: "SIGNED_IN",
      description: "Signed in to the staff portal",
      ipAddress: "::ffff:203.0.113.10",
    });

    expect(userActivityRepository.insertUserActivity).toHaveBeenCalledWith({
      userId: 4,
      action: "SIGNED_IN",
      description: "Signed in to the staff portal",
      ipAddress: "203.0.113.10",
    });
  });

  it("drops an invalid IP address instead of failing the activity", async () => {
    await recordUserActivity({
      userId: 4,
      action: "SIGNED_IN",
      description: "Signed in to the staff portal",
      ipAddress: "not-an-ip",
    });

    expect(userActivityRepository.insertUserActivity).toHaveBeenCalledWith({
      userId: 4,
      action: "SIGNED_IN",
      description: "Signed in to the staff portal",
      ipAddress: null,
    });
  });

  it("ignores activity recording failures", async () => {
    vi.mocked(userActivityRepository.insertUserActivity).mockRejectedValue(
      new Error("database down")
    );

    await expect(
      recordUserActivity({
        userId: 4,
        action: "SIGNED_IN",
        description: "Signed in to the staff portal",
      })
    ).resolves.toBeUndefined();
  });

  it("returns a paged activity list with today's summary", async () => {
    vi.mocked(userActivityRepository.findUserActivities).mockResolvedValue([
      {
        id: 9,
        user_id: 2,
        full_name: "Ram Sharma",
        email: "ram@saptakoshi.com",
        role: "MAKER",
        branch_code: "BRT001",
        branch_name: "Biratnagar Main Branch",
        action: "UPLOADED_DOCUMENT",
        description: "Uploaded an account opening document for Sita Rai",
        ip_address: null,
        created_at: new Date("2026-12-15T05:30:00.000Z"),
      },
    ]);
    vi.mocked(userActivityRepository.countUserActivities).mockResolvedValue(1);
    vi.mocked(userActivityRepository.getUserActivitySummary).mockResolvedValue({
      today: "7",
      sign_ins_today: "3",
      document_actions_today: "4",
    });

    const result = await listUserActivities({
      search: "Sita",
      action: "UPLOADED_DOCUMENT",
      page: 1,
      limit: 10,
    });

    expect(result).toEqual({
      data: [
        {
          id: 9,
          userId: 2,
          fullName: "Ram Sharma",
          email: "ram@saptakoshi.com",
          role: "MAKER",
          branchCode: "BRT001",
          branchName: "Biratnagar Main Branch",
          action: "UPLOADED_DOCUMENT",
          description: "Uploaded an account opening document for Sita Rai",
          ipAddress: null,
          createdAt: "2026-12-15T05:30:00.000Z",
        },
      ],
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
      summary: {
        today: 7,
        signInsToday: 3,
        documentActionsToday: 4,
      },
    });
  });
});

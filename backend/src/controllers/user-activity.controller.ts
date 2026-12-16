import type { Request, Response } from "express";
import {
  DEFAULT_ACTIVITY_PAGE,
  DEFAULT_ACTIVITY_PAGE_SIZE,
  MAX_ACTIVITY_PAGE_SIZE,
  isUserActivityAction,
  listUserActivities,
} from "../services/user-activity.service";

function parsePositiveInt(value: unknown, fallback: number, max?: number): number {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }

  if (max !== undefined) {
    return Math.min(parsed, max);
  }

  return parsed;
}

export async function getUserActivities(
  req: Request,
  res: Response
): Promise<void> {
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const action =
    typeof req.query.action === "string" && isUserActivityAction(req.query.action)
      ? req.query.action
      : undefined;
  const page = parsePositiveInt(req.query.page, DEFAULT_ACTIVITY_PAGE);
  const limit = parsePositiveInt(
    req.query.limit,
    DEFAULT_ACTIVITY_PAGE_SIZE,
    MAX_ACTIVITY_PAGE_SIZE
  );

  try {
    const result = await listUserActivities({
      search,
      action,
      page,
      limit,
    });

    res.json(result);
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "42P01"
    ) {
      res.status(500).json({
        error: "User activity table is missing. Run database migrations and try again.",
      });
      return;
    }

    console.error("Unable to list user activities:", error);
    res.status(500).json({ error: "Unable to load user activity" });
  }
}

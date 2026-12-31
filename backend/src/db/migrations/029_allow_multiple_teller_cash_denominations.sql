ALTER TABLE daily_cash_denominations
  DROP CONSTRAINT IF EXISTS daily_cash_denominations_branch_date_unique;

ALTER TABLE daily_cash_denominations
  ADD CONSTRAINT daily_cash_denominations_teller_date_unique
    UNIQUE (teller_id, denomination_date);

CREATE INDEX IF NOT EXISTS idx_daily_cash_denominations_date_branch
  ON daily_cash_denominations (denomination_date, branch_id);

CREATE INDEX IF NOT EXISTS idx_daily_cash_denominations_date_teller
  ON daily_cash_denominations (denomination_date, teller_id);

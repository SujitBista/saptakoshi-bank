import {
  DENOMINATION_ROWS,
  type DailyCashDenomination,
} from "@/features/daily-cash-denominations/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/Table";

function formatAmount(value: number): string {
  return new Intl.NumberFormat("en-NP").format(value);
}

function getCount(
  denomination: DailyCashDenomination,
  key: (typeof DENOMINATION_ROWS)[number]["key"]
): number {
  return denomination[key];
}

export function DailyCashDenominationBreakdown({
  denomination,
}: {
  denomination: DailyCashDenomination;
}) {
  const noteRows = DENOMINATION_ROWS.filter((row) => !row.label.startsWith("Coin"));
  const coinRows = DENOMINATION_ROWS.filter((row) => row.label.startsWith("Coin"));

  function renderRows(rows: typeof noteRows | typeof coinRows) {
    return rows.map((row) => {
      const quantity = getCount(denomination, row.key);
      const amount = quantity * row.value;

      return (
        <TableRow key={row.key}>
          <TableCell>{row.label}</TableCell>
          <TableCell className="text-right">{quantity}</TableCell>
          <TableCell className="text-right font-medium">
            {formatAmount(amount)}
          </TableCell>
        </TableRow>
      );
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-3 text-sm font-semibold text-brand-blue">Notes</h3>
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Denomination</TableHeaderCell>
              <TableHeaderCell className="text-right">Quantity</TableHeaderCell>
              <TableHeaderCell className="text-right">Amount</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>{renderRows(noteRows)}</TableBody>
        </Table>
      </div>

      <div>
        <h3 className="mb-3 text-sm font-semibold text-brand-blue">Coins</h3>
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Denomination</TableHeaderCell>
              <TableHeaderCell className="text-right">Quantity</TableHeaderCell>
              <TableHeaderCell className="text-right">Amount</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>{renderRows(coinRows)}</TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-brand-blue-15 bg-brand-blue-05 px-4 py-3">
        <p className="text-sm font-semibold text-brand-blue">Grand Total</p>
        <p className="text-lg font-bold text-brand-black">
          NPR {formatAmount(denomination.totalAmount)}
        </p>
      </div>
    </div>
  );
}

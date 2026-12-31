import { AdminDailyCashDenominationViewContent } from "@/features/daily-cash-denominations/AdminDailyCashDenominationViewContent";

interface AdminDailyCashDenominationViewPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function AdminDailyCashDenominationViewPage({
  params,
}: AdminDailyCashDenominationViewPageProps) {
  const { id } = await params;
  return <AdminDailyCashDenominationViewContent id={Number(id)} />;
}

import { ContractEditPage } from "@/components/crm/contracts/ContractEditPage";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function CrmContractDetailPage({ params }: PageProps) {
  const { id } = await params;
  const contractId = Number(id);
  if (!Number.isFinite(contractId)) {
    return (
      <p className="text-sm text-foreground/60">Nieprawidłowy identyfikator.</p>
    );
  }
  return <ContractEditPage contractId={contractId} />;
}

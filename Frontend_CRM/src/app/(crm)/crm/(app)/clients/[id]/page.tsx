import { ClientEditPage } from "@/components/crm/clients/ClientEditPage";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function CrmClientDetailPage({ params }: PageProps) {
  const { id } = await params;
  const clientId = Number(id);
  if (!Number.isFinite(clientId)) {
    return (
      <p className="text-sm text-foreground/60">Nieprawidłowy identyfikator.</p>
    );
  }
  return <ClientEditPage clientId={clientId} />;
}

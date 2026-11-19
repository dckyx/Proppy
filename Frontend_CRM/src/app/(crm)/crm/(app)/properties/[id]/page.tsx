import { PropertyEditPage } from "@/components/crm/properties/PropertyEditPage";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function PropertyDetailPage({ params }: PageProps) {
  const { id } = await params;
  const propertyId = Number(id);
  if (!Number.isFinite(propertyId) || propertyId <= 0) {
    return (
      <p className="text-sm text-foreground/60">
        Nieprawidłowy identyfikator oferty.
      </p>
    );
  }
  return <PropertyEditPage propertyId={propertyId} />;
}

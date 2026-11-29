import { renderEditableSitePage } from "@/components/site/editor/EditableSitePage";

export default async function PublicHomePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return renderEditableSitePage({ page: "home", searchParams });
}

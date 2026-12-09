import { notFound, redirect } from "next/navigation";
import { currentSession } from "@/lib/auth/session";
import { destinationRepository } from "@/lib/destinations";
import { DestinationDetail } from "@/components/destination-detail";
export const metadata = {
  title: "Administrator Place preview",
  robots: { index: false, follow: false },
};
export default async function Preview({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const current = await currentSession();
  if (!current?.staff) redirect("/admin/mfa/");
  const { id } = await params;
  const place = await destinationRepository.getBySlug(id, "staff");
  if (!place) notFound();
  return (
    <>
      <p className="p2-preview-status" role="status">
        Administrator preview — {place.title}
      </p>
      <DestinationDetail place={place} tier="explorer-plus" preview />
    </>
  );
}

import { fragment } from "@/lib/content";
import { membershipMarkup } from "@/lib/auth/markup";
import { currentSession } from "@/lib/auth/session";
import { OriginalMarkup } from "@/components/original-markup";
import { MembershipStatus } from "@/components/membership-status";

export const metadata = { title: "Membership" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ return_to?: string | string[] }>;
}) {
  const current = await currentSession();
  if (current?.premium) return <MembershipStatus />;
  const { return_to } = await searchParams;
  return (
    <OriginalMarkup
      html={membershipMarkup(
        fragment("membership")!,
        current ? "explorer" : "public",
        typeof return_to === "string" ? return_to : undefined,
      )}
    />
  );
}

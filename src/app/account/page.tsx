import { MemberPage } from "@/components/member-page";

export const metadata = { title: "Your profile" };

export default function Page() {
  return <MemberPage kind="account" />;
}

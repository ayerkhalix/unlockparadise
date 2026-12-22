import { contactMarkup } from "@/lib/auth/markup";
import { fragment } from "@/lib/content";
import { OriginalMarkup } from "@/components/original-markup";

export const metadata = { title: "Contact Us" };

export default function Page() {
  return <OriginalMarkup html={contactMarkup(fragment("contact")!)} />;
}

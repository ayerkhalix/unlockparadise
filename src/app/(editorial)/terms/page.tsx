import { fragment } from "@/lib/content";
import { OriginalMarkup } from "@/components/original-markup";

export const metadata = { title: "Terms of Service" };

export default function Page() {
  return <OriginalMarkup html={fragment("terms")!} />;
}

import { fragment } from "@/lib/content";
import { OriginalMarkup } from "@/components/original-markup";

export const metadata = { title: "Privacy Policy" };

export default function Page() {
  return <OriginalMarkup html={fragment("privacy-policy")!} />;
}

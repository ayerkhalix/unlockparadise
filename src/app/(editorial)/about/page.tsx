import { fragment } from "@/lib/content";
import { OriginalMarkup } from "@/components/original-markup";

export const metadata = { title: "About" };

export default function Page() {
  return <OriginalMarkup html={fragment("about")!} />;
}

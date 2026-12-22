import { parseTag } from "xss";
import { contactMarkup, membershipMarkup } from "@/lib/auth/markup";
import { fragment } from "@/lib/content";
import { Skeleton } from "./ui/skeleton";

type EditorialPage =
  "about" | "contact" | "membership" | "privacy-policy" | "terms" | "refunds";

// Only called with the site's audited static HTML fragments. Retain the
// element tree, typography and breakpoints, and remove navigation and media.
function loadingMarkup(html: string) {
  let rawText = false;
  return parseTag(
    html
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ""),
    (_source, _position, tag, markup, closing) => {
      if (tag === "style" || tag === "select" || tag === "textarea")
        rawText = !closing;
      if (closing) return markup;
      if (tag === "img") markup = markup.replace(/\salt="[^"]*"/gi, ' alt=""');
      return markup
        .replace(/\s(?:href|src|srcset|action|formaction|poster)="[^"]*"/gi, "")
        .replace(/background-image:\s*url\([^)]*\);?/gi, "")
        .replace(/\s(id|for)="([^"]*)"/gi, ' $1="loading-$2"');
    },
    (content) =>
      rawText || !content.trim()
        ? content
        : content.replace(
            /\S[\s\S]*?\S(?=\s*$)|\S(?=\s*$)/,
            '<span class="editorial-skeleton-text">$&</span>',
          ),
  );
}

export function EditorialLoading({ page }: { page: EditorialPage }) {
  const template = fragment(page)!;
  const html =
    page === "contact"
      ? contactMarkup(template)
      : page === "membership"
        ? membershipMarkup(template, "public")
        : template;
  return (
    <div
      className="editorial-skeleton"
      data-loading-layout={page}
      aria-busy="true"
    >
      <span className="sr-only" role="status">
        Loading page…
      </span>
      <div
        className="editorial-skeleton-template"
        inert
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: loadingMarkup(html) }}
      />
      {page === "membership" && (
        <div
          className="upd-main editorial-skeleton-member"
          inert
          aria-hidden="true"
        >
          <div className="p2-shell membership-current">
            <span className="membership-label membership-label--plus">
              <Skeleton />
            </span>
            <h1>
              <Skeleton className="route-loading-title" />
            </h1>
            <p className="membership-current-status">
              <Skeleton />
            </p>
            <p>
              <Skeleton className="skeleton-short" />
            </p>
            <p className="p2-muted">
              <Skeleton />
            </p>
            <div className="membership-current-links">
              {Array.from({ length: 4 }, (_, index) => (
                <a key={index}>
                  <Skeleton />
                </a>
              ))}
            </div>
            <span className="p2-back">
              <Skeleton />
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

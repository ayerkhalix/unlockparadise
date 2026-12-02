import { LoadingCompass } from "./travel-loading";

export function Skeleton({ className = "" }: { className?: string }) {
  return <span className={"skeleton-piece " + className} aria-hidden="true" />;
}

export function LoadingStatus({
  label,
  announce = true,
}: {
  label: string;
  announce?: boolean;
}) {
  return (
    <span className="skeleton-status" role={announce ? "status" : undefined}>
      <LoadingCompass /> {label}
    </span>
  );
}

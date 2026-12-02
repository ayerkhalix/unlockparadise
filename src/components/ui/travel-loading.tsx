export function LoadingCompass() {
  return (
    <svg
      className="travel-compass"
      viewBox="0 0 32 32"
      width="28"
      height="28"
      aria-hidden="true"
    >
      <circle
        cx="16"
        cy="16"
        r="14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M16 2v3m0 22v3M2 16h3m22 0h3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <g className="travel-compass__needle">
        <path d="m16 7 4 9h-8z" fill="currentColor" />
        <path
          d="m12 16 4 9 4-9z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.1"
        />
      </g>
    </svg>
  );
}

export function TravelLoading({
  label,
  layout = "cover",
  count = 2,
}: {
  label: string;
  layout?: "cover" | "planner" | "profile";
  count?: number;
}) {
  return (
    <div className={"travel-loading travel-loading--" + layout} role="status">
      <div className="travel-loading__status">
        <LoadingCompass /> {label}
      </div>
      <div className="travel-loading__grid" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <div className="travel-loading__card" key={i}>
            <div className="travel-loading__media" />
            <div className="travel-loading__lines">
              <i />
              <i />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

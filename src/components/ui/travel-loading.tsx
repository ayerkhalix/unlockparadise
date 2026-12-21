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

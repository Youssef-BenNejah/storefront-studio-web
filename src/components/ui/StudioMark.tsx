/** The Storefront Studio mark: a shop awning over a doorway. Keep in sync with public/favicon.svg. */
export function StudioMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      className="studio-logo-mark"
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="32" height="32" rx="8" fill="#d9f99d" />
      <path
        fill="#191d1a"
        d="M7.5 16.5h17V25a1.5 1.5 0 0 1-1.5 1.5H22v-6a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1v6H9A1.5 1.5 0 0 1 7.5 25z"
      />
      <path fill="#191d1a" d="M7.5 5.5H12v6a3.5 3.5 0 0 1-7 0z" />
      <path fill="#7d63e6" d="M12.5 5.5h7v6a3.5 3.5 0 0 1-7 0z" />
      <path fill="#191d1a" d="M20 5.5h4.5l2.5 6a3.5 3.5 0 0 1-7 0z" />
    </svg>
  );
}

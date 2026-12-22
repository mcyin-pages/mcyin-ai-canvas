import { useId } from "react";
import { Link } from "react-router";
import { APP_NAME } from "../lib/constants";
import { cx } from "../lib/utils";

export function GithubMark({
  size = 16,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={cx("shrink-0", className)}
      aria-hidden="true"
    >
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export function LogoMark({
  size = 36,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const gradientId = useId().replace(/:/g, "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cx("shrink-0", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="8"
          y1="6"
          x2="41"
          y2="43"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" className="logo-mark-stop-1" stopColor="#FAD551" />
          <stop
            offset="0.55"
            className="logo-mark-stop-2"
            stopColor="#F6BE48"
          />
          <stop offset="1" className="logo-mark-stop-3" stopColor="#DA8353" />
        </linearGradient>
      </defs>
      <rect
        x="1.5"
        y="1.5"
        width="45"
        height="45"
        rx="13.5"
        fill="#171314"
        className="logo-mark-bg"
      />
      <rect
        x="2.25"
        y="2.25"
        width="43.5"
        height="43.5"
        rx="12.75"
        stroke={`url(#${gradientId})`}
        strokeOpacity="0.55"
        strokeWidth="1.5"
        className="logo-mark-border"
      />
      <path
        d="M12.8 31L23.6 14.6L34.8 31"
        stroke={`url(#${gradientId})`}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="logo-mark-ridge"
      />
      <path
        d="M17.4 31H30.2"
        stroke="#FECDA5"
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.9"
        className="logo-mark-base"
      />
      <circle
        cx="23.6"
        cy="14.6"
        r="4.3"
        fill="#FAD551"
        className="logo-mark-dot-yellow"
      />
      <circle
        cx="12.8"
        cy="31"
        r="3.5"
        fill="#DA8353"
        className="logo-mark-dot-orange"
      />
      <circle
        cx="34.8"
        cy="31"
        r="3.5"
        fill="#FAD551"
        className="logo-mark-dot-yellow"
      />
      <circle
        cx="23.6"
        cy="14.6"
        r="1.6"
        fill="#171314"
        className="logo-mark-hole"
      />
    </svg>
  );
}

export function Brand({
  size = 34,
  compact = false,
  to = "/",
  className,
}: {
  size?: number;
  compact?: boolean;
  to?: string;
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cx(
        "group focus-ring inline-flex items-center gap-2.5 rounded-xl",
        className,
      )}
      aria-label={`${APP_NAME} 首页`}
    >
      <LogoMark
        size={size}
        className="transition-transform duration-300 group-hover:-rotate-3"
      />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-[17px] font-bold tracking-tight text-cream">
            小殷AI画布
          </span>
          <span className="mt-1 font-mono text-[9px] tracking-[0.22em] text-sand-500 uppercase">
            mcyin·canvas
          </span>
        </span>
      )}
    </Link>
  );
}

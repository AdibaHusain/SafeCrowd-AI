const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };
const wrap = (children, size = 20) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...P}>{children}</svg>;

export const IconLive = ({ size }) => wrap(<><circle cx="12" cy="12" r="3" /><path d="M6.3 6.3a8 8 0 0 0 0 11.4M17.7 6.3a8 8 0 0 1 0 11.4M3.5 3.5a12 12 0 0 0 0 17M20.5 3.5a12 12 0 0 1 0 17" /></>, size);
export const IconBell = ({ size }) => wrap(<><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6" /><path d="M10 19a2 2 0 0 0 4 0" /></>, size);
export const IconChart = ({ size }) => wrap(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>, size);
export const IconModels = ({ size }) => wrap(<><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></>, size);
export const IconLogout = ({ size }) => wrap(<><path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4" /><path d="m16 8 4 4-4 4M20 12H9" /></>, size);
export const IconPlay = ({ size }) => wrap(<path d="M7 5v14l12-7Z" fill="currentColor" />, size);
export const IconStop = ({ size }) => wrap(<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />, size);
export const IconWarn = ({ size }) => wrap(<><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v5M12 18h.01" /></>, size);

export function Logo({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="SafeCrowd AI">
      <rect width="32" height="32" rx="9" fill="#0b1c33" stroke="rgba(160,240,250,.35)" />
      <g strokeLinecap="round" strokeWidth="2.4" fill="none">
        <path d="M6.5 21a10.5 10.5 0 0 1 19 0" stroke="#7fe8f2" />
        <path d="M10.5 21a6.5 6.5 0 0 1 11 0" stroke="#6ee7a6" />
      </g>
      <circle cx="16" cy="22.4" r="2.5" fill="#ffd166" />
    </svg>
  );
}

export const LEVELS = ['normal', 'watch', 'warning', 'critical'];

export const LEVEL_COLOR = {
  normal: '#6ee7a6',
  watch: '#ffd166',
  warning: '#ff9a4d',
  critical: '#ff5c73',
};

export const LEVEL_TEXT = {
  normal: 'Normal',
  watch: 'Watch',
  warning: 'Warning',
  critical: 'Critical',
};

// Same starting thresholds as ml-service (WATCH_AT / WARNING_AT / CRITICAL_AT).
export const THRESHOLDS = { watch: 100, warning: 200, critical: 350 };
export const ZONE_FACTOR = 0.5;

export function levelFor(count, factor = 1) {
  if (count >= THRESHOLDS.critical * factor) return 'critical';
  if (count >= THRESHOLDS.warning * factor) return 'warning';
  if (count >= THRESHOLDS.watch * factor) return 'watch';
  return 'normal';
}

export const levelIndex = (l) => LEVELS.indexOf(l);

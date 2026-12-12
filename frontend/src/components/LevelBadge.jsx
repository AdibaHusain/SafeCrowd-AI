import { LEVEL_COLOR, LEVEL_TEXT } from '../lib/levels.js';

export default function LevelBadge({ level = 'normal', size = 'md', children }) {
  return (
    <span className={`badge badge-${size}`} style={{ '--c': LEVEL_COLOR[level] }}>
      <i className="badge-dot" />{children || LEVEL_TEXT[level]}
    </span>
  );
}

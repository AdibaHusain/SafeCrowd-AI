import { useState } from 'react';
import LevelBadge from './LevelBadge.jsx';
import { LEVEL_COLOR } from '../lib/levels.js';
import { HOTSPOT, SCENE_H, SCENE_W } from '../lib/demo.js';

/** Camera view with the three overlays that explain what the AI sees: boxes, density heat, zone grid. */
export default function LiveView({ mode, monitor }) {
  const { latest, running, frameSize, videoRef, sceneRef, heatRef, overlay } = monitor;
  const [show, setShow] = useState({ boxes: true, heat: true, zones: true });
  const toggle = (k) => setShow((s) => ({ ...s, [k]: !s[k] }));

  const fw = mode === 'demo' ? SCENE_W : frameSize.w;
  const fh = mode === 'demo' ? SCENE_H : frameSize.h;
  const boxes = latest ? latest.boxes : [];
  const zones = latest && latest.zones;
  const stroke = latest ? LEVEL_COLOR[latest.level] : '#7fe8f2';
  overlay.current = { boxes: show.boxes, color: stroke };   // demo canvas draws its own boxes

  return (
    <div className="view">
      <div className="view-stage" style={{ aspectRatio: `${fw} / ${fh}` }}>
        {mode === 'demo'
          ? <canvas ref={sceneRef} width={SCENE_W} height={SCENE_H} className="view-media" />
          : <video ref={videoRef} className="view-media" muted playsInline />}

        {mode === 'demo' && <canvas ref={heatRef} width={SCENE_W} height={SCENE_H} className="view-heat" style={{ opacity: show.heat ? 0.9 : 0 }} />}
        {mode === 'live' && latest && latest.density && (
          <img className="view-heat" alt="Density heat map" src={`data:image/png;base64,${latest.density}`} style={{ opacity: show.heat ? 0.55 : 0 }} />
        )}

        <svg className="view-svg" viewBox={`0 0 ${fw} ${fh}`} preserveAspectRatio="none">
          {show.zones && [1, 2].map((i) => (
            <g key={i}>
              <line x1={(fw / 3) * i} x2={(fw / 3) * i} y1="0" y2={fh} className="zone-line" />
              <line y1={(fh / 3) * i} y2={(fh / 3) * i} x1="0" x2={fw} className="zone-line" />
            </g>
          ))}
          {show.zones && zones && zones.hotspot && (
            <rect x={(fw / 3) * zones.hotspot.col + 3} y={(fh / 3) * zones.hotspot.row + 3} width={fw / 3 - 6} height={fh / 3 - 6}
              rx="6" className="zone-hot" stroke={stroke} />
          )}
          {mode === 'live' && show.boxes && boxes && boxes.map((b, i) => (
            <rect key={i} x={b.x1} y={b.y1} width={b.x2 - b.x1} height={b.y2 - b.y1} className="det-box" stroke={stroke} />
          ))}
        </svg>

        <div className="view-scan" /><div className="view-glow" />
        <i className="hud tl" /><i className="hud tr" /><i className="hud bl" /><i className="hud br" />
        {mode === 'demo' && <span className="gate-tag" style={{ left: `${HOTSPOT.x * 100}%` }}>Gate B</span>}

        <div className="view-top">
          <span className={`rec${running ? ' on' : ''}`}><i />{running ? (mode === 'demo' ? 'Simulated feed' : 'Live') : 'Stopped'}</span>
          {latest && <LevelBadge level={latest.level} />}
        </div>

        {!running && (
          <div className="view-idle">
            <b>{latest ? 'Session stopped' : 'No camera running'}</b>
            <span>{mode === 'demo' ? 'Press Start to run the simulated crowd.' : 'Choose a source below and press Start.'}</span>
          </div>
        )}
      </div>

      <div className="view-bar">
        <div className="chips" role="group" aria-label="Overlays">
          <button type="button" className={`chip${show.boxes ? ' on' : ''}`} aria-pressed={show.boxes} onClick={() => toggle('boxes')}>Boxes</button>
          <button type="button" className={`chip${show.heat ? ' on' : ''}`} aria-pressed={show.heat} onClick={() => toggle('heat')}>Density heat</button>
          <button type="button" className={`chip${show.zones ? ' on' : ''}`} aria-pressed={show.zones} onClick={() => toggle('zones')}>Zones</button>
        </div>
        <div className="view-meta small muted">
          {latest ? <>Model <b>{latest.model === 'yolo' ? 'YOLOv9m' : latest.model === 'p2pnet' ? 'P2PNet' : 'CSRNet'}</b> · {Math.round(latest.ms)} ms</> : 'Model: waiting'}
        </div>
      </div>
    </div>
  );
}

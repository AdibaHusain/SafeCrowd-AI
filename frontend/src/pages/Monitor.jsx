import { useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { useMonitor } from '../hooks/useMonitor.js';
import Topbar from '../components/Topbar.jsx';
import LiveView from '../components/LiveView.jsx';
import RiskHalo from '../components/RiskHalo.jsx';
import ZoneGrid from '../components/ZoneGrid.jsx';
import CountChart from '../components/CountChart.jsx';
import AlertFeed from '../components/AlertFeed.jsx';
import AudioMeter from '../components/AudioMeter.jsx';
import { IconPlay, IconStop, IconWarn } from '../components/Icons.jsx';

export default function Monitor() {
  const { mode, token, alerts, pushAlert } = useApp();
  const monitor = useMonitor({ mode, token, pushAlert });
  const { latest, readings, running, error, start, stop, stats, audio } = monitor;

  const [source, setSource] = useState('video');
  const [file, setFile] = useState(null);
  const [fps, setFps] = useState(1);
  const [audioSource, setAudioSource] = useState('off');
  const [speed, setSpeed] = useState(2);
  const [name, setName] = useState('Gate B camera');

  const go = () => start(mode === 'demo' ? { speed } : { source, file, fps, name, audioSource });

  return (
    <>
      <Topbar title="Live monitor" subtitle={mode === 'demo' ? 'Simulated crowd at Gate B. No backend needed.' : 'Frames go to the ML service and come back with count, risk and zones.'} />

      <div className="banner-slot">
      {latest && latest.early && latest.level !== 'critical' && (
        <div className="banner" role="alert">
          <IconWarn />
          <div>
            <b>Early warning: critical crowd level expected in about {Math.round(latest.ttc)} seconds.</b>
            <span>The crowd is growing by {latest.trend.toFixed(1)} people per second. Send staff to the busiest zone now.</span>
          </div>
        </div>
      )}
      {latest && latest.level === 'critical' && (
        <div className="banner critical" role="alert">
          <IconWarn />
          <div><b>Critical crowd level. Act now.</b><span>{Math.round(latest.smoothed)} people in view, above the critical limit of 350.</span></div>
        </div>
      )}
      </div>

      <div className="monitor">
        <div className="monitor-main">
        <section className="panel view-panel">
          <LiveView mode={mode} monitor={monitor} />

          <div className="controls">
            {mode === 'live' ? (
              <>
                <label>Source
                  <select value={source} onChange={(e) => setSource(e.target.value)} disabled={running}>
                    <option value="video">Video file</option><option value="webcam">Webcam</option>
                  </select>
                </label>
                {source === 'video' && (
                  <label>Video
                    <input type="file" accept="video/*" disabled={running} onChange={(e) => setFile(e.target.files[0] || null)} />
                  </label>
                )}
                <label>Frames per second
                  <select value={fps} onChange={(e) => setFps(Number(e.target.value))} disabled={running}>
                    {[0.5, 1, 2, 5].map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </label>
                <label>Sound
                  <select value={audioSource} onChange={(e) => setAudioSource(e.target.value)} disabled={running}>
                    <option value="off">Off</option>
                    <option value="mic">Microphone</option>
                    {source === 'video' && <option value="video">Sound of the video file</option>}
                  </select>
                </label>
                <label>Session name<input type="text" value={name} onChange={(e) => setName(e.target.value)} disabled={running} /></label>
              </>
            ) : (
              <label>Simulation speed
                <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} disabled={running}>
                  <option value={1}>1x (real time)</option><option value={2}>2x</option><option value={4}>4x</option>
                </select>
              </label>
            )}
            <div className="controls-go">
              {!running
                ? <button type="button" className="btn primary" onClick={go}><IconPlay size={16} />Start</button>
                : <button type="button" className="btn danger" onClick={stop}><IconStop size={16} />Stop</button>}
            </div>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </section>

        <section className="panel chart-panel">
          <div className="panel-head"><h2>People over time</h2><span className="muted small">{readings.length} readings{mode === 'live' ? `, ${stats.sent} sent, ${stats.errors} errors` : ''}</span></div>
          <CountChart readings={readings} />
        </section>
        </div>

        <div className="monitor-side">
        <section className="panel halo-panel">
          <h2>Crowd risk</h2>
          <RiskHalo reading={latest} running={running} />
          <dl className="mini">
            <div><dt>Smoothed count</dt><dd>{latest ? Math.round(latest.smoothed) : '–'}</dd></div>
            <div><dt>Trend</dt><dd>{latest && latest.trend != null ? `${latest.trend > 0 ? '+' : ''}${latest.trend.toFixed(1)}/s` : '–'}</dd></div>
            <div><dt>Time to critical</dt><dd>{latest && latest.ttc != null ? (latest.ttc === 0 ? 'Now' : `${Math.round(latest.ttc)} s`) : '–'}</dd></div>
          </dl>
        </section>

        <section className="panel audio-panel">
          <h2>Sound risk</h2>
          <AudioMeter readings={readings} audio={audio} simulated={mode === 'demo'} />
        </section>

        <section className="panel zone-panel">
          <h2>Zones</h2>
          <ZoneGrid zones={latest && latest.zones} />
        </section>

        <section className="panel feed-panel">
          <div className="panel-head"><h2>Latest alerts</h2></div>
          <AlertFeed alerts={alerts} limit={5} />
        </section>
        </div>
      </div>
    </>
  );
}

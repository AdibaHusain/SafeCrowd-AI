import Topbar from '../components/Topbar.jsx';

// Numbers from docs/ablation.md (service pipeline, Kaggle T4 GPU). Part B is cross-dataset: models were not trained on it.
const MODELS = [
  { id: 'csrnet', name: 'CSRNet', role: 'Density map, runs on every frame', a: 78.92, b: 20.58, msA: 165.1, msB: 264.2, boxes: false },
  { id: 'p2pnet', name: 'P2PNet', role: 'Point-level count for dense scenes', a: 57.25, b: 22.16, msA: 161.2, msB: 274.9, boxes: false },
  { id: 'yolo', name: 'YOLOv9m', role: 'Person boxes for sparse scenes', a: 351.29, b: 54.81, msA: 50.6, msB: 30.4, boxes: true },
];

function Bars({ title, sub, field }) {
  const max = Math.max(...MODELS.map((m) => m[field]));
  return (
    <div className="mbars">
      <h3>{title}</h3>
      <p className="muted small">{sub}</p>
      <ul className="bars">
        {MODELS.map((m) => (
          <li key={m.id}>
            <span className="bar-label">{m.name}</span>
            <span className="bar-track"><i style={{ width: `${(m[field] / max) * 100}%` }} /></span>
            <b className="num">{m[field].toFixed(1)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Node({ title, text, accent }) {
  return <div className={`node${accent ? ' accent' : ''}`}><b>{title}</b><span>{text}</span></div>;
}

export default function Models() {
  return (
    <>
      <Topbar title="Models" subtitle="How the three counting models are combined, and what the ablation showed." />

      <section className="panel">
        <h2>How a frame is processed</h2>
        <div className="flow">
          <Node title="Camera frame" text="2 to 5 per second" />
          <i className="arrow" />
          <Node title="CSRNet" text="Density map and a first count" accent />
          <i className="arrow" />
          <Node title="Density gate" text="Is the count below the threshold?" accent />
          <div className="flow-split">
            <div><span className="small muted">Sparse</span><Node title="YOLOv9m" text="Counts people and draws boxes" /></div>
            <div><span className="small muted">Dense</span><Node title="P2PNet" text="Counts people as points" /></div>
          </div>
          <i className="arrow" />
          <Node title="Risk engine" text="Smoothing, trend, early warning, zones" accent />
          <i className="arrow" />
          <Node title="Alert" text="Watch, Warning or Critical" />
        </div>
      </section>

      <section className="panel">
        <h2>Accuracy and speed</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Model</th><th>Role</th><th className="num">Error, dense scenes</th><th className="num">Error, sparse scenes</th><th className="num">Speed, dense</th><th>Draws boxes</th></tr>
            </thead>
            <tbody>
              {MODELS.map((m) => (
                <tr key={m.id}>
                  <td><b>{m.name}</b></td><td className="muted">{m.role}</td>
                  <td className="num">{m.a.toFixed(2)}</td><td className="num">{m.b.toFixed(2)}</td>
                  <td className="num">{m.msA.toFixed(0)} ms</td><td>{m.boxes ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small note">Error is the mean absolute error in people per image: lower is better. Dense scenes are ShanghaiTech Part A (182 test images). Sparse scenes are Part B (316 images), which the models were not trained on. Speed was measured on a T4 GPU.</p>
        <div className="grid-2 mgrid">
          <Bars title="Error on dense scenes" sub="Mean absolute error, lower is better" field="a" />
          <Bars title="Error on sparse scenes" sub="Mean absolute error, lower is better" field="b" />
        </div>
      </section>

      <section className="panel">
        <h2>What the ablation found</h2>
        <ul className="findings">
          <li><b>P2PNet is the most accurate on dense scenes</b> (57.25 against 78.92 for CSRNet), and CSRNet is slightly better on sparse scenes (20.58 against 22.16).</li>
          <li><b>YOLOv9m is the only model that draws boxes</b> and the fastest, but it under-counts badly in dense crowds (351.29).</li>
          <li><b>The gate is not a free accuracy gain.</b> The current gate (YOLOv9m below 100, P2PNet above) scores 58.84 on dense and 23.39 on sparse scenes, which is worse than the best single model in each case. The final gate setting is still to be chosen.</li>
          <li><b>The best gate found</b> sends sparse scenes to YOLOv9m and the rest to CSRNet at a threshold of 75, with a cross-validated error of 19.00 on sparse scenes against 20.58 for CSRNet alone.</li>
        </ul>
      </section>
    </>
  );
}

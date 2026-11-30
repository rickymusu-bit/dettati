import InkBorder from "./InkBorder";
import { customizedRhythm, rhythmPreset, rhythmPresets, type RhythmPreset, type RhythmSettings } from "./lib/rhythm";

export default function RhythmControls({ value, text, onChange }: {
  value: RhythmSettings; text: boolean; onChange: (value: RhythmSettings) => void;
}) {
  const customized = customizedRhythm(value, text);
  return (
    <section className="rhythm-controls" aria-label="Ritmo del dettato">
      <fieldset>
        <legend>Ritmo</legend>
        <div className="topic-options rhythm-presets">
          {(Object.keys(rhythmPresets) as RhythmPreset[]).map((id) => (
            <label className="ink-surface" key={id}>
              <InkBorder id={`rhythm:${id}`} selected={value.preset === id} />
              <input type="radio" name="rhythm" aria-label={rhythmPresets[id].label}
                checked={value.preset === id} onChange={() => onChange(rhythmPreset(id))} />
              <span><strong>{rhythmPresets[id].label}</strong><small>{rhythmPresets[id].description}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
      {customized && <p className="field-hint" role="status">Personalizzato</p>}
      <details className="advanced-settings">
        <summary>Impostazioni avanzate</summary>
        <div className="rhythm-advanced">
          <label>Velocità di pronuncia
            <select value={value.pronunciation} onChange={(event) => onChange({ ...value, pronunciation: event.target.value as RhythmSettings["pronunciation"] })}>
              <option value="slow">Lenta</option><option value="moderate">Moderata</option><option value="natural">Naturale</option>
            </select>
          </label>
          <label>Secondi per scrivere ogni parola
            <input type="number" min={1} max={8} step={0.5} value={value.writePause}
              onChange={(event) => {
                const writePause = Number(event.target.value);
                if (Number.isFinite(writePause) && writePause >= 1 && writePause <= 8 && Number.isInteger(writePause * 2))
                  onChange({ ...value, writePause });
              }} />
          </label>
          {text && <label>Lunghezza delle sequenze
            <select value={value.grouping} onChange={(event) => onChange({ ...value, grouping: event.target.value as RhythmSettings["grouping"] })}>
              <option value="short">Brevi · circa 1–2 parole</option>
              <option value="medium">Medie · circa 3–4 parole</option>
              <option value="long">Lunghe · circa 5–7 parole</option>
            </select>
          </label>}
        </div>
        <button className="text-button" onClick={() => onChange(rhythmPreset(value.preset))}>Ripristina il ritmo {rhythmPresets[value.preset].label.toLowerCase()}</button>
      </details>
    </section>
  );
}

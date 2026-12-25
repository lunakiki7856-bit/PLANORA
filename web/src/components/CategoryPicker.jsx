import { useState } from 'react';
import { useApp } from '../context.jsx';
import { catLabel } from '../lib/categories.js';

export default function CategoryPicker({ prefix, defaults, value, onChange, extra = [], addLabel, placeholder }) {
  const { t } = useApp();
  const options = [...new Set([...defaults, ...extra, ...(defaults.includes(value) || extra.includes(value) || !value ? [] : [value])])];
  const [adding, setAdding] = useState(false);
  return (
    <div>
      <div className="chips">
        {options.map((c) => <button type="button" key={c} className="chip" aria-pressed={value === c} onClick={() => onChange(c)}>{catLabel(prefix, c, t)}</button>)}
        <button type="button" className="chip" aria-pressed={adding} onClick={() => setAdding((a) => !a)}>+ {addLabel}</button>
      </div>
      {adding && <input className="input" style={{ marginTop: 8 }} maxLength={30} placeholder={placeholder} aria-label={addLabel} onChange={(e) => onChange(e.target.value.trim().slice(0, 30))} />}
    </div>
  );
}

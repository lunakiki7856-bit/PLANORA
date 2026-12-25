import { useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { resizeImage } from '../lib/image.js';
import Icon from './Icon.jsx';
import { Photo } from './Photo.jsx';

/** Choose, shrink and upload one picture. Calls onChange(imageId) or onChange(null). */
export default function PhotoPicker({ value, onChange, addLabel, changeLabel, removeLabel, ratio = '4 / 3' }) {
  const { t, notify, errorText } = useApp();
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try { onChange(await api.uploadImage(await resizeImage(file))); } catch (err) { notify(errorText(err), 'error'); } finally { setBusy(false); }
  };

  return (
    <div className="picker">
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/*" hidden onChange={pick} />
      {value ? (
        <>
          <Photo id={value} className="picker-preview" style={{ aspectRatio: ratio }} />
          <div className="picker-actions">
            <button type="button" className="btn ghost small" disabled={busy} onClick={() => input.current.click()}><Icon name="camera" />{busy ? t('common.working') : changeLabel}</button>
            <button type="button" className="btn ghost small" disabled={busy} onClick={() => onChange(null)}>{removeLabel}</button>
          </div>
        </>
      ) : (
        <button type="button" className="picker-empty" disabled={busy} onClick={() => input.current.click()}>
          <Icon name="camera" /><span>{busy ? t('common.working') : addLabel}</span>
        </button>
      )}
    </div>
  );
}

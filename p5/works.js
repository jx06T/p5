'use strict';

window.P5HubWorks = [
  { id: 'tree-shadow', title: '樹影', group: '樹影', file: '../works/tree-shadow/ss.js' },
  { id: 'cherry-blossom', title: '櫻花樹', group: '櫻花樹', file: '../works/cherry-blossom/sketch.js' },
  { id: 'shape-of-popularity', title: '01 流行的形狀', group: '生成藝術', file: '../works/generative-art/01_ShapeOfPopularity.js' },
  { id: 'scale-of-time', title: '02 時間的尺度', group: '生成藝術', file: '../works/generative-art/02_ScaleOfTime.js' },
  { id: 'one-centimeter', title: '03 一公分的海平', group: '生成藝術', file: '../works/generative-art/03_OneCentimeter.js' },
  { id: 'nowhere-away', title: '04 沒有消失', group: '生成藝術', file: '../works/generative-art/04_NowhereAway.js' },
  { id: 'nowhere-away-globe', title: '04 沒有消失 · 地球版', group: '生成藝術', variant: 'globe',
    file: '../works/generative-art/04_NowhereAway.js', dependencies: ['../works/generative-art/04_GlobeRenderer.js'] }
];

window.P5HubVideoBatch = [
  { id: 'shape-of-popularity', preset: '01O', seed: 40208, duration: 60, stopAtLoop: true },
  { id: 'scale-of-time', preset: '02M', seed: 2748773507, duration: 45, stopAtLoop: true },
  { id: 'one-centimeter', preset: '03S', seed: 1926890838, duration: 60, stopAtLoop: true },
  { id: 'nowhere-away', preset: '04S', seed: 2384, duration: 95 }
];

window.P5HubPreviousExhibitionBatch = window.P5HubVideoBatch.map(clip => ({
  ...clip,
  preset: { '01O': '01P', '02M': '02N', '03S': '03T', '04S': '04W' }[clip.preset]
}));

window.P5HubRevisedExhibitionBatch = window.P5HubPreviousExhibitionBatch.map(clip => ({
  ...clip,
  preset: { '01P': '01Q', '02N': '02O', '03T': '03U', '04W': '04X' }[clip.preset]
}));

window.P5HubExhibitionBatch = window.P5HubRevisedExhibitionBatch.map(clip => ({
  ...clip,
  preset: clip.preset === '04X' ? '04Y' : clip.preset,
  versionName: '第一代版本'
}));

window.P5HubParseSeed = value => {
  if (typeof value === 'string' && /^\d+$/.test(value)) value = Number(value);
  return Number.isInteger(value) && value >= 0 && value <= 0xffffffff ? value : undefined;
};

// Resolve partial presets using the same field rules in Studio and the runner.
window.P5HubResolveValues = (base, fields, values, integers = []) => {
  const result = { ...base };
  for (const field of fields) {
    const value = values?.[field.id];
    if (field.type === 'checkbox' && typeof value === 'boolean') {
      result[field.id] = value;
    } else if (field.type === 'select' && field.options.some(([key]) => key === value)) {
      result[field.id] = value;
    } else if (field.type === 'color' && typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
      result[field.id] = value;
    } else if (field.type === 'number' && Number.isFinite(value)) {
      const limited = Math.max(field.min, Math.min(field.max, value));
      result[field.id] = integers.includes(field.id) ? Math.round(limited) : limited;
    }
  }
  if ('minSize' in result && 'maxSize' in result) result.maxSize = Math.max(result.minSize, result.maxSize);
  return result;
};

window.P5HubKey = event => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
      event.target.closest?.('input,select,textarea,[contenteditable]')) return null;
  const key = event.key.toLowerCase();
  if (key === ' ' && event.target.closest?.('button,summary,a')) return null;
  if (event.repeat && !['+', '=', '-', 'arrowleft', 'arrowright'].includes(key)) return null;
  return {
    ' ': 'pause', s: 'screenshot', h: 'present', escape: 'escape', r: 'new-seed',
    '+': 'zoom-in', '=': 'zoom-in', '-': 'zoom-out', '0': 'fit',
    f: 'finish', t: 'trace', p: 'palette', '1': 'front', '2': 'back', '3': 'auto',
    arrowleft: 'step-back', arrowright: 'step-forward'
  }[key] || null;
};

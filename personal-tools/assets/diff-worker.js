'use strict';
importScripts('vendor/lossless-json.js', 'utilities-core.js');
self.onmessage = ({ data }) => {
  try {
    const left = data.mode === 'json' ? UtilitiesCore.canonicalJSON(data.left, data.sortKeys) : data.left;
    const right = data.mode === 'json' ? UtilitiesCore.canonicalJSON(data.right, data.sortKeys) : data.right;
    self.postMessage({ rows: UtilitiesCore.diffLines(left, right) });
  } catch (error) { self.postMessage({ error: error.message }); }
};

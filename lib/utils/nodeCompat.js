/**
 * Node.js 25+ compatibility guard:
 * Restores `require('buffer').SlowBuffer` when removed by newer V8/Node releases
 * so legacy transitive dependencies (e.g. `buffer-equal-constant-time` inside
 * `jsonwebtoken` / `firebase-admin`) do not throw `SlowBuffer.prototype` TypeErrors.
 */
const bufferModule = require('buffer');

if (!bufferModule.SlowBuffer) {
  function SlowBufferCompat(length) {
    return bufferModule.Buffer.alloc(length);
  }
  SlowBufferCompat.prototype = {
    equal: bufferModule.Buffer.prototype.equal,
  };
  bufferModule.SlowBuffer = SlowBufferCompat;
}

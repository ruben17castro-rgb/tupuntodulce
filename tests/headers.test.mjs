import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PRINT_SCRIPT } from '../src/utils/printScript.js';

const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');

test('la CSP autoriza el script de impresión actual', () => {
    assert.ok(headers.includes(`'sha256-${createHash('sha256').update(PRINT_SCRIPT).digest('base64')}'`));
});
test('la web no se puede incrustar ni ejecutar scripts en línea arbitrarios', () => {
    assert.match(headers, /frame-ancestors 'none'/);
    assert.doesNotMatch(headers.match(/script-src[^;]*/)[0], /unsafe-inline|unsafe-eval/);
});

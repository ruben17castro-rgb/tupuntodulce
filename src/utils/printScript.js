// Script incluido en la ventana de impresión. Su hash SHA-256 está autorizado en
// public/_headers: si cambias este texto, actualiza también ese hash
// (tests/headers.test.mjs avisa cuando no coinciden).
export const PRINT_SCRIPT = 'window.onload=()=>{setTimeout(()=>{window.print();},500);};';

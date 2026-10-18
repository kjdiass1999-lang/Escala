// Só chega ao fim se o navegador entender async/await (ES2017).
async function testeEs2017() {
  await null;
  return true;
}
window.__claudeTvEs2017 = typeof testeEs2017 === 'function';

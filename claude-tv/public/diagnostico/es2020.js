// Só chega ao fim se o navegador entender optional chaining e ?? (ES2020).
const objetoTesteEs2020 = { a: { b: 1 } };
window.__claudeTvEs2020 = objetoTesteEs2020?.a?.b === 1 && (null ?? true) === true;

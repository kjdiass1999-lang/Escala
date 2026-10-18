// Só chega ao fim se o navegador entender a sintaxe ES2015 (const, arrow function, template, class).
const marcaEs2015 = (() => `ok`)();
class TesteEs2015 {}
window.__claudeTvEs2015 = marcaEs2015 === 'ok' && typeof TesteEs2015 === 'function';

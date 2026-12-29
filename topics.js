// Shared by the home menu and by every page: the language, the list of topics and the navigation.
// Every visible text is written once in each language, side by side: tl('English', 'italiano').
let LANG = (() => {
  const h = location.hash.slice(1); if (h === 'it' || h === 'en') return h;
  try { const s = localStorage.getItem('lab-lang'); if (s === 'it' || s === 'en') return s; } catch {}
  return (navigator.language || '').startsWith('it') ? 'it' : 'en';
})();
const tl = (en, it) => LANG === 'it' ? it : en;
document.documentElement.lang = LANG;

const TOPICS = [
  ['kinematics', 'm', 'Kinematics', 'Cinematica', 'Describe motion: velocity, and the two jobs acceleration does.', 'Descrivere il moto: la velocità e i due lavori dell’accelerazione.', '\\vec a=\\dot v\\,\\hat T+\\frac{v^2}{\\rho}\\hat N'],
  ['dynamics', 'm', 'Dynamics of a point', 'Dinamica del punto', 'Forces cause acceleration, and work becomes kinetic energy.', 'Le forze causano accelerazione, e il lavoro diventa energia cinetica.', '\\sum\\vec F=m\\vec a'],
  ['relative', 'm', 'Relative motion', 'Moti relativi', 'What a moving or spinning observer sees, and why.', 'Che cosa vede un osservatore che si muove o ruota, e perché.', '\\vec a=\\vec a\'+\\vec a_t+2\\vec\\omega\\times\\vec v\''],
  ['systems', 'm', 'Systems of points', 'Sistemi di punti', 'The centre of mass ignores every internal force.', 'Il centro di massa ignora ogni forza interna.', '\\sum\\vec F_{ext}=M\\vec a_{cm}'],
  ['collisions', 'm', 'Collisions', 'Urti', 'Momentum always survives. Kinetic energy may not.', 'La quantità di moto si conserva sempre. L’energia cinetica non è detto.', '\\vec p_1+\\vec p_2=\\text{const}'],
  ['gravity', 'm', 'Gravitation', 'Gravitazione', 'One inverse-square law draws every orbit.', 'Una sola legge dell’inverso del quadrato disegna ogni orbita.', 'F=G\\,\\frac{m_1m_2}{r^2}'],
  ['rigid', 'm', 'Rigid bodies', 'Corpo rigido', 'Rolling, spinning, and where the mass sits.', 'Rotolare, girare, e dove si trova la massa.', '\\sum\\vec M=I\\vec\\alpha'],
  ['elastic', 'm', 'Elasticity of solids', 'Elasticità dei solidi', 'Stretch, shear, squeeze, twist and bend.', 'Trazione, taglio, compressione, torsione e flessione.', '\\sigma=E\\,\\varepsilon'],
  ['fluids', 'm', 'Mechanics of fluids', 'Meccanica dei fluidi', 'A pipe where speed, pressure and height trade places.', 'Un tubo in cui velocità, pressione e quota si scambiano.', 'p+\\tfrac12\\rho v^2+\\rho gh=\\text{const}'],
  ['zeroth', 't', 'Zeroth law', 'Principio zero', 'Why a thermometer works: equilibrium passes from body to body.', 'Perché un termometro funziona: l’equilibrio passa da un corpo all’altro.', 'T_A=T_C,\\;T_B=T_C\\Rightarrow T_A=T_B'],
  ['temperature', 't', 'Temperature', 'Temperatura', 'What a degree is, where zero sits, and how fast molecules fly.', 'Che cos’è un grado, dove sta lo zero e quanto corrono le molecole.', '\\tfrac12m\\overline{v^2}=\\tfrac32k_BT'],
  ['gases', 't', 'Ideal and real gases', 'Gas ideali e reali', 'From molecules hitting a wall to a gas turning into liquid.', 'Dalle molecole che urtano una parete al gas che diventa liquido.', 'pV=nRT'],
  ['first', 't', 'First law', 'Primo principio', 'Heat and work are two ways to change one energy.', 'Calore e lavoro sono due modi di cambiare una sola energia.', 'dQ=dU+dW'],
  ['second', 't', 'Second law', 'Secondo principio', 'Why heat flows one way, and what no engine can beat.', 'Perché il calore va in un solo verso, e il limite di ogni motore.', '\\Delta S_{tot}\\ge0'],
  ['engines', 't', 'Heat engines', 'Macchine termiche', 'Cycles that turn heat into work: Carnot, Stirling, Otto and Diesel.', 'Cicli che trasformano il calore in lavoro: Carnot, Stirling, Otto e Diesel.', '\\eta=\\frac{W}{Q_h}=1-\\frac{Q_c}{Q_h}'],
  ['electro1', 'e', 'Electrostatics in vacuum I', 'Elettrostatica nel vuoto I', 'Charges push and pull, and a closed surface counts them.', 'Le cariche si attraggono e si respingono, e una superficie chiusa le conta.', '\\oint\\vec E\\cdot d\\vec S=\\frac{q}{\\varepsilon_0}'],
  ['electro2', 'e', 'Electrostatics in vacuum II', 'Elettrostatica nel vuoto II', 'Potential as a landscape, metals that shield, energy in a capacitor.', 'Il potenziale come paesaggio, i metalli che schermano, l’energia in un condensatore.', '\\vec E=-\\nabla V'],
  ['dielectrics', 'e', 'Dielectrics', 'Dielettrici', 'Insulators that weaken a field from the inside.', 'Isolanti che indeboliscono il campo dall’interno.', '\\vec D=\\varepsilon_0\\vec E+\\vec P'],
  ['circuits', 'e', 'Steady current and circuits', 'Corrente stazionaria e circuiti', 'Slow electrons, steady currents, and the two laws of Kirchhoff.', 'Elettroni lenti, correnti stazionarie e le due leggi di Kirchhoff.', '\\Delta V=R\\,I'],
  ['magnetic', 'e', 'Magnetic field in vacuum', 'Campo magnetico nel vuoto', 'Moving charges make it, and moving charges feel it.', 'Lo creano le cariche in moto, e sono le cariche in moto a sentirlo.', '\\vec F=q\\,\\vec v\\times\\vec B'],
  ['magmatter', 'e', 'Magnetism in matter', 'Magnetismo nella materia', 'Why iron remembers, and how heat makes it forget.', 'Perché il ferro ricorda, e come il calore lo fa dimenticare.', '\\vec B=\\mu_0(\\vec H+\\vec M)'],
  ['induction', 'e', 'Slowly varying fields', 'Campi lentamente variabili', 'A changing flux drives a current: generators, coils, resonance.', 'Un flusso che cambia genera corrente: alternatori, bobine, risonanza.', '\\mathcal E=-\\frac{d\\Phi_B}{dt}'],
  ['emwaves', 'e', 'Electromagnetic waves', 'Onde elettromagnetiche', 'Light as two fields that travel together.', 'La luce come due campi che viaggiano insieme.', 'c=\\frac{1}{\\sqrt{\\varepsilon_0\\mu_0}}'],
  ['maxwell', 'e', 'Maxwell’s equations', 'Equazioni di Maxwell', 'Four laws that hold together everything before them.', 'Quattro leggi che tengono insieme tutto ciò che precede.', '\\oint\\vec B\\cdot d\\vec l=\\mu_0\\Bigl(I+\\varepsilon_0\\frac{d\\Phi_E}{dt}\\Bigr)']
].map(([id, g, en, it, den, dit, f]) => ({ id, g, get n() { return tl(en, it); }, get d() { return tl(den, dit); }, get f() { return tl(f, f.replace('{const}', '{cost}')); } }));

const SWITCH = () => `<div class="lang" role="group" aria-label="${tl('Language', 'Lingua')}"><button data-lang="en" lang="en" title="English" aria-pressed="${LANG === 'en'}">ENG</button><button data-lang="it" lang="it" title="Italiano" aria-pressed="${LANG === 'it'}">ITA</button></div>`;
const BACK = `<a class="back" href="index.html" data-go=""><svg class="ic" viewBox="0 0 24 24"><path d="m14 6-6 6 6 6"/></svg>${tl('Topics', 'Argomenti')}</a>`;
function pager(id) {
  const i = TOPICS.findIndex(t => t.id === id), a = TOPICS[i - 1], b = TOPICS[i + 1];
  const l = (t, s) => t ? `<a href="${t.id}.html#${LANG}" data-go="${t.id}"><small>${s}</small>${t.n}</a>` : '<span></span>';
  return `<nav class="pn" aria-label="${tl('Topics', 'Argomenti')}">${l(a, tl('Previous', 'Precedente'))}${l(b, tl('Next', 'Successivo'))}</nav>`;
}

// Inside the home menu's frame, links and the language switch ask the menu to act. Opened alone, a page does it itself.
const framed = parent !== window;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-lang]');
  if (b) {
    const to = b.dataset.lang; if (to === LANG) return;
    try { localStorage.setItem('lab-lang', to); sessionStorage.setItem('lab-y', scrollY); } catch {}
    if (window.HOME) HOME(to); else if (framed) parent.postMessage({ lang: to }, '*'); else { history.replaceState(null, '', '#' + to); location.reload(); }
    return;
  }
  const a = e.target.closest('a[data-go]');
  if (!a || !framed || e.ctrlKey || e.metaKey) return;
  e.preventDefault(); parent.postMessage({ lab: a.dataset.go }, '*');
});
if (framed) parent.postMessage({ ready: 1 }, '*');
// After a change of language, return to the same place on the page
addEventListener('load', () => { try { const y = sessionStorage.getItem('lab-y'); if (y != null) { sessionStorage.removeItem('lab-y'); scrollTo(0, +y); } } catch {} });
// When the names do not fit on one line, the experiments move to a line of their own
const fitHead = () => { const p = document.getElementById('pre'), h = p?.parentNode; if (!h) return; h.classList.remove('tall'); h.classList.toggle('tall', p.nextElementSibling.getBoundingClientRect().top > h.querySelector('h1').getBoundingClientRect().top + 24); };
addEventListener('DOMContentLoaded', () => { fitHead(); document.fonts?.ready.then(fitHead); }); addEventListener('resize', fitHead);

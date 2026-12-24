// líquido dos potes: balança com mouse, toque e quando o nível muda (quem desativou animações vê parado)
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const ligados = new WeakMap(); // pote -> empurrão, para nunca ligar duas vezes
  const liga = j => {
    const liq = j.querySelector('.liq'); if (!liq || ligados.has(j)) return;
    let inc = 0, vel = 0, onda = 0, fase = 0, em = false, x0 = null, roda = 0, t0 = 0, nivel = liq.style.transform;
    const desenha = () => { let d = ''; for (let x = -10; x <= 150; x += 8) d += (d ? 'L' : 'M') + x + ' ' + (inc * (x - 70) / 70 - 4.5 * Math.sin(Math.PI * x / 70) * (1 - onda / 7) + onda * Math.sin(x / 19 + fase)).toFixed(2); liq.setAttribute('d', d + 'V260H-10Z'); };
    const passo = t => { const dt = Math.max(0, Math.min(.033, (t - t0) / 1000)); t0 = t; vel += (-70 * inc - 2.6 * vel) * dt; inc = Math.max(-20, Math.min(20, inc + vel * dt)); onda += ((em ? 4.5 : 0) - onda) * dt * (em ? 5 : 1.6); fase += dt * 5; desenha();
      if (em || Math.abs(inc) > .05 || Math.abs(vel) > .5 || onda > .05) roda = requestAnimationFrame(passo); else { roda = inc = vel = onda = 0; desenha(); } };
    const vazio = () => (/translateY\(([\d.]+)/.exec(liq.style.transform) || [0, 0])[1] > 202;
    const solta = f => { vel = Math.max(-170, Math.min(170, vel + f)); if (!roda) { t0 = performance.now(); roda = requestAnimationFrame(passo); } };
    const empurra = f => { if (!vazio()) solta(f); };
    j.addEventListener('pointerenter', e => { x0 = e.clientX; const r = j.getBoundingClientRect(); em = e.pointerType === 'mouse' && !vazio(); empurra(e.clientX < r.left + r.width / 2 ? 70 : -70); });
    j.addEventListener('pointermove', e => { if (x0 !== null) empurra((e.clientX - x0) * -5); x0 = e.clientX; });
    j.addEventListener('pointerdown', e => { const r = j.getBoundingClientRect(); empurra(e.clientX < r.left + r.width / 2 ? 130 : -130); });
    ['pointerleave', 'pointercancel', 'pointerup'].forEach(n => j.addEventListener(n, e => { if (n !== 'pointerup' || e.pointerType !== 'mouse') em = false; }));
    // gasto anotado: o nível desce balançando (inclusive quando esvazia)
    const altura = s => +(/translateY\(([\d.]+)/.exec(s) || [0, 0])[1];
    // desceu (gastou) empurra para um lado, subiu (guardou) para o outro
    ligados.set(j, () => { const novo = liq.style.transform; if (novo !== nivel) { solta(altura(novo) > altura(nivel) ? -150 : 150); nivel = novo; } });
  };
  const varre = raiz => raiz.querySelectorAll('.jar').forEach(liga);
  varre(document);
  new MutationObserver(lista => {
    for (const m of lista) {
      if (m.type === 'childList') m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; if (n.matches('.jar')) liga(n); varre(n); });
      else if (m.target.classList.contains('liq')) ligados.get(m.target.closest('.jar'))?.();
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
}

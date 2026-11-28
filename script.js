const API_BASE = (window.location.protocol === 'http:' || window.location.protocol === 'https:')
  ? ''
  : 'http://localhost:3000';

function ocultarCarga() {
  const cargando = document.getElementById('cargando');
  if (!cargando || cargando.classList.contains('oculto')) return;
  cargando.classList.add('oculto');
  setTimeout(() => cargando.remove(), 250);
}

async function probarApi() {
  const estado = document.getElementById('estado-api');
  estado.textContent = 'Comprobando...';
  estado.classList.remove('ok');
  try {
    const respuesta = await fetch(`${API_BASE}/api/salud`);
    const datos = await respuesta.json();
    if (!respuesta.ok || !datos.ok) throw new Error('Respuesta inválida');
    estado.textContent = `API OK: ${datos.app}`;
    estado.classList.add('ok');
  } catch (error) {
    estado.textContent = 'No se pudo conectar con la API';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('btn-salud').addEventListener('click', probarApi);
  ocultarCarga();
});

window.addEventListener('load', ocultarCarga);
setTimeout(ocultarCarga, 4000);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

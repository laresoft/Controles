// ... existing code ...

let ternicaFijadoPorClick = false;

function abrirModalTernica(fijar = false) {
  const modal = document.getElementById('modal-ternica');
  if (!modal) return;
  if (fijar) ternicaFijadoPorClick = true;
  modal.classList.remove('oculto');
  modal.focus();
}

function cerrarModalTernica() {
  const modal = document.getElementById('modal-ternica');
  if (modal) modal.classList.add('oculto');
  ternicaFijadoPorClick = false;
}

function configurarTernica() {
  const boton = document.getElementById('btn-ternica');
  const modal = document.getElementById('modal-ternica');
  if (!boton || !modal) return;
  boton.addEventListener('click', (e) => {
    e.stopPropagation();
    abrirModalTernica(true);
  });
  boton.addEventListener('mouseenter', () => {
    if (!ternicaFijadoPorClick) {
      abrirModalTernica();
    }
  });
  boton.addEventListener('mouseleave', () => {
    if (ternicaFijadoPorClick) {
      return;
    }
    cerrarModalTernica();
  });
  // Efecto en botón de cerrar al pasar el mouse
  document.getElementById('btn-cerrar-modal-ternica').addEventListener('mouseenter', () => {
    document.getElementById('btn-cerrar-modal-ternica').style.transform = 'scale(1.1)';
    document.getElementById('btn-cerrar-modal-ternica').style.transition = 'transform .15s ease';
  });
  document.getElementById('btn-cerrar-modal-ternica').addEventListener('mouseleave', () => {
    document.getElementById('btn-cerrar-modal-ternica').style.transform = 'scale(1)';
  });
  document.getElementById('btn-cerrar-modal-ternica').addEventListener('click', cerrarModalTernica);
  // Cuerpo del modal: imágenes y nombres en formato solicitado
  const modalBody = modal.querySelector('.modal-tarjeta');
  modalBody.innerHTML = `
    <div class="modal-icono-con-texto">
      <img class="modal-icono" src="ternica.svg" alt="La Ternica" style="width:48px;height:48px;margin-right:12px;vertical-align:middle;">
      <span>La Ternica</span>
    </div>
    <div class="modal-lista-nombres">
      <div class="nombre-item">
        <img class="nombre-imagen" src="https://example.com/placeholder.svg" alt="Diego Lutzen" style="width:40px;height:40px;border-radius:8px;object-fit:cover;margin-right:8px;">
        <span>Diego Lutzen</span>
      </div>
      <div class="nombre-item">
        <img class="nombre-imagen" src="https://example.com/placeholder.svg" alt="Luis Conde" style="width:40px;height:40px;border-radius:8px;object-fit:cover;margin-right:8px;">
        <span>Luis Conde</span>
      </div>
      <div class="nombre-item">
        <img class="nombre-imagen" src="https://example.com/placeholder.svg" alt="Fernando Saracho" style="width:40px;height:40px;border-radius:8px;object-fit:cover;margin-right:8px;">
        <span>Fernando Saracho</span>
      </div>
      <div class="nombre-item">
        <img class="nombre-imagen" src="https://example.com/placeholder.svg" alt="Lester Regalado" style="width:40px;height:40px;border-radius:8px;object-fit:cover;margin-right:8px;">
        <span>Lester Regalado</span>
      </div>
    </div>
  `;
  document.addEventListener('click', (e) => {
    if (modal.classList.contains('oculto')) return;
    if (e.target.closest('#modal-ternica .modal-tarjeta') || e.target.closest('#btn-ternica')) return;
    cerrarModalTernica();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('oculto')) cerrarModalTernica();
  });
}

// ... rest of existing code ...

const list = document.querySelector('#appointments-list');
const feedback = document.querySelector('#feedback');
const loginScreen = document.querySelector('#login-screen');
const appScreen = document.querySelector('#app-screen');
const loginForm = document.querySelector('#login-form');
const loginFeedback = document.querySelector('#login-feedback');
let authToken = sessionStorage.getItem('tech-prime-token');
let appointments = [];

const statusLabels = { pending: 'Pendente', confirmed: 'Confirmado', completed: 'Concluído', cancelled: 'Cancelado' };

function formatDate(date, time) {
  const value = new Date(`${date}T${time}`);
  return Number.isNaN(value.getTime()) ? `${date} ${time}` : value.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function render() {
  const filtered = appointments;
  document.querySelector('#total-count').textContent = appointments.length;
  document.querySelector('#pending-count').textContent = appointments.filter((item) => item.status === 'pending').length;
  document.querySelector('#confirmed-count').textContent = appointments.filter((item) => item.status === 'confirmed').length;
  document.querySelector('#completed-count').textContent = appointments.filter((item) => item.status === 'completed').length;
  list.innerHTML = filtered.length ? filtered.map((item) => `
    <tr>
      <td>${escapeHtml(item.name)}${item.phone ? `<span class="subtext">${escapeHtml(item.phone)}</span>` : ''}</td>
      <td>${escapeHtml(item.service)}${item.notes ? `<span class="subtext">${escapeHtml(item.notes)}</span>` : ''}</td>
      <td>${formatDate(item.date, item.time)}</td>
      <td><select class="status" data-id="${item.id}">${Object.entries(statusLabels).map(([key, label]) => `<option value="${key}" ${key === item.status ? 'selected' : ''}>${label}</option>`).join('')}</select></td>
      <td>${item.file_path ? `<a class="file-link" href="${item.file_path}" target="_blank" rel="noreferrer">Abrir arquivo</a>` : '<span class="subtext">Nenhum</span>'}</td>
      <td><button class="delete" data-delete="${item.id}" title="Excluir">×</button></td>
    </tr>`).join('') : '<tr><td colspan="6" class="empty">Nenhum agendamento encontrado.</td></tr>';
}

function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;' })[character]); }

async function loadAppointments() {
  feedback.textContent = 'Atualizando...';
  try { const response = await apiFetch('/api/appointments'); if (response.status === 401) return showLogin(); appointments = await response.json(); render(); feedback.textContent = 'Agendamentos Carregados'; }
  catch (_error) { feedback.textContent = 'Não foi possível carregar os agendamentos.'; }
}

async function apiFetch(url, options = {}) { return fetch(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${authToken}` } }); }
function showApp() { loginScreen.classList.add('hidden'); appScreen.classList.remove('hidden'); loadAppointments(); }
function showLogin() { authToken = null; sessionStorage.removeItem('tech-prime-token'); appScreen.classList.add('hidden'); loginScreen.classList.remove('hidden'); }

loginForm.addEventListener('submit', async (event) => { event.preventDefault(); loginFeedback.textContent = 'Entrando...'; const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: document.querySelector('#login-email').value, password: document.querySelector('#login-password').value }) }); if (!response.ok) { loginFeedback.textContent = 'E-mail ou senha incorretos.'; return; } const result = await response.json(); authToken = result.token; sessionStorage.setItem('tech-prime-token', authToken); loginForm.reset(); showApp(); });
list.addEventListener('change', async (event) => { if (!event.target.matches('.status')) return; await apiFetch(`/api/appointments/${event.target.dataset.id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: event.target.value }) }); await loadAppointments(); });
list.addEventListener('click', async (event) => { const button = event.target.closest('[data-delete]'); if (!button || !window.confirm('Excluir este agendamento?')) return; await apiFetch(`/api/appointments/${button.dataset.delete}`, { method: 'DELETE' }); await loadAppointments(); });
document.querySelector('#refresh-button').addEventListener('click', loadAppointments);
document.querySelector('#logout-button').addEventListener('click', async () => { await apiFetch('/api/auth/logout', { method: 'POST' }); showLogin(); });
if (authToken) showApp();

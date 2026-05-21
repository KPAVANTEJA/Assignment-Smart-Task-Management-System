/* TaskFlow – Dashboard JS */

// ── State ────
let allTasks   = [];
let editTaskId = null;
let deleteId   = null;
const socket   = io();

// ── WebSocket ──────
const wsBar = document.getElementById('wsBar');

socket.on('connect', () => {
  wsBar.textContent = 'Live updates active';
  wsBar.className = 'ws-bar ws-connected';
});
socket.on('disconnect', () => {
  wsBar.textContent = 'Disconnected';
  wsBar.className = 'ws-bar ws-error';
});
socket.on('connect_error', () => {
  wsBar.textContent = 'Connection error';
  wsBar.className = 'ws-bar ws-error';
});

socket.on('task_added', task => {
  if (!allTasks.find(t => t.id === task.id)) {
    allTasks.unshift(task);
    renderTasks();
    showToast('New task added', 'info');
  }
});
socket.on('task_updated', task => {
  const idx = allTasks.findIndex(t => t.id === task.id);
  if (idx !== -1) { allTasks[idx] = task; renderTasks(); }
});
socket.on('task_deleted', ({ id }) => {
  allTasks = allTasks.filter(t => t.id !== id);
  renderTasks();
});
socket.on('analytics_update', data => renderAnalytics(data));

// ── Init ──────
document.addEventListener('DOMContentLoaded', () => {
  loadUser();
  loadTasks();
  loadAnalytics();
  setupTabs();
});

// ── User ──────
async function loadUser() {
  const res = await apiFetch('/api/auth/me');
  if (!res.ok) return (window.location.href = '/login');
  const data = await res.json();
  document.getElementById('userName').textContent   = data.name;
  document.getElementById('userEmail').textContent  = data.email;
  document.getElementById('userAvatar').textContent = data.name[0].toUpperCase();
}

async function logout() {
  await apiFetch('/api/auth/logout', 'POST');
  window.location.href = '/login';
}

// ── Tabs ─────────────────────────────────────
function setupTabs() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      const tab = item.dataset.tab;
      document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
      document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
      item.classList.add('active');
      document.getElementById('tab-' + tab).classList.add('active');
      if (tab === 'analytics') loadAnalytics();
    });
  });
}

// ── Tasks ─────────────────────────────────────
async function loadTasks() {
  const status   = document.getElementById('filterStatus').value;
  const priority = document.getElementById('filterPriority').value;
  let url = '/api/tasks';
  const params = [];
  if (status)   params.push('status=' + status);
  if (priority) params.push('priority=' + priority);
  if (params.length) url += '?' + params.join('&');

  const res  = await apiFetch(url);
  const data = await res.json();
  allTasks = data.tasks || [];
  renderTasks();
}

function filterLocal() {
  renderTasks();
}

function renderTasks() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  const list   = document.getElementById('taskList');
  const filtered = allTasks.filter(t =>
    !search ||
    t.title.toLowerCase().includes(search) ||
    (t.description || '').toLowerCase().includes(search)
  );

  if (!filtered.length) {
    list.innerHTML = `
      <div class="empty-state">
        <p>${allTasks.length ? 'No tasks match your search.' : 'No tasks yet. Create your first task!'}</p>
      </div>`;
    return;
  }

  list.innerHTML = filtered.map(taskCard).join('');
}

function taskCard(t) {
  const done   = t.status === 'completed';
  const date   = new Date(t.created_at).toLocaleDateString('en-IN', {
    day:'2-digit', month:'short', year:'numeric'
  });
  return `
    <div class="task-card" id="task-${t.id}">
      <div class="task-checkbox ${done ? 'done' : ''}"
           onclick="toggleComplete(${t.id}, ${done})"
           title="${done ? 'Mark pending' : 'Mark complete'}"></div>
      <div class="task-body">
        <div class="task-title ${done ? 'done-title' : ''}">
          ${escHtml(t.title)}
          <span class="badge badge-${t.priority}">${t.priority}</span>
          <span class="badge badge-${t.status}">${t.status.replace('_',' ')}</span>
        </div>
        ${t.description ? `<div class="task-desc">${escHtml(t.description)}</div>` : ''}
        <div class="task-meta">
          <span class="task-date">${date}</span>
        </div>
      </div>
      <div class="task-actions">
        <button class="btn-icon" title="Edit" onclick="openEditModal(${t.id})">Edit</button>
        <button class="btn-icon" title="Delete" onclick="openDeleteModal(${t.id}, '${escHtml(t.title).replace(/'/g,"\\'")}')">Delete</button>
      </div>
    </div>`;
}

async function toggleComplete(id, isDone) {
  const newStatus = isDone ? 'pending' : 'completed';
  const res = await apiFetch(`/api/tasks/${id}`, 'PUT', { status: newStatus });
  if (res.ok) {
    const data = await res.json();
    const idx  = allTasks.findIndex(t => t.id === id);
    if (idx !== -1) allTasks[idx] = data.task;
    renderTasks();
    showToast(`Task marked ${newStatus}`, 'success');
  }
}

// ── Modal: Add / Edit ─────────────────────────
function openModal() {
  editTaskId = null;
  document.getElementById('modalTitle').textContent = 'New Task';
  document.getElementById('taskTitle').value    = '';
  document.getElementById('taskDesc').value     = '';
  document.getElementById('taskPriority').value = 'medium';
  document.getElementById('taskStatus').value   = 'pending';
  document.getElementById('modalAlert').className = 'alert hidden';
  document.getElementById('saveBtn').textContent = 'Save Task';
  document.getElementById('taskModal').classList.remove('hidden');
  document.getElementById('taskTitle').focus();
}

function openEditModal(id) {
  const task = allTasks.find(t => t.id === id);
  if (!task) return;
  editTaskId = id;
  document.getElementById('modalTitle').textContent = 'Edit Task';
  document.getElementById('taskTitle').value    = task.title;
  document.getElementById('taskDesc').value     = task.description || '';
  document.getElementById('taskPriority').value = task.priority;
  document.getElementById('taskStatus').value   = task.status;
  document.getElementById('modalAlert').className = 'alert hidden';
  document.getElementById('saveBtn').textContent = 'Update Task';
  document.getElementById('taskModal').classList.remove('hidden');
  document.getElementById('taskTitle').focus();
}

function closeModal() {
  document.getElementById('taskModal').classList.add('hidden');
  // always reset button state when closing
  const saveBtn = document.getElementById('saveBtn');
  saveBtn.disabled = false;
  saveBtn.textContent = 'Save Task';
  document.getElementById('modalAlert').className = 'alert hidden';
  editTaskId = null;
}
function closeModalOutside(e) {
  if (e.target === document.getElementById('taskModal')) closeModal();
}

async function saveTask() {
  const title    = document.getElementById('taskTitle').value.trim();
  const desc     = document.getElementById('taskDesc').value.trim();
  const priority = document.getElementById('taskPriority').value;
  const status   = document.getElementById('taskStatus').value;
  const alertEl  = document.getElementById('modalAlert');
  const saveBtn  = document.getElementById('saveBtn');

  // always re-enable button first
  saveBtn.disabled = false;

  if (!title) {
    alertEl.textContent = 'Title is required';
    alertEl.className = 'alert alert-error';
    return;
  }

  // disable while request is in flight
  saveBtn.disabled = true;
  saveBtn.textContent = editTaskId ? 'Updating…' : 'Saving…';

  const payload = { title, description: desc, priority, status };
  const url     = editTaskId ? `/api/tasks/${editTaskId}` : '/api/tasks';
  const method  = editTaskId ? 'PUT' : 'POST';

  try {
    const res  = await apiFetch(url, method, payload);
    const data = await res.json();

    if (res.ok) {
      if (editTaskId) {
        const idx = allTasks.findIndex(t => t.id === editTaskId);
        if (idx !== -1) allTasks[idx] = data.task;
        showToast('Task updated ✅', 'success');
      } else {
        allTasks.unshift(data.task);
        showToast('Task created ✅', 'success');
      }
      closeModal();
      renderTasks();
      loadAnalytics();
    } else {
      alertEl.textContent = data.error || 'Something went wrong';
      alertEl.className = 'alert alert-error';
      // re-enable button on error
      saveBtn.disabled = false;
      saveBtn.textContent = editTaskId ? 'Update Task' : 'Save Task';
    }
  } catch (err) {
    alertEl.textContent = 'Network error — please try again';
    alertEl.className = 'alert alert-error';
    saveBtn.disabled = false;
    saveBtn.textContent = editTaskId ? 'Update Task' : 'Save Task';
  }
}

// ── Modal: Delete ─────────────────────────────
function openDeleteModal(id, title) {
  deleteId = id;
  document.getElementById('deleteTaskTitle').textContent = title;
  document.getElementById('deleteModal').classList.remove('hidden');
}
function closeDelete() { document.getElementById('deleteModal').classList.add('hidden'); }
function closeDeleteOutside(e) {
  if (e.target === document.getElementById('deleteModal')) closeDelete();
}

async function confirmDelete() {
  if (!deleteId) return;
  const res = await apiFetch(`/api/tasks/${deleteId}`, 'DELETE');
  if (res.ok) {
    allTasks = allTasks.filter(t => t.id !== deleteId);
    renderTasks();
    loadAnalytics();
    showToast('Task deleted', 'info');
  }
  closeDelete();
  deleteId = null;
}

// ── Analytics ─────────────────────────────────
async function loadAnalytics() {
  const res  = await apiFetch('/api/analytics');
  const data = await res.json();
  renderAnalytics(data);
}

function renderAnalytics(d) {
  document.getElementById('statTotal').textContent      = d.total;
  document.getElementById('statCompleted').textContent  = d.completed;
  document.getElementById('statInProgress').textContent = d.in_progress;
  document.getElementById('statPending').textContent    = d.pending;

  // Completion bar
  document.getElementById('completionBar').style.width = d.completion_percentage + '%';
  document.getElementById('completionPct').textContent = d.completion_percentage + '%';

  // Priority bar chart
  const pc = d.priority_counts;
  const maxPc = Math.max(pc.high || 0, pc.medium || 0, pc.low || 0, 1);
  document.getElementById('priorityChart').innerHTML = `
    ${barGroup(pc.high,   maxPc, 'bar-high',   'High')}
    ${barGroup(pc.medium, maxPc, 'bar-medium',  'Medium')}
    ${barGroup(pc.low,    maxPc, 'bar-low',     'Low')}
  `;

  // Priority completion rates
  const pcomp = d.priority_completion || {};
  document.getElementById('priorityCompletion').innerHTML = `
    ${pcRow('High',   pcomp.high   || 0, '#ef4444')}
    ${pcRow('Medium', pcomp.medium || 0, '#f59e0b')}
    ${pcRow('Low',    pcomp.low    || 0, '#22c55e')}
  `;

  // Daily trend
  const trend = d.daily_trend || [];
  const maxDaily = Math.max(...trend.map(r => r.count), 1);
  if (trend.length) {
    document.getElementById('dailyChart').innerHTML =
      trend.map(r => barGroup(r.count, maxDaily, 'bar-daily',
        r.date.slice(5))).join('');  // show MM-DD
  } else {
    document.getElementById('dailyChart').innerHTML =
      '<p style="color:var(--text-muted);font-size:.85rem">No data yet</p>';
  }

  // Avg time
  const hrs = d.avg_completion_hours;
  document.getElementById('avgTime').textContent =
    hrs ? (hrs < 1 ? `${Math.round(hrs*60)} min` : `${hrs.toFixed(1)} hrs`) : 'N/A';
}

function barGroup(val, max, cls, label) {
  const pct = Math.round((val / max) * 100);
  return `
    <div class="bar-group">
      <span class="bar-val">${val}</span>
      <div class="bar ${cls}" style="height:${pct}%"></div>
      <span class="bar-label">${label}</span>
    </div>`;
}

function pcRow(label, pct, color) {
  return `
    <div class="pc-row">
      <span class="pc-label">${label}</span>
      <div class="pc-bar-wrap">
        <div class="pc-bar" style="width:${pct}%;background:${color}"></div>
      </div>
      <span class="pc-pct" style="color:${color}">${pct}%</span>
    </div>`;
}

// ── Helpers ───────────────────────────────────
function apiFetch(url, method = 'GET', body = null) {
  const opts = { method, headers: {} };
  if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  return fetch(url, opts);
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

let toastTimer;
function showToast(msg, type = 'info') {
  const el = document.getElementById('toast');
  const icon = { success:'✅', error:'❌', info:'ℹ️' }[type] || 'ℹ️';
  el.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  el.className = `toast toast-${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
}

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); closeDelete(); }
  if (e.key === 'n' && e.ctrlKey) { e.preventDefault(); openModal(); }
});
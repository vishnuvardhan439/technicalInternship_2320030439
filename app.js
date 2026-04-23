// ====================================
//  AI TO-DO LIST — app.js (v2)
//  Multi-user Register + Login System
// ====================================

let currentUser = null;
let tasks = [];
let hiddenTasks = [];
let currentReminderTaskId = null;
let reminderIntervals = {};
let taskWatcherStarted = false;

// Seed original default account
function seedDefaultAccount() {
  const users = getUsers();
  if (!users['user']) {
    users['user'] = { password: '1234', name: 'Default User', email: 'user@example.com' };
    saveUsers(users);
  }
}

function getUsers() {
  return JSON.parse(localStorage.getItem('aiTodo_users') || '{}');
}
function saveUsers(users) {
  localStorage.setItem('aiTodo_users', JSON.stringify(users));
}

// ---------- TAB SWITCHING ----------
function switchTab(tab) {
  document.getElementById('formLogin').style.display    = tab === 'login'    ? 'block' : 'none';
  document.getElementById('formRegister').style.display = tab === 'register' ? 'block' : 'none';
  document.getElementById('tabLogin').classList.toggle('active',    tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
  document.getElementById('loginError').textContent = '';
  document.getElementById('registerError').textContent = '';
  document.getElementById('registerSuccess').textContent = '';
}

// ---------- REGISTER ----------
function doRegister() {
  const name     = document.getElementById('regName').value.trim();
  const username = document.getElementById('regUser').value.trim().toLowerCase();
  const email    = document.getElementById('regEmail').value.trim();
  const pass     = document.getElementById('regPass').value;
  const confirm  = document.getElementById('regPassConfirm').value;
  const errEl    = document.getElementById('registerError');
  const okEl     = document.getElementById('registerSuccess');
  errEl.textContent = ''; okEl.textContent = '';

  if (!name)                           { errEl.textContent = '❌ Please enter your full name.'; return; }
  if (username.length < 3)             { errEl.textContent = '❌ Username must be at least 3 characters.'; return; }
  if (!/^[a-z0-9_]+$/.test(username)) { errEl.textContent = '❌ Username: letters, numbers, underscores only.'; return; }
  if (!email || !email.includes('@'))  { errEl.textContent = '❌ Please enter a valid email.'; return; }
  if (pass.length < 6)                 { errEl.textContent = '❌ Password must be at least 6 characters.'; return; }
  if (pass !== confirm)                { errEl.textContent = '❌ Passwords do not match.'; return; }

  const users = getUsers();
  if (users[username]) { errEl.textContent = '❌ Username already taken. Please choose another.'; return; }

  users[username] = { password: pass, name, email };
  saveUsers(users);

  okEl.textContent = '✅ Account created! Redirecting to login…';
  setTimeout(() => {
    switchTab('login');
    document.getElementById('loginUser').value = username;
    document.getElementById('loginPass').value = '';
    document.getElementById('loginPass').focus();
    ['regName','regUser','regEmail','regPass','regPassConfirm'].forEach(id => {
      document.getElementById(id).value = '';
    });
  }, 1200);
}

// ---------- LOGIN ----------
function doLogin() {
  const username = document.getElementById('loginUser').value.trim().toLowerCase();
  const pass     = document.getElementById('loginPass').value;
  const errEl    = document.getElementById('loginError');
  errEl.textContent = '';

  if (!username || !pass) { errEl.textContent = '❌ Please enter username and password.'; return; }

  const users = getUsers();
  const user  = users[username];
  if (!user || user.password !== pass) {
    errEl.textContent = '❌ Invalid username or password.';
    return;
  }

  currentUser = { username, name: user.name, email: user.email };
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('mainApp').style.display     = 'block';
  document.getElementById('userBadge').textContent     = '👤 ' + (user.name || username);

  requestNotificationPermission();
  loadFromStorage();
  aiMessage('👋 Welcome back, ' + (user.name || username) + "! I'm your AI assistant. Ask me about your tasks or say hi!");
  if (!taskWatcherStarted) { startTaskWatcher(); taskWatcherStarted = true; }
}

// ---------- LOGOUT ----------
function logout() {
  saveToStorage();
  Object.values(reminderIntervals).forEach(clearInterval);
  reminderIntervals = {};
  tasks = []; hiddenTasks = [];
  currentUser = null; taskWatcherStarted = false;

  document.getElementById('mainApp').style.display     = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('loginUser').value  = '';
  document.getElementById('loginPass').value  = '';
  document.getElementById('loginError').textContent    = '';
  document.getElementById('taskList').innerHTML        = '';
  document.getElementById('hiddenTaskList').innerHTML  = '';
  document.getElementById('aiChat').innerHTML          = '';
  document.getElementById('hiddenFolderContent').style.display = 'none';
  switchTab('login');
}

// ---------- NOTIFICATIONS ----------
function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().then(perm => {
      if (perm === 'granted') aiMessage('✅ Browser notifications are enabled!');
      else aiMessage('⚠️ Notifications are blocked. Allow them in browser settings for reminders.');
    });
  }
}

// ---------- PER-USER STORAGE ----------
function storageKey(type) { return 'aiTodo_data_' + currentUser.username + '_' + type; }

function saveToStorage() {
  if (!currentUser) return;
  localStorage.setItem(storageKey('tasks'),       JSON.stringify(tasks));
  localStorage.setItem(storageKey('hiddenTasks'), JSON.stringify(hiddenTasks));
}
function loadFromStorage() {
  if (!currentUser) return;
  const t = localStorage.getItem(storageKey('tasks'));
  const h = localStorage.getItem(storageKey('hiddenTasks'));
  tasks       = t ? JSON.parse(t) : [];
  hiddenTasks = h ? JSON.parse(h) : [];
  renderTasks(); renderHiddenTasks();
}

// ---------- ADD TASK ----------
function addTask() {
  const title      = document.getElementById('taskTitle').value.trim();
  const dateVal    = document.getElementById('taskDate').value;
  const notes      = document.getElementById('taskNotes').value.trim();
  const callOpt    = document.getElementById('callOption').value;
  const notifCount = parseInt(document.getElementById('notifCount').value) || 3;
  const notifGap   = parseInt(document.getElementById('notifGap').value) || 20;

  if (!title) { alert('Please enter a task title.'); return; }

  const task = { id: Date.now(), title, date: dateVal, notes, callOption: callOpt, notifCount, notifGap, completed: false, remindersFired: 0 };
  tasks.push(task);
  saveToStorage(); renderTasks(); clearTaskForm();

  const timeStr = dateVal ? formatDateTime(dateVal) : 'no time set';
  aiMessage('✅ Task "' + title + '" added for ' + timeStr + '. 🎉\n' +
    (callOpt === 'No Call' ? 'No call set.' : '📞 Call option: ' + callOpt + '.') +
    ' ⏰ I will send ' + notifCount + ' reminder' + (notifCount > 1 ? 's' : '') +
    ' spaced ' + notifGap + ' minute(s) after the task time (or dynamic if gap left blank).');
}

function clearTaskForm() {
  ['taskTitle','taskDate','taskNotes','notifCount','notifGap'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('callOption').value = 'No Call';
}

// ---------- RENDER TASKS ----------
function renderTasks() {
  const list = document.getElementById('taskList');
  list.innerHTML = '';
  tasks.forEach(task => {
    const div = document.createElement('div');
    div.className = 'task-item' + (task.completed ? ' completed' : '');
    div.id = 'task-' + task.id;
    const timeStr = task.date ? formatDateTime(task.date) : '—';
    div.innerHTML =
      '<div class="task-header">' +
        '<button class="hide-btn" onclick="toggleDetails(' + task.id + ')">Hide</button>' +
        '<span class="task-title">' + escHtml(task.title) + '</span>' +
      '</div>' +
      '<div id="details-' + task.id + '" class="task-details" style="display:none;">' +
        (task.notes ? escHtml(task.notes) : 'No details') +
      '</div>' +
      '<div class="task-meta">' + timeStr + ' | 📞 ' + escHtml(task.callOption) + ' | ⏰ ' + task.notifCount + ' notif</div>' +
      '<button class="delete-btn" onclick="deleteTask(' + task.id + ')" title="Delete">✕</button>';
    list.appendChild(div);
  });
}

function toggleDetails(id) {
  const el  = document.getElementById('details-' + id);
  const btn = el.previousElementSibling.querySelector('.hide-btn');
  const hidden = el.style.display === 'none';
  el.style.display = hidden ? 'block' : 'none';
  btn.textContent  = hidden ? 'Hide' : 'Show';
}

function deleteTask(id) {
  if (!confirm('Delete this task?')) return;
  clearInterval(reminderIntervals[id]); delete reminderIntervals[id];
  tasks = tasks.filter(t => t.id !== id);
  saveToStorage(); renderTasks();
}

// ---------- HIDDEN FOLDER ----------
function unlockHiddenFolder() {
  const pass  = document.getElementById('hiddenFolderPass').value;
  const users = getUsers();
  if (pass === users[currentUser.username].password) {
    document.getElementById('hiddenFolderContent').style.display = 'block';
    document.getElementById('hiddenFolderPass').value = '';
  } else {
    alert('❌ Wrong password! Use your account login password to unlock the hidden folder.');
  }
}
function lockHiddenFolder() { document.getElementById('hiddenFolderContent').style.display = 'none'; }

function addHiddenTask() {
  const title = document.getElementById('hiddenTaskTitle').value.trim();
  const date  = document.getElementById('hiddenTaskDate').value;
  const notes = document.getElementById('hiddenTaskNotes').value.trim();
  if (!title) { alert('Please enter a task title.'); return; }
  hiddenTasks.push({ id: Date.now(), title, date, notes });
  saveToStorage(); renderHiddenTasks();
  ['hiddenTaskTitle','hiddenTaskDate','hiddenTaskNotes'].forEach(id => document.getElementById(id).value = '');
}

function renderHiddenTasks() {
  const list = document.getElementById('hiddenTaskList');
  list.innerHTML = '';
  hiddenTasks.forEach(task => {
    const div = document.createElement('div');
    div.className = 'task-item'; div.style.marginTop = '10px';
    div.innerHTML =
      '<div class="task-header"><span class="task-title">🔒 ' + escHtml(task.title) + '</span></div>' +
      '<div class="task-meta">' + (task.date ? formatDateTime(task.date) : '—') + '</div>' +
      '<button class="delete-btn" onclick="deleteHiddenTask(' + task.id + ')">✕</button>';
    list.appendChild(div);
  });
}
function deleteHiddenTask(id) {
  hiddenTasks = hiddenTasks.filter(t => t.id !== id);
  saveToStorage(); renderHiddenTasks();
}

// ---------- TASK WATCHER ----------
function startTaskWatcher() {
  setInterval(checkTaskReminders, 30000); checkTaskReminders();
}
function checkTaskReminders() {
  if (!currentUser) return;
  const now = new Date();
  tasks.forEach(task => {
    if (!task.date || task.completed) return;
    const diffMs = now - new Date(task.date);
    if (diffMs >= 0 && diffMs <= 60000 && !reminderIntervals[task.id]) {
      triggerReminder(task); scheduleRepeatingReminders(task);
    }
  });
}
function triggerReminder(task) {
  aiMessage('🕰️ It\'s time: "' + task.title + '"');
  sendBrowserNotification('⏰ It\'s time: ' + task.title, task.notes || '');
  showReminderModal(task);
}
function scheduleRepeatingReminders(task) {
  let fired = 0;
  const max = task.notifCount || 3;
  const gap = (task.notifGap || 20) * 60000;
  reminderIntervals[task.id] = setInterval(() => {
    if (fired >= max) { clearInterval(reminderIntervals[task.id]); return; }
    const t = tasks.find(x => x.id === task.id);
    if (!t || t.completed) { clearInterval(reminderIntervals[task.id]); return; }
    fired++;
    aiMessage('🔔 Reminder ' + fired + '/' + max + ': Don\'t forget "' + task.title + '"!');
    sendBrowserNotification('🔔 Reminder: ' + task.title, 'Reminder ' + fired + ' of ' + max);
    showReminderModal(task);
  }, gap);
}

// ---------- MODAL ----------
function showReminderModal(task) {
  currentReminderTaskId = task.id;
  document.getElementById('reminderText').textContent = '⏳ Have you started "' + task.title + '"?';
  document.getElementById('reminderModal').style.display = 'flex';
}
function confirmTask(started) {
  document.getElementById('reminderModal').style.display = 'none';
  if (started && currentReminderTaskId) {
    const task = tasks.find(t => t.id === currentReminderTaskId);
    if (task) {
      task.completed = true;
      clearInterval(reminderIntervals[currentReminderTaskId]);
      delete reminderIntervals[currentReminderTaskId];
      saveToStorage(); renderTasks();
      aiMessage('✅ Great! "' + task.title + '" marked as started. Well done!');
    }
  } else { aiMessage("⚠️ No worries! I'll remind you again soon."); }
  currentReminderTaskId = null;
}

// ---------- BROWSER NOTIFICATIONS ----------
function sendBrowserNotification(title, body) {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    const n = new Notification(title, { body, icon: 'https://cdn-icons-png.flaticon.com/512/1828/1828919.png' });
    playNotifSound(); setTimeout(() => n.close(), 8000);
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then(p => { if (p === 'granted') sendBrowserNotification(title, body); });
  }
}
function playNotifSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.5);
  } catch(e) {}
}
function testNotification() {
  if (!('Notification' in window)) { alert('Your browser does not support notifications.'); return; }
  if (Notification.permission === 'denied') {
    alert('Notifications are blocked. Please allow them in browser Settings → Site Settings → Notifications.'); return;
  }
  Notification.requestPermission().then(perm => {
    if (perm === 'granted') {
      sendBrowserNotification('🔔 Test Notification — AI To-Do List', 'Notifications are working! You will receive task reminders here.');
      aiMessage('✅ Test notification sent! If you see a notification, everything is set up correctly. 🎉');
    } else {
      aiMessage('⚠️ Notifications permission was denied. Please enable in browser settings.');
      alert('Notifications blocked. Allow notifications for this site in your browser settings.');
    }
  });
}

// ---------- AI CHAT ----------
function sendAI() {
  const input = document.getElementById('aiInput');
  const q = input.value.trim(); if (!q) return;
  input.value = ''; addChatBubble(q, true);
  const ql = q.toLowerCase();
  let r = '';
  if      (ql.match(/hi|hello|hey/))                      r = ['Hello! 👋 How can I help?', 'Hi ' + currentUser.name + '! What can I do?'][Math.floor(Math.random()*2)];
  else if (ql.match(/my tasks|show tasks|what.*task/))    { if (!tasks.length) r = 'No tasks yet. Add one!'; else { const p=tasks.filter(t=>!t.completed),d=tasks.filter(t=>t.completed); r='📋 '+p.length+' pending, '+d.length+' done.\n'+p.map(t=>'• '+t.title+' — '+(t.date?formatDateTime(t.date):'No time')).join('\n'); } }
  else if (ql.match(/time|clock|date/))                   r = '🕐 ' + new Date().toLocaleString();
  else if (ql.match(/help|what can/))                     r = 'Try:\n• "what are my tasks?"\n• "how many tasks?"\n• "what time is it?"\n• "clear completed tasks"';
  else if (ql.match(/clear|delete.*complet/))             { const c=tasks.filter(t=>t.completed).length; tasks=tasks.filter(t=>!t.completed); saveToStorage(); renderTasks(); r='🗑️ Cleared '+c+' completed task(s).'; }
  else if (ql.match(/how many|count/))                    r = tasks.length+' total, '+tasks.filter(t=>!t.completed).length+' pending.';
  else if (ql.match(/who am i|my name|account/))          r = '👤 Logged in as "'+currentUser.name+'" ('+currentUser.username+', '+currentUser.email+')';
  else if (ql.match(/hidden|private/))                    r = '🔒 Use your login password to unlock the hidden folder.';
  else                                                    r = '🤔 Try "what are my tasks?" or "help".';
  setTimeout(() => aiMessage(r), 380);
}
function aiMessage(text) { addChatBubble(text, false); }
function addChatBubble(text, isUser) {
  const box = document.getElementById('aiChat');
  const div = document.createElement('div');
  div.className = 'ai-msg' + (isUser ? ' user-msg' : '');
  div.textContent = text; box.appendChild(div); box.scrollTop = box.scrollHeight;
}

// ---------- UTILS ----------
function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-IN', { hour:'2-digit', minute:'2-digit', hour12:true, weekday:'short', day:'numeric', month:'short', year:'numeric' });
}
function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ---------- INIT ----------
seedDefaultAccount();

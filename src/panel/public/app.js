'use strict';

const TOKEN_KEY = 'panel-token';

const el = (selector) => document.querySelector(selector);
const els = (selector) => Array.from(document.querySelectorAll(selector));

function getToken() {
  return window.localStorage.getItem(TOKEN_KEY) ?? '';
}

async function api(path, options = {}) {
  const response = await fetch(`/api/v1${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      'x-panel-token': getToken(),
      ...(options.headers ?? {}),
    },
  });

  if (response.status === 204) {
    return null;
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error?.message ?? `Error ${response.status}`;
    throw new Error(message);
  }
  return payload;
}

function text(value) {
  return value === null || value === undefined ? '' : String(value);
}

function row(cells) {
  const tr = document.createElement('tr');
  for (const cell of cells) {
    const td = document.createElement('td');
    if (cell instanceof Node) {
      td.appendChild(cell);
    } else {
      td.textContent = text(cell);
      td.className = 'wrap';
    }
    tr.appendChild(td);
  }
  return tr;
}

function actionButton(label, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ghost';
  button.textContent = label;
  button.addEventListener('click', () => {
    void onClick();
  });
  return button;
}

function fillTable(selector, rows) {
  const tbody = el(`${selector} tbody`);
  tbody.replaceChildren(...rows);
}

function showError(selector, error) {
  el(selector).textContent = error === null ? '' : error.message;
}

function formatDate(value) {
  if (value === null || value === undefined) {
    return '';
  }
  const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('es-AR');
}

async function loadStatus() {
  const status = await api('/status');
  const badge = el('#wa-status');
  badge.textContent = `WhatsApp: ${text(status.whatsapp)}`;
  badge.className = `badge ${status.whatsapp === 'connected' ? 'ok' : 'bad'}`;

  fillTable(
    '#builtin-commands-table',
    status.commands.map((command) =>
      row([`/${command.name}`, command.summary, command.usage]),
    ),
  );

  const list = el('#features-list');
  list.replaceChildren(
    ...Object.entries(status.features).map(([feature, enabled]) => {
      const item = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = feature;
      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.checked = enabled === true;
      toggle.addEventListener('change', () => {
        void api(`/features/${feature}`, {
          method: 'PATCH',
          body: JSON.stringify({ enabled: toggle.checked }),
        }).catch(() => {
          toggle.checked = !toggle.checked;
        });
      });
      item.append(name, toggle);
      return item;
    }),
  );
}

async function loadCustomCommands() {
  const data = await api('/custom-commands');
  fillTable(
    '#custom-commands-table',
    data.items.map((command) => {
      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.checked = command.enabled === true;
      toggle.addEventListener('change', () => {
        void api(`/custom-commands/${command.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ enabled: toggle.checked }),
        });
      });

      return row([
        `/${command.trigger}`,
        command.response,
        toggle,
        actionButton('Borrar', async () => {
          await api(`/custom-commands/${command.id}`, { method: 'DELETE' });
          await loadCustomCommands();
        }),
      ]);
    }),
  );
}

async function loadReminders() {
  const data = await api('/reminders?limit=100');
  fillTable(
    '#reminders-table',
    data.items.map((item) => {
      const actions = document.createElement('div');
      if (item.status === 'pending') {
        actions.append(
          actionButton('Hecho', async () => {
            await api(`/reminders/${item.id}/done`, { method: 'POST' });
            await loadReminders();
          }),
          actionButton('Cancelar', async () => {
            await api(`/reminders/${item.id}/cancel`, { method: 'POST' });
            await loadReminders();
          }),
        );
      }
      return row([item.id, item.title, item.dueLabel ?? '', item.status, actions]);
    }),
  );
}

async function loadDecisions() {
  const data = await api('/decisions?limit=50');
  fillTable(
    '#decisions-table',
    data.items.map((item) =>
      row([item.id.slice(0, 8), item.source, item.question, item.status, item.answer ?? '']),
    ),
  );
}

async function loadOptions() {
  const data = await api('/custom-options');
  fillTable(
    '#options-table',
    data.items.map((option) => {
      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.checked = option.enabled === true;
      toggle.addEventListener('change', () => {
        void api(`/custom-options/${option.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ enabled: toggle.checked }),
        });
      });

      return row([
        option.name,
        option.descriptionRaw,
        toggle,
        actionButton('Borrar', async () => {
          await api(`/custom-options/${option.id}`, { method: 'DELETE' });
          await loadOptions();
        }),
      ]);
    }),
  );
}

async function loadEvents() {
  const data = await api('/events?limit=100');
  fillTable(
    '#events-table',
    data.items.map((event) =>
      row([formatDate(event.createdAt), event.level, event.type, event.message]),
    ),
  );
}

async function loadAll() {
  await Promise.all([
    loadStatus(),
    loadCustomCommands(),
    loadReminders(),
    loadDecisions(),
    loadOptions(),
    loadEvents(),
  ]);
}

function setupTabs() {
  els('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      els('.tab').forEach((other) => other.classList.remove('active'));
      els('.panel').forEach((panel) => panel.classList.remove('active'));
      tab.classList.add('active');
      el(`.panel[data-panel="${tab.dataset.tab}"]`).classList.add('active');
    });
  });
}

function setupForms() {
  el('#custom-command-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      showError('#custom-command-error', null);
      await api('/custom-commands', {
        method: 'POST',
        body: JSON.stringify({
          trigger: data.trigger,
          response: data.response,
          description: data.description || undefined,
        }),
      });
      form.reset();
      await loadCustomCommands();
    } catch (error) {
      showError('#custom-command-error', error);
    }
  });

  el('#reminder-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      showError('#reminder-error', null);
      await api('/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title: data.title,
          notes: data.notes || undefined,
          dueAt: data.dueAt ? new Date(data.dueAt).toISOString() : undefined,
        }),
      });
      form.reset();
      await loadReminders();
    } catch (error) {
      showError('#reminder-error', error);
    }
  });

  el('#decision-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    const options = String(data.options ?? '')
      .split(',')
      .map((option) => option.trim())
      .filter((option) => option.length > 0);
    try {
      showError('#decision-error', null);
      await api('/decisions', {
        method: 'POST',
        body: JSON.stringify({ source: data.source, question: data.question, options }),
      });
      form.reset();
      await loadDecisions();
    } catch (error) {
      showError('#decision-error', error);
    }
  });

  el('#option-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    let spec = {};
    try {
      showError('#option-error', null);
      spec = data.spec ? JSON.parse(String(data.spec)) : {};
    } catch {
      showError('#option-error', new Error('El spec tiene que ser JSON valido'));
      return;
    }
    try {
      await api('/custom-options', {
        method: 'POST',
        body: JSON.stringify({ name: data.name, descriptionRaw: data.descriptionRaw, spec }),
      });
      form.reset();
      await loadOptions();
    } catch (error) {
      showError('#option-error', error);
    }
  });

  el('#refresh').addEventListener('click', () => {
    void loadAll().catch((error) => showError('#auth-error', error));
  });

  el('#auth-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    window.localStorage.setItem(TOKEN_KEY, el('#token-input').value.trim());
    await start();
  });
}

async function start() {
  try {
    await loadAll();
    el('#auth').classList.add('hidden');
    el('#app').classList.remove('hidden');
  } catch (error) {
    el('#app').classList.add('hidden');
    el('#auth').classList.remove('hidden');
    showError('#auth-error', error);
  }
}

setupTabs();
setupForms();
void start();

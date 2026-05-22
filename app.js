const STORAGE_KEY = "polished-todolist.tasks";
const NOTE_KEY = "polished-todolist.note";

const state = {
  tasks: loadTasks(),
  filter: "all",
  query: "",
  sortDue: false,
};

const els = {
  form: document.querySelector("#taskForm"),
  title: document.querySelector("#taskTitle"),
  category: document.querySelector("#taskCategory"),
  due: document.querySelector("#taskDue"),
  priority: document.querySelector("#taskPriority"),
  list: document.querySelector("#taskList"),
  template: document.querySelector("#taskTemplate"),
  empty: document.querySelector("#emptyState"),
  filters: document.querySelectorAll(".filter"),
  search: document.querySelector("#searchInput"),
  clearDone: document.querySelector("#clearDone"),
  addSample: document.querySelector("#addSample"),
  sortByDue: document.querySelector("#sortByDue"),
  exportTasks: document.querySelector("#exportTasks"),
  note: document.querySelector("#dailyNote"),
  currentDate: document.querySelector("#currentDate"),
  totalCount: document.querySelector("#totalCount"),
  activeCount: document.querySelector("#activeCount"),
  doneCount: document.querySelector("#doneCount"),
  overdueCount: document.querySelector("#overdueCount"),
  todayCount: document.querySelector("#todayCount"),
  progressRing: document.querySelector("#progressRing"),
  progressText: document.querySelector("#progressText"),
  progressCaption: document.querySelector("#progressCaption"),
};

const priorityMap = {
  high: "重要",
  normal: "普通",
  low: "低优先",
};

init();

function init() {
  els.currentDate.textContent = new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());

  els.note.value = localStorage.getItem(NOTE_KEY) || "";
  els.note.addEventListener("input", () => localStorage.setItem(NOTE_KEY, els.note.value));

  els.form.addEventListener("submit", addTask);
  els.search.addEventListener("input", () => {
    state.query = els.search.value.trim().toLowerCase();
    render();
  });

  els.filters.forEach((button) => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      els.filters.forEach((item) => item.classList.toggle("active", item === button));
      render();
    });
  });

  els.clearDone.addEventListener("click", clearCompleted);
  els.addSample.addEventListener("click", addSamples);
  els.sortByDue.addEventListener("click", () => {
    state.sortDue = !state.sortDue;
    els.sortByDue.textContent = state.sortDue ? "恢复默认排序" : "按截止排序";
    render();
  });
  els.exportTasks.addEventListener("click", exportTasks);

  render();
}

function addTask(event) {
  event.preventDefault();
  const title = els.title.value.trim();
  if (!title) return;

  state.tasks.unshift({
    id: createId(),
    title,
    category: els.category.value.trim() || "未分类",
    due: els.due.value,
    priority: els.priority.value,
    done: false,
    createdAt: new Date().toISOString(),
  });

  els.form.reset();
  els.priority.value = "normal";
  persist();
  render();
  toast("任务已添加");
}

function render() {
  const tasks = getVisibleTasks();
  els.list.replaceChildren();

  tasks.forEach((task) => {
    const node = els.template.content.firstElementChild.cloneNode(true);
    const check = node.querySelector(".check-btn");
    const title = node.querySelector(".task-title-edit");
    const meta = node.querySelector(".task-meta");
    const priority = node.querySelector(".priority-pill");
    const remove = node.querySelector(".delete-btn");

    node.classList.toggle("done", task.done);
    node.classList.toggle("overdue", isOverdue(task));
    title.value = task.title;
    meta.innerHTML = buildMeta(task);
    priority.textContent = priorityMap[task.priority];
    priority.classList.add(task.priority);

    check.addEventListener("click", () => toggleTask(task.id));
    title.addEventListener("change", () => updateTitle(task.id, title.value));
    title.addEventListener("keydown", (event) => {
      if (event.key === "Enter") title.blur();
    });
    remove.addEventListener("click", () => deleteTask(task.id));

    els.list.appendChild(node);
  });

  els.empty.hidden = tasks.length > 0;
  renderStats();
}

function getVisibleTasks() {
  const today = getToday();
  const visible = state.tasks.filter((task) => {
    const matchesFilter =
      state.filter === "all" ||
      (state.filter === "active" && !task.done) ||
      (state.filter === "done" && task.done) ||
      (state.filter === "today" && task.due === today);

    const matchesQuery = `${task.title} ${task.category}`.toLowerCase().includes(state.query);
    return matchesFilter && matchesQuery;
  });

  if (!state.sortDue) return visible;

  return [...visible].sort((a, b) => {
    if (!a.due && !b.due) return 0;
    if (!a.due) return 1;
    if (!b.due) return -1;
    return a.due.localeCompare(b.due);
  });
}

function buildMeta(task) {
  const pieces = [`<span>${escapeHtml(task.category)}</span>`];
  if (task.due) {
    const label = task.due === getToday() ? "今天截止" : formatDate(task.due);
    const overdue = isOverdue(task) ? " · 已逾期" : "";
    pieces.push(`<span>${label}${overdue}</span>`);
  } else {
    pieces.push("<span>无截止日期</span>");
  }
  return pieces.join("");
}

function renderStats() {
  const total = state.tasks.length;
  const done = state.tasks.filter((task) => task.done).length;
  const active = total - done;
  const overdue = state.tasks.filter(isOverdue).length;
  const today = state.tasks.filter((task) => !task.done && task.due === getToday()).length;
  const percent = total ? Math.round((done / total) * 100) : 0;

  els.totalCount.textContent = total;
  els.activeCount.textContent = active;
  els.doneCount.textContent = done;
  els.overdueCount.textContent = overdue;
  els.todayCount.textContent = today;
  els.progressText.textContent = `${percent}%`;
  els.progressRing.style.background = `conic-gradient(var(--teal) ${percent * 3.6}deg, #e9e1d4 0deg)`;
  els.progressCaption.textContent =
    percent === 100 && total > 0
      ? "今天的列表已经清空。"
      : active === 0
        ? "从一个小任务开始。"
        : `还有 ${active} 项任务等待处理。`;
}

function toggleTask(id) {
  const task = state.tasks.find((item) => item.id === id);
  if (!task) return;
  task.done = !task.done;
  persist();
  render();
}

function updateTitle(id, value) {
  const task = state.tasks.find((item) => item.id === id);
  if (!task) return;
  const next = value.trim();
  if (!next) {
    render();
    return;
  }
  task.title = next;
  persist();
  render();
}

function deleteTask(id) {
  state.tasks = state.tasks.filter((task) => task.id !== id);
  persist();
  render();
  toast("任务已删除");
}

function clearCompleted() {
  const before = state.tasks.length;
  state.tasks = state.tasks.filter((task) => !task.done);
  if (state.tasks.length === before) {
    toast("没有已完成任务可清除");
    return;
  }
  persist();
  render();
  toast("已清除完成任务");
}

function addSamples() {
  const today = getToday();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  state.tasks.unshift(
    {
      id: createId(),
      title: "复盘本周任务进展",
      category: "工作",
      due: today,
      priority: "high",
      done: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: createId(),
      title: "预约体检时间",
      category: "生活",
      due: tomorrow.toISOString().slice(0, 10),
      priority: "normal",
      done: false,
      createdAt: new Date().toISOString(),
    },
  );
  persist();
  render();
  toast("示例任务已添加");
}

async function exportTasks() {
  const text = JSON.stringify(state.tasks, null, 2);
  try {
    await navigator.clipboard.writeText(text);
    toast("JSON 已复制到剪贴板");
  } catch {
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "todos.json";
    link.click();
    URL.revokeObjectURL(url);
  }
}

function isOverdue(task) {
  return Boolean(task.due && !task.done && task.due < getToday());
}

function formatDate(value) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function getToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `task-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
}

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value;
  return div.innerHTML;
}

function toast(message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  document.body.appendChild(node);
  requestAnimationFrame(() => node.classList.add("show"));
  setTimeout(() => {
    node.classList.remove("show");
    setTimeout(() => node.remove(), 220);
  }, 1800);
}

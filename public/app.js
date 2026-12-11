const chatArea = document.getElementById("chatArea");
const welcome = document.getElementById("welcome");
const form = document.getElementById("chatForm");
const question = document.getElementById("question");
const sendButton = document.getElementById("sendButton");
const webSearch = document.getElementById("webSearch");
const STORAGE_KEY = "geogenius-chat-v2";
let history = [];
let classroomPassword = "";

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  if (Array.isArray(saved)) history = saved.filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string").slice(-30);
} catch { history = []; }

function saveHistory() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(-30))); } catch {}
}

function addMessage(role, text, citations = []) {
  welcome.style.display = "none";
  const row = document.createElement("div");
  row.className = `message ${role}`;
  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "🙂" : "G";
  const body = document.createElement("div");
  body.className = "message-body";
  body.textContent = text;
  row.append(avatar, body);
  if (citations.length) {
    const links = document.createElement("div");
    links.className = "sources";
    citations.forEach(source => {
      try {
        const url = new URL(source.url);
        if (!["https:", "http:"].includes(url.protocol)) return;
        const a = document.createElement("a");
        a.href = url.href; a.target = "_blank"; a.rel = "noopener noreferrer";
        a.textContent = source.title || url.hostname;
        links.appendChild(a);
      } catch {}
    });
    body.appendChild(links);
  }
  chatArea.appendChild(row);
  row.scrollIntoView({ behavior: "smooth", block: "end" });
  return row;
}

function restoreChat() {
  if (!history.length) return;
  welcome.style.display = "none";
  history.forEach(m => addMessage(m.role, m.content));
}
restoreChat();

async function send(text) {
  const prompt = text.trim();
  if (!prompt || sendButton.disabled) return;
  history.push({ role: "user", content: prompt });
  history = history.slice(-30);
  saveHistory();
  addMessage("user", prompt);
  question.value = "";
  question.style.height = "auto";
  sendButton.disabled = true;
  const loading = addMessage("assistant", "Thinking…");
  loading.querySelector(".message-body").classList.add("typing");
  try {
    const response = await fetch("/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history, webSearch: webSearch.checked, password: classroomPassword })
    });
    const data = await response.json();
    if (response.status === 401) {
      document.getElementById("passwordOverlay").classList.remove("hidden");
      throw new Error("Please enter the classroom password.");
    }
    if (!response.ok) throw new Error(data.error || "Unable to get an answer.");
    const body = loading.querySelector(".message-body");
    body.classList.remove("typing");
    body.textContent = data.answer;
    if (data.citations?.length) {
      const links = document.createElement("div"); links.className = "sources";
      data.citations.forEach(s => {
        try {
          const url = new URL(s.url);
          if (!["https:", "http:"].includes(url.protocol)) return;
          const a = document.createElement("a"); a.href = url.href; a.target = "_blank"; a.rel = "noopener noreferrer";
          a.textContent = s.title || url.hostname; links.appendChild(a);
        } catch {}
      });
      body.appendChild(links);
    }
    history.push({ role: "assistant", content: data.answer });
    history = history.slice(-30);
    saveHistory();
  } catch (error) {
    loading.querySelector(".message-body").classList.remove("typing");
    loading.querySelector(".message-body").textContent = error.message;
    // Keep the user's question in history so password entry/retry does not lose it.
  } finally {
    sendButton.disabled = false;
    question.focus();
  }
}

form.addEventListener("submit", event => { event.preventDefault(); send(question.value); });
question.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
});
question.addEventListener("input", () => { question.style.height = "auto"; question.style.height = Math.min(question.scrollHeight, 150) + "px"; });
document.querySelectorAll("[data-prompt]").forEach(button => button.addEventListener("click", () => send(button.dataset.prompt)));
document.getElementById("newChat").addEventListener("click", () => {
  history = [];
  saveHistory();
  chatArea.replaceChildren(); welcome.style.display = ""; question.focus();
});
document.getElementById("passwordForm").addEventListener("submit", event => {
  event.preventDefault();
  classroomPassword = document.getElementById("accessPassword").value;
  document.getElementById("passwordOverlay").classList.add("hidden");
  document.getElementById("passwordError").textContent = "";
  const latestIndex = history.map(m => m.role).lastIndexOf("user");
  if (latestIndex >= 0) {
    const latest = history.splice(latestIndex, 1)[0];
    saveHistory();
    send(latest.content);
  }
});
fetch("/api/config").then(r => r.json()).then(config => {
  if (config.passwordRequired) document.getElementById("passwordOverlay").classList.remove("hidden");
}).catch(() => {});

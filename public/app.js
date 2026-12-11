const chatArea = document.getElementById("chatArea");
const welcome = document.getElementById("welcome");
const form = document.getElementById("chatForm");
const question = document.getElementById("question");
const sendButton = document.getElementById("sendButton");
const webSearch = document.getElementById("webSearch");
const history = [];
let classroomPassword = "";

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
    citations.forEach((source) => {
      try {
        const url = new URL(source.url);
        if (!["https:", "http:"].includes(url.protocol)) return;
        const a = document.createElement("a");
        a.href = url.href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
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

async function send(text) {
  const prompt = text.trim();
  if (!prompt || sendButton.disabled) return;
  addMessage("user", prompt);
  history.push({ role: "user", content: prompt });
  question.value = "";
  question.style.height = "auto";
  sendButton.disabled = true;
  const loading = addMessage("assistant", "Thinking…");
  loading.querySelector(".message-body").classList.add("typing");
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history, webSearch: webSearch.checked, password: classroomPassword })
    });
    const data = await response.json();
    if (response.status === 401) {
      document.getElementById("passwordOverlay").classList.remove("hidden");
      throw new Error("Please enter the classroom password.");
    }
    if (!response.ok) throw new Error(data.error || "Unable to get an answer.");
    loading.querySelector(".message-body").classList.remove("typing");
    loading.querySelector(".message-body").textContent = data.answer;
    if (data.citations?.length) {
      const links = document.createElement("div");
      links.className = "sources";
      data.citations.forEach((s) => {
        const a = document.createElement("a");
        a.href = s.url; a.target = "_blank"; a.rel = "noopener noreferrer";
        a.textContent = s.title || s.url; links.appendChild(a);
      });
      loading.querySelector(".message-body").appendChild(links);
    }
    history.push({ role: "assistant", content: data.answer });
  } catch (error) {
    loading.querySelector(".message-body").classList.remove("typing");
    loading.querySelector(".message-body").textContent = error.message;
  } finally {
    sendButton.disabled = false;
    question.focus();
  }
}

form.addEventListener("submit", (event) => { event.preventDefault(); send(question.value); });
question.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
});
question.addEventListener("input", () => { question.style.height = "auto"; question.style.height = Math.min(question.scrollHeight, 150) + "px"; });
document.querySelectorAll("[data-prompt]").forEach((button) => button.addEventListener("click", () => send(button.dataset.prompt)));
document.getElementById("newChat").addEventListener("click", () => {
  history.length = 0; chatArea.replaceChildren(); welcome.style.display = ""; question.focus();
});
document.getElementById("passwordForm").addEventListener("submit", (event) => {
  event.preventDefault();
  classroomPassword = document.getElementById("accessPassword").value;
  document.getElementById("passwordOverlay").classList.add("hidden");
  document.getElementById("passwordError").textContent = "";
  if (history.length) {
    // Re-submit the most recent prompt after password entry.
    const last = history.pop();
    send(last.content);
  }
});
fetch("/api/config").then(r => r.json()).then(config => {
  if (config.passwordRequired) document.getElementById("passwordOverlay").classList.remove("hidden");
}).catch(() => {});


const chatArea = document.getElementById("chatArea");
const welcome = document.getElementById("welcome");
const form = document.getElementById("chatForm");
const question = document.getElementById("question");
const sendButton = document.getElementById("sendButton");
const webSearch = document.getElementById("webSearch");

const STORAGE_KEY = "geogenius-chat-v2";

let history = loadHistory();
let classroomPassword = "";

function loadHistory() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );

    return Array.isArray(saved)
      ? saved.filter(m =>
          m &&
          ["user", "assistant"].includes(m.role) &&
          typeof m.content === "string"
        ).slice(-30)
      : [];
  } catch {
    return [];
  }
}

function saveHistory() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(history.slice(-30))
    );
  } catch {}
}

function addSources(parent, citations) {
  const valid = (citations || []).filter(source =>
    source &&
    typeof source.url === "string" &&
    /^https?:\/\//i.test(source.url)
  );

  if (!valid.length) return;

  const links = document.createElement("div");
  links.className = "sources";

  valid.forEach(source => {
    const link = document.createElement("a");

    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = source.title || source.url;

    links.appendChild(link);
  });

  parent.appendChild(links);
}

function addMessage(role, text, citations = [], persist = false) {
  welcome.style.display = "none";

  const row = document.createElement("div");
  row.className = `message ${role}`;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "🙂" : "G";

  const body = document.createElement("div");
  body.className = "message-body";
  body.textContent = text;

  addSources(body, citations);

  row.append(avatar, body);
  chatArea.appendChild(row);

  row.scrollIntoView({
    behavior: "smooth",
    block: "end"
  });

  if (persist) {
    history.push({ role, content: text });
    history = history.slice(-30);
    saveHistory();
  }

  return row;
}

function renderSavedHistory() {
  if (!history.length) return;

  welcome.style.display = "none";

  history.forEach(message => {
    const row = document.createElement("div");
    row.className = `message ${message.role}`;

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent =
      message.role === "user" ? "🙂" : "G";

    const body = document.createElement("div");
    body.className = "message-body";
    body.textContent = message.content;

    row.append(avatar, body);
    chatArea.appendChild(row);
  });
}

async function send(text) {
  const prompt = text.trim();

  if (!prompt || sendButton.disabled) return;

  addMessage("user", prompt, [], true);

  question.value = "";
  question.style.height = "auto";
  sendButton.disabled = true;

  const loading = addMessage("assistant", "Thinking...");
  loading.querySelector(".message-body").classList.add("typing");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: history,
        webSearch: webSearch.checked,
        password: classroomPassword
      })
    });

    const data = await response.json();

    if (response.status === 401) {
      document.getElementById("passwordOverlay")
        .classList.remove("hidden");

      throw new Error("Please enter the classroom password.");
    }

    if (!response.ok) {
      throw new Error(data.error || "Unable to get an answer.");
    }

    const body = loading.querySelector(".message-body");

    body.classList.remove("typing");
    body.textContent =
      data.answer || "I couldn't create an answer.";

    addSources(body, data.citations);

    history.push({
      role: "assistant",
      content: data.answer || ""
    });

    history = history.slice(-30);
    saveHistory();

  } catch (error) {
    const body = loading.querySelector(".message-body");

    body.classList.remove("typing");
    body.textContent = error.message;

  } finally {
    sendButton.disabled = false;
    question.focus();
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  send(question.value);
});

question.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

question.addEventListener("input", () => {
  question.style.height = "auto";

  question.style.height =
    Math.min(question.scrollHeight, 150) + "px";
});

document.getElementById("newChat")
  .addEventListener("click", () => {
    history = [];
    saveHistory();

    chatArea.replaceChildren();
    welcome.style.display = "";

    question.focus();
  });

document.getElementById("passwordForm")
  .addEventListener("submit", event => {
    event.preventDefault();

    classroomPassword =
      document.getElementById("accessPassword").value;

    document.getElementById("passwordOverlay")
      .classList.add("hidden");

    document.getElementById("passwordError")
      .textContent = "";

    const last = history[history.length - 1];

    if (last?.role === "user") {
      send(last.content);
    }
  });

renderSavedHistory();

fetch("/api/config")
  .then(response => response.json())
  .then(config => {
    if (config.passwordRequired) {
      document.getElementById("passwordOverlay")
        .classList.remove("hidden");
    }
  })
  .catch(() => {});

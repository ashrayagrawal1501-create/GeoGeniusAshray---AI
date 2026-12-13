import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

/*
  FIREBASE SETUP:
  Replace the placeholder values below with your Firebase Web App config.
  Firebase Console -> Project settings -> Your apps -> Web app config.
*/
const firebaseConfig = {
  apiKey: "PASTE_FIREBASE_API_KEY",
  authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
  projectId: "PASTE_PROJECT_ID",
  appId: "PASTE_FIREBASE_APP_ID"
};

const firebaseConfigured = !Object.values(firebaseConfig).some(value =>
  String(value).startsWith("PASTE_")
);

let auth = null;
let currentUser = null;

if (firebaseConfigured) {
  const firebaseApp = initializeApp(firebaseConfig);
  auth = getAuth(firebaseApp);
}

const $ = id => document.getElementById(id);
const chatForm = $("chatForm");
const messageInput = $("messageInput");
const chatMessages = $("chatMessages");
const welcomeScreen = $("welcomeScreen");
const sendBtn = $("sendBtn");
const fileInput = $("fileInput");
const fileName = $("fileName");
const sidebar = $("sidebar");
const mobileScrim = $("mobileScrim");

let messages = [];
let conversations = [];
let selectedFile = null;
let isLoading = false;
let currentConversationId = null;

const storagePrefix = "geogenius-chats-v2";

function storageKey() {
  return `${storagePrefix}:${currentUser?.uid || "guest"}`;
}

function loadHistory() {
  try {
    conversations = JSON.parse(localStorage.getItem(storageKey()) || "[]");
    if (!Array.isArray(conversations)) conversations = [];
  } catch {
    conversations = [];
  }
  renderHistory();
}

function saveHistory() {
  localStorage.setItem(storageKey(), JSON.stringify(conversations));
}

function renderHistory() {
  const list = $("chatHistory");
  list.replaceChildren();

  if (!conversations.length) {
    const empty = document.createElement("div");
    empty.className = "empty-history";
    empty.textContent = "Your recent chats will appear here.";
    list.appendChild(empty);
    return;
  }

  conversations.slice(0, 40).forEach(chat => {
    const button = document.createElement("button");
    button.className = "history-item" + (chat.id === currentConversationId ? " selected" : "");
    button.textContent = chat.title || "New chat";
    button.title = chat.title || "New chat";
    button.addEventListener("click", () => openConversation(chat.id));
    list.appendChild(button);
  });
}

function saveCurrentConversation() {
  if (!messages.length) return;

  const firstQuestion = messages.find(m => m.role === "user")?.content || "New chat";
  const item = {
    id: currentConversationId || crypto.randomUUID(),
    title: firstQuestion.replace(/\s+/g, " ").slice(0, 48),
    messages,
    updatedAt: Date.now()
  };
  currentConversationId = item.id;
  conversations = [item, ...conversations.filter(c => c.id !== item.id)].slice(0, 40);
  saveHistory();
  renderHistory();
}

function clearConversationView() {
  chatMessages.replaceChildren();
  welcomeScreen.classList.remove("hidden");
}

function newChat() {
  messages = [];
  currentConversationId = null;
  selectedFile = null;
  fileInput.value = "";
  fileName.textContent = "";
  fileName.classList.add("hidden");
  messageInput.value = "";
  messageInput.style.height = "auto";
  clearConversationView();
  renderHistory();
  closeSidebar();
  messageInput.focus();
}

function openConversation(id) {
  const chat = conversations.find(item => item.id === id);
  if (!chat) return;
  currentConversationId = id;
  messages = Array.isArray(chat.messages) ? chat.messages : [];
  chatMessages.replaceChildren();
  welcomeScreen.classList.add("hidden");
  messages.forEach(message => renderMessage(message.role, message.content, message.sources || []));
  renderHistory();
  closeSidebar();
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

/* Small safe formatter: supports paragraphs, bold, inline code and fenced code. */
function formatText(value) {
  const chunks = String(value).split(/```/);
  return chunks.map((chunk, index) => {
    if (index % 2 === 1) return `<pre><code>${escapeHTML(chunk.trim())}</code></pre>`;
    let safe = escapeHTML(chunk);
    safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
    safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
    return safe.split(/\n{2,}/).map(paragraph =>
      `<p>${paragraph.replace(/\n/g, "<br>")}</p>`
    ).join("");
  }).join("");
}

function renderMessage(role, content, sources = []) {
  const row = document.createElement("article");
  row.className = `message-row ${role}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "user" ? (currentUser?.displayName?.[0] || "Y") : "✦";

  const body = document.createElement("div");
  body.className = "message-body";

  if (role === "assistant") {
    const author = document.createElement("div");
    author.className = "message-author";
    author.textContent = "GeoGenius AI";
    body.appendChild(author);
  }

  const text = document.createElement("div");
  text.className = "message-text";
  text.innerHTML = formatText(content);
  body.appendChild(text);

  if (role === "assistant" && sources.length) {
    const sourceList = document.createElement("div");
    sourceList.className = "source-list";
    const title = document.createElement("div");
    title.className = "source-title";
    title.textContent = "Sources";
    sourceList.appendChild(title);

    sources.forEach(source => {
      try {
        const url = new URL(source.url);
        if (!["http:", "https:"].includes(url.protocol)) return;
        const link = document.createElement("a");
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.title || url.hostname;
        sourceList.appendChild(link);
      } catch { /* Ignore malformed URLs. */ }
    });
    if (sourceList.children.length > 1) body.appendChild(sourceList);
  }

  if (role === "user") row.append(body, avatar);
  else row.append(avatar, body);

  chatMessages.appendChild(row);
  $("conversation").scrollTop = $("conversation").scrollHeight;
  return row;
}

function showLoading() {
  const row = document.createElement("article");
  row.className = "message-row assistant";
  row.id = "assistantLoading";

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = "✦";

  const body = document.createElement("div");
  body.className = "message-body";

  const author = document.createElement("div");
  author.className = "message-author";
  author.textContent = "GeoGenius AI";

  const loading = document.createElement("div");
  loading.className = "loading-dots";
  loading.textContent = "Thinking and researching";

  body.append(author, loading);
  row.append(avatar, body);
  chatMessages.appendChild(row);
  $("conversation").scrollTop = $("conversation").scrollHeight;
}

function updateAccount(user) {
  const name = user?.displayName || "Guest";
  $("accountName").textContent = name;
  $("accountEmail").textContent = user?.email || "Sign in to your Google account";
  $("accountAvatar").textContent = user ? (name[0] || "G").toUpperCase() : "G";
  $("accountAvatar").style.backgroundImage = user?.photoURL ? `url("${user.photoURL}")` : "";
  $("accountAvatar").style.backgroundSize = "cover";
  $("accountAvatar").style.backgroundPosition = "center";
  $("signInBtn").classList.toggle("hidden", !!user);
  $("signOutBtn").classList.toggle("hidden", !user);
}

async function googleSignIn() {
  if (!auth) {
    alert("Google sign-in needs Firebase setup. Add your Firebase web app configuration in public/app.js first.");
    return;
  }
  try {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  } catch (error) {
    alert(`Google sign-in failed: ${error.message}`);
  }
}

async function googleSignOut() {
  if (auth) await signOut(auth);
}

function openSidebar() {
  sidebar.classList.add("open");
  mobileScrim.classList.remove("hidden");
}
function closeSidebar() {
  sidebar.classList.remove("open");
  mobileScrim.classList.add("hidden");
}

$("newChatBtn").addEventListener("click", newChat);
$("homeBtn").addEventListener("click", newChat);
$("historyBtn").addEventListener("click", () => {
  $("chatHistory").scrollIntoView({ behavior: "smooth", block: "start" });
  closeSidebar();
});
$("openSidebarBtn").addEventListener("click", openSidebar);
$("closeSidebarBtn").addEventListener("click", closeSidebar);
mobileScrim.addEventListener("click", closeSidebar);
$("accountMenuBtn").addEventListener("click", () => $("accountMenu").classList.toggle("hidden"));
$("signInBtn").addEventListener("click", googleSignIn);
$("signOutBtn").addEventListener("click", googleSignOut);

$("attachBtn").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  selectedFile = fileInput.files?.[0] || null;
  fileName.textContent = selectedFile ? `Attached: ${selectedFile.name}  ×` : "";
  fileName.classList.toggle("hidden", !selectedFile);
  fileName.onclick = () => {
    selectedFile = null;
    fileInput.value = "";
    fileName.textContent = "";
    fileName.classList.add("hidden");
  };
});

messageInput.addEventListener("input", () => {
  messageInput.style.height = "auto";
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 160)}px`;
});
messageInput.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

chatForm.addEventListener("submit", async event => {
  event.preventDefault();
  const question = messageInput.value.trim();
  if ((!question && !selectedFile) || isLoading) return;

  const fileToSend = selectedFile;
  const userText = question || `Please examine the attached file: ${fileToSend.name}`;
  welcomeScreen.classList.add("hidden");
  renderMessage("user", fileToSend ? `${userText}\n[Attached: ${fileToSend.name}]` : userText);
  messages.push({ role: "user", content: userText });

  messageInput.value = "";
  messageInput.style.height = "auto";
  selectedFile = null;
  fileInput.value = "";
  fileName.textContent = "";
  fileName.classList.add("hidden");

  isLoading = true;
  sendBtn.disabled = true;
  sendBtn.textContent = "…";
  showLoading();

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 90000);

  try {
    const form = new FormData();
    form.append("messages", JSON.stringify(messages));
    if (fileToSend) form.append("file", fileToSend);

    const response = await fetch("/api/chat", {
      method: "POST",
      body: form,
      signal: controller.signal
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Server error (${response.status})`);
    if (!data.answer) throw new Error("The server returned an empty answer.");

    $("assistantLoading")?.remove();
    messages.push({
      role: "assistant",
      content: data.answer,
      sources: Array.isArray(data.sources) ? data.sources : []
    });
    renderMessage("assistant", data.answer, data.sources || []);
    saveCurrentConversation();
  } catch (error) {
    $("assistantLoading")?.remove();
    const message = error.name === "AbortError"
      ? "The request took too long. Please try again."
      : error.message || "Unable to contact GeoGenius right now.";
    renderMessage("assistant", `Sorry — ${message}`);
  } finally {
    clearTimeout(timeoutId);
    isLoading = false;
    sendBtn.disabled = false;
    sendBtn.textContent = "↑";
    messageInput.focus();
  }
});

if (auth) {
  onAuthStateChanged(auth, user => {
    currentUser = user;
    updateAccount(user);
    messages = [];
    currentConversationId = null;
    chatMessages.replaceChildren();
    welcomeScreen.classList.remove("hidden");
    loadHistory();
  });
} else {
  updateAccount(null);
  loadHistory();
}

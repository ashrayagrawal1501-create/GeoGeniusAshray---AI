
const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const chatMessages = document.getElementById("chatMessages");
const welcomeScreen = document.getElementById("welcomeScreen");
const sendBtn = document.getElementById("sendBtn");
const newChatBtn = document.getElementById("newChatBtn");
const homeBtn = document.getElementById("homeBtn");
const menuBtn = document.getElementById("menuBtn");
const mobileMenuBtn = document.getElementById("mobileMenuBtn");
const sidebar = document.getElementById("sidebar");
const chatHistory = document.getElementById("chatHistory");
const fileInput = document.getElementById("fileInput");
const fileName = document.getElementById("fileName");
const attachBtn = document.getElementById("attachBtn");

let messages = [];
let conversations = [];
let selectedFile = null;
let isLoading = false;
let currentConversationId = null;

const STORAGE_KEY = "askspace-conversations-v1";

// WELCOME SCREEN

function showWelcome() {
  welcomeScreen.style.display = "flex";
}

function hideWelcome() {
  welcomeScreen.style.display = "none";
}

// CHAT HISTORY

function loadHistory() {
  try {
    conversations =
      JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    conversations = [];
  }

  renderHistory();
}

function saveHistory() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(conversations)
  );
}

function renderHistory() {
  chatHistory.innerHTML = "";

  conversations.slice(0, 20).forEach((chat, index) => {
    const button = document.createElement("button");

    button.className = "history-item";
    button.textContent = chat.title || "New conversation";

    button.addEventListener("click", () => {
      openConversation(index);
    });

    chatHistory.appendChild(button);
  });
}

function openConversation(index) {
  const conversation = conversations[index];

  if (!conversation) return;

  currentConversationId = conversation.id || null;
  messages = conversation.messages || [];

  chatMessages.innerHTML = "";

  hideWelcome();

  messages.forEach(message => {
    addMessage(
      message.role,
      message.content,
      message.sources || []
    );
  });

  sidebar.classList.remove("open");
}

function saveCurrentConversation() {
  if (!messages.length) return;

  const firstUserMessage = messages.find(
    message => message.role === "user"
  );

  const title = firstUserMessage
    ? firstUserMessage.content.slice(0, 42)
    : "New conversation";

  const id = currentConversationId || (
    Date.now().toString() +
    Math.random().toString(36).slice(2, 8)
  );

  currentConversationId = id;

  const conversation = {
    id,
    title,
    messages: [...messages],
    updatedAt: Date.now()
  };

  const existingIndex = conversations.findIndex(
    chat => chat.id === id
  );

  if (existingIndex !== -1) {
    conversations.splice(existingIndex, 1);
  }

  conversations.unshift(conversation);
  conversations = conversations.slice(0, 20);

  saveHistory();
  renderHistory();
}

// MESSAGE FORMATTING

function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function formatMessage(text) {
  let safe = escapeHTML(text);

  safe = safe.replace(
    /```([\s\S]*?)```/g,
    (_, code) => `<pre><code>${code.trim()}</code></pre>`
  );

  safe = safe.replace(
    /`([^`]+)`/g,
    "<code>$1</code>"
  );

  safe = safe.replace(
    /\*\*(.*?)\*\*/g,
    "<strong>$1</strong>"
  );

  safe = safe.replace(/\n/g, "<br>");

  return safe;
}

// DISPLAY MESSAGES

function addMessage(role, content, sources = []) {
  const wrapper = document.createElement("div");
  wrapper.className = `chat-message ${role}-message`;

  const avatar = document.createElement("div");
  avatar.className = "chat-avatar";
  avatar.textContent = role === "user" ? "A" : "✳";

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble";

  const sender = document.createElement("div");
  sender.className = "chat-sender";
  sender.textContent =
    role === "user" ? "You" : "GeoGenius AI";

  const contentDiv = document.createElement("div");
  contentDiv.className = "message-content";
  contentDiv.innerHTML = formatMessage(content);

  bubble.append(sender, contentDiv);

  if (role === "assistant" && sources.length) {
    const sourceBox = document.createElement("div");
    sourceBox.className = "message-sources";

    const heading = document.createElement("strong");
    heading.textContent = "Sources";

    sourceBox.appendChild(heading);

    sources.forEach(source => {
      try {
        const url = new URL(source.url);

        if (!["http:", "https:"].includes(url.protocol)) {
          return;
        }

        const link = document.createElement("a");
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.title || url.hostname;

        sourceBox.appendChild(link);
      } catch {
        // Ignore invalid source URLs.
      }
    });

    if (sourceBox.children.length > 1) {
      bubble.appendChild(sourceBox);
    }
  }

  if (role === "user") {
    wrapper.append(bubble, avatar);
  } else {
    wrapper.append(avatar, bubble);
  }

  chatMessages.appendChild(wrapper);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// NEW CHAT

function newChat() {
  messages = [];
  currentConversationId = null;
  selectedFile = null;

  fileInput.value = "";
  fileName.textContent = "";
  messageInput.value = "";
  messageInput.style.height = "auto";

  chatMessages.innerHTML = "";

  showWelcome();

  sidebar.classList.remove("open");

  messageInput.focus();
}

newChatBtn.addEventListener("click", newChat);
homeBtn.addEventListener("click", newChat);

// SIDEBAR MENU

function toggleSidebar() {
  sidebar.classList.toggle("open");
}

menuBtn.addEventListener("click", toggleSidebar);

if (mobileMenuBtn) {
  mobileMenuBtn.addEventListener("click", toggleSidebar);
}

// FILE ATTACHMENTS

attachBtn.addEventListener("click", () => {
  fileInput.click();
});

fileInput.addEventListener("change", () => {
  selectedFile = fileInput.files[0] || null;

  fileName.textContent = selectedFile
    ? `Attached: ${selectedFile.name}`
    : "";
});

// TEXTAREA

// ENTER TO SEND
messageInput.addEventListener("keydown", event => {
  if (
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing
  ) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

// SEND MESSAGE

chatForm.addEventListener("submit", async event => {
  event.preventDefault();

  const question = messageInput.value.trim();

  if ((!question && !selectedFile) || isLoading) {
    return;
  }

  const fileForRequest = selectedFile;

  const userContent = fileForRequest
    ? (
        question
          ? `${question}\n[Attached file: ${fileForRequest.name}]`
          : `Please examine this file: ${fileForRequest.name}`
      )
    : question;

  addMessage("user", userContent);

  messages.push({
    role: "user",
    content: question ||
      `Please examine this file: ${fileForRequest.name}`
  });

  hideWelcome();

  messageInput.value = "";
  messageInput.style.height = "auto";

  isLoading = true;
  sendBtn.disabled = true;
  sendBtn.textContent = "…";

  const loadingId =
    "geogenius-loading-" + Date.now();

  const loading = document.createElement("div");
  loading.id = loadingId;
  loading.className = "chat-message assistant-message";

  const avatar = document.createElement("div");
  avatar.className = "chat-avatar";
  avatar.textContent = "✳";

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble";

  const sender = document.createElement("div");
  sender.className = "chat-sender";
  sender.textContent = "GeoGenius AI";

  const content = document.createElement("div");
  content.className = "message-content";
  content.textContent = "Thinking and researching...";

  bubble.append(sender, content);
  loading.append(avatar, bubble);

  chatMessages.appendChild(loading);
  chatMessages.scrollTop = chatMessages.scrollHeight;

  try {
    const formData = new FormData();

    // Send the full conversation for follow-up questions.
    formData.append("messages", JSON.stringify(messages));

    if (fileForRequest) {
      formData.append("file", fileForRequest);
    }

    const response = await fetch("/api/chat", {
      method: "POST",
      body: formData
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "The server could not answer."
      );
    }

    const answer = data.answer ||
      "I couldn't generate an answer. Please try again.";

    const sources = Array.isArray(data.sources)
      ? data.sources
      : [];

    messages.push({
      role: "assistant",
      content: answer,
      sources
    });

    document.getElementById(loadingId)?.remove();

    addMessage("assistant", answer, sources);

    saveCurrentConversation();

  } catch (error) {
    document.getElementById(loadingId)?.remove();

    addMessage(
      "assistant",
      `Sorry, something went wrong: ${error.message}`
    );

  } finally {
    isLoading = false;

    sendBtn.disabled = false;
    sendBtn.textContent = "↑";

    selectedFile = null;
    fileInput.value = "";
    fileName.textContent = "";

    messageInput.focus();
  }
});

// START

loadHistory();
showWelcome();

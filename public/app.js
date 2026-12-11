
const homepage = document.getElementById("homepage");
const chatPage = document.getElementById("chatPage");
const chatMessages = document.getElementById("chatMessages");
const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const chatTitle = document.getElementById("chatTitle");
const chatDescription = document.getElementById("chatDescription");

const STORAGE_KEY = "geogenius-workspace-v3";

let messages = [];
let activeFeature = null;
let webSearch = false;
let recognition = null;

const features = {
  geomind: {
    title: "GeoMind",
    description: "Explore places, maps, geography and the world.",
    instruction: "You are GeoMind, the world exploration assistant inside GeoGenius AI. Help with geography, countries, locations, maps, landmarks, travel information and real-world places. Use web search for current or location-specific information. Be accurate and never invent locations."
  },

  learn: {
    title: "Learn Mode",
    description: "Understand topics and improve your knowledge.",
    instruction: "You are Learn Mode, an excellent teacher. Explain concepts in simple language, use examples and organise information clearly. Adapt to the student's level. Help the student understand instead of just memorising."
  },

  vision: {
    title: "See & Understand",
    description: "Understand images and visual information.",
    instruction: "You are See & Understand, an assistant that helps users understand visual information. If no image has been attached, ask the user to describe or upload the image. Never pretend you have seen an image that was not provided."
  },

  truth: {
    title: "TruthCheck",
    description: "Investigate claims and check information.",
    instruction: "You are TruthCheck. Investigate claims carefully. Use web search whenever possible, compare reliable sources, distinguish confirmed facts from claims, mention dates and clearly explain when information is uncertain or conflicting. Never invent evidence."
  },

  explore: {
    title: "Explore Anything",
    description: "Explore ideas, diagrams and timelines.",
    instruction: "You are Explore Anything. Help users understand topics using structured explanations, timelines, comparisons, flowcharts and simple text diagrams. Make complicated ideas easy to understand."
  },

  space: {
    title: "My Space",
    description: "Organise your notes, ideas and projects.",
    instruction: "You are My Space, a helpful project and note assistant. Help users organise ideas, create notes, plan projects and structure information clearly. Explain that saved conversations are stored in this browser."
  },

  voice: {
    title: "Voice AI",
    description: "Talk naturally with GeoGenius AI.",
    instruction: "You are Voice AI, a friendly conversational assistant. Respond naturally, clearly and concisely, just like a helpful conversation."
  }
};

function saveMessages() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      messages: messages.slice(-30),
      feature: activeFeature
    }));
  } catch (error) {
    console.warn("Could not save chat history.");
  }
}

function loadMessages() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.messages)) {
      messages = saved.messages;
    }
  } catch (error) {
    messages = [];
  }
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function formatText(value) {
  let text = escapeHTML(value);

  text = text.replace(
    /\*\*(.*?)\*\*/g,
    "<strong>$1</strong>"
  );

  text = text.replace(
    /\*(.*?)\*/g,
    "<em>$1</em>"
  );

  text = text.replace(
    /`(.*?)`/g,
    "<code>$1</code>"
  );

  text = text.replace(/\n/g, "<br>");

  return text;
}

function showHome() {
  homepage.classList.remove("hidden");
  chatPage.classList.add("hidden");
  activeFeature = null;

  document.querySelectorAll(".sidebar-link").forEach(button => {
    button.classList.remove("active");
  });

  document.getElementById("homeBtn").classList.add("active");
}

function openFeature(featureId) {
  const feature = features[featureId];
  if (!feature) return;

  activeFeature = featureId;
  homepage.classList.add("hidden");
  chatPage.classList.remove("hidden");

  chatTitle.textContent = feature.title;
  chatDescription.textContent = feature.description;

  messages = [];

  chatMessages.innerHTML = `
    <div class="welcome-message" id="welcomeMessage">
      <div class="welcome-icon">✦</div>
      <h2>Welcome to ${escapeHTML(feature.title)}</h2>
      <p>${escapeHTML(feature.description)}</p>
    </div>
  `;

  if (featureId === "voice") {
    addVoiceButton();
  }

  messageInput.placeholder = `Ask ${feature.title} anything...`;
  messageInput.focus();

  document.querySelectorAll(".sidebar-link").forEach(button => {
    button.classList.remove("active");
  });
}

function addMessage(role, content, sources = []) {
  const welcome = document.getElementById("welcomeMessage");
  if (welcome) welcome.remove();

  const message = document.createElement("div");
  message.className = `message ${role}`;

  const label = role === "user" ? "You" : "GeoGenius";

  message.innerHTML = `
    <div class="message-label">${label}</div>
    <div class="message-content">${formatText(content)}</div>
  `;

  if (sources.length && role === "assistant") {
    const sourceBox = document.createElement("div");
    sourceBox.className = "message-sources";

    const heading = document.createElement("strong");
    heading.textContent = "Sources";
    sourceBox.appendChild(heading);

    sources.forEach(source => {
      const url = typeof source === "string" ? source : source.url;
      const title = typeof source === "string"
        ? source
        : (source.title || source.url);

      if (!url || !/^https?:\/\//i.test(url)) return;

      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = title;
      sourceBox.appendChild(link);
    });

    if (sourceBox.querySelectorAll("a").length) {
      message.appendChild(sourceBox);
    }
  }

  chatMessages.appendChild(message);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addVoiceButton() {
  const existing = document.getElementById("voiceControl");
  if (existing) existing.remove();

  const button = document.createElement("button");
  button.id = "voiceControl";
  button.className = "voice-control";
  button.type = "button";
  button.textContent = "🎙️ Speak";

  button.addEventListener("click", startVoiceInput);

  chatMessages.appendChild(button);
}

function startVoiceInput() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    addMessage("assistant",
      "Voice input is not supported in this browser. Try Chrome.");
    return;
  }

  if (recognition) {
    recognition.stop();
  }

  recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = false;

  recognition.onstart = () => {
    document.getElementById("voiceControl").textContent =
      "🎙️ Listening...";
  };

  recognition.onresult = event => {
    messageInput.value = event.results[0][0].transcript;
    messageInput.focus();
    document.getElementById("voiceControl").textContent =
      "🎙️ Speak";
  };

  recognition.onerror = () => {
    document.getElementById("voiceControl").textContent =
      "🎙️ Speak";
  };

  recognition.onend = () => {
    const button = document.getElementById("voiceControl");
    if (button) button.textContent = "🎙️ Speak";
  };

  recognition.start();
}

function showTyping() {
  const typing = document.createElement("div");
  typing.id = "typingIndicator";
  typing.className = "message assistant";
  typing.innerHTML = `
    <div class="message-label">GeoGenius</div>
    <div class="message-content">Thinking...</div>
  `;
  chatMessages.appendChild(typing);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

async function sendMessage(text) {
  if (!text.trim()) return;

  const feature = features[activeFeature];
  if (!feature) return;

  const cleanText = text.trim();

  addMessage("user", cleanText);

  messages.push({
    role: "user",
    content: cleanText
  });

  saveMessages();

  messageInput.value = "";
  messageInput.disabled = true;
  document.getElementById("sendBtn").disabled = true;

  showTyping();

  try {
    const featureInstruction =
      `[Current mode: ${feature.title}. ${feature.instruction}]\n\n`;

    const requestMessages = messages.slice(-30).map((message, index) => {
      if (index === messages.slice(-30).length - 1) {
        return {
          role: message.role,
          content: featureInstruction + message.content
        };
      }

      return message;
    });

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: requestMessages,
        webSearch: activeFeature === "geomind" ||
                   activeFeature === "truth"
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message ||
        "The AI could not respond. Please try again.");
    }

    const answer =
      data.answer || data.reply || data.response || data.text;

    if (!answer) {
      throw new Error("The AI returned an empty response.");
    }

    const sources = data.sources || data.searchResults || [];

    document.getElementById("typingIndicator")?.remove();

    addMessage("assistant", answer, sources);

    messages.push({
      role: "assistant",
      content: answer
    });

    saveMessages();

    if (activeFeature === "voice" && "speechSynthesis" in window) {
      speechSynthesis.cancel();
      speechSynthesis.speak(new SpeechSynthesisUtterance(answer));
    }

  } catch (error) {
    document.getElementById("typingIndicator")?.remove();

    addMessage("assistant",
      error.message || "Something went wrong. Please try again.");

  } finally {
    messageInput.disabled = false;
    document.getElementById("sendBtn").disabled = false;
    messageInput.focus();
  }
}

// Feature cards
document.querySelectorAll(".feature-card").forEach(card => {
  card.addEventListener("click", () => {
    openFeature(card.dataset.feature);
  });
});

// Chat form
chatForm.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(messageInput.value);
});

// Enter to send, Shift + Enter for a new line
messageInput.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

// New chat
document.getElementById("newChatBtn").addEventListener("click", () => {
  messages = [];
  saveMessages();

  if (activeFeature) {
    openFeature(activeFeature);
  } else {
    showHome();
  }
});

// Home
document.getElementById("homeBtn").addEventListener("click", showHome);

document.getElementById("backBtn").addEventListener("click", showHome);

// Recent chats
document.getElementById("historyBtn").addEventListener("click", () => {
  loadMessages();

  if (!activeFeature) {
    openFeature("space");
  }

  chatMessages.innerHTML = "";

  if (messages.length === 0) {
    addMessage("assistant", "Your recent conversations will appear here when you start chatting.");
    return;
  }

  messages.forEach(message => {
    addMessage(
      message.role === "user" ? "user" : "assistant",
      message.content
    );
  });
});

// Mobile sidebar
document.getElementById("menuBtn").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});

// Start
loadMessages();
showHome();

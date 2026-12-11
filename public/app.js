
const homepage = document.getElementById("homepage");
const chatPage = document.getElementById("chatPage");
const pixelPage = document.getElementById("pixelPage");

const chatMessages = document.getElementById("chatMessages");
const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const chatTitle = document.getElementById("chatTitle");
const chatDescription = document.getElementById("chatDescription");

const STORAGE_KEY = "geogenius-workspace-v3";

let messages = [];
let activeFeature = null;
let recognition = null;

// VOICE ELEMENTS
const voiceControls = document.getElementById("voiceControls");
const pauseVoiceBtn = document.getElementById("pauseVoiceBtn");
const resumeVoiceBtn = document.getElementById("resumeVoiceBtn");
const stopVoiceBtn = document.getElementById("stopVoiceBtn");

// PIXEL STUDIO ELEMENTS
const pixelForm = document.getElementById("pixelForm");
const imagePrompt = document.getElementById("imagePrompt");
const generateImageBtn = document.getElementById("generateImageBtn");
const pixelStatus = document.getElementById("pixelStatus");
const pixelResult = document.getElementById("pixelResult");
const generatedImage = document.getElementById("generatedImage");
const downloadImageBtn = document.getElementById("downloadImageBtn");
const promptCount = document.getElementById("promptCount");

// PHOTO EDITING ELEMENTS
const createTab = document.getElementById("createTab");
const editTab = document.getElementById("editTab");
const createPanel = document.getElementById("createPanel");
const editPanel = document.getElementById("editPanel");

const editUploadArea = document.getElementById("editUploadArea");
const editPhotoInput = document.getElementById("editPhotoInput");
const editPhotoPreviewArea = document.getElementById("editPhotoPreviewArea");
const editPhotoPreview = document.getElementById("editPhotoPreview");
const removeEditPhotoBtn = document.getElementById("removeEditPhotoBtn");

const editPhotoForm = document.getElementById("editPhotoForm");
const editPrompt = document.getElementById("editPrompt");
const editPromptCount = document.getElementById("editPromptCount");
const editPhotoBtn = document.getElementById("editPhotoBtn");
const editPhotoStatus = document.getElementById("editPhotoStatus");

const editedPhotoResult = document.getElementById("editedPhotoResult");
const editedPhoto = document.getElementById("editedPhoto");
const downloadEditedPhotoBtn = document.getElementById("downloadEditedPhotoBtn");

let selectedEditPhoto = null;
let editPreviewURL = null;

// VOICE PLAYBACK
function hideVoiceControls() {
  if (voiceControls) voiceControls.style.display = "none";
}

function speakAnswer(text) {
  if (!("speechSynthesis" in window)) {
    addMessage("assistant", "Voice playback is not supported in this browser. Try Chrome.");
    return;
  }

  speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-IN";

  utterance.onstart = () => {
    if (voiceControls) voiceControls.style.display = "flex";
    if (pauseVoiceBtn) pauseVoiceBtn.disabled = false;
    if (resumeVoiceBtn) resumeVoiceBtn.disabled = true;
  };

  utterance.onend = hideVoiceControls;
  utterance.onerror = hideVoiceControls;

  speechSynthesis.speak(utterance);
}

if (pauseVoiceBtn) {
  pauseVoiceBtn.addEventListener("click", () => {
    if ("speechSynthesis" in window && speechSynthesis.speaking) {
      speechSynthesis.pause();
      pauseVoiceBtn.disabled = true;
      if (resumeVoiceBtn) resumeVoiceBtn.disabled = false;
    }
  });
}

if (resumeVoiceBtn) {
  resumeVoiceBtn.addEventListener("click", () => {
    if ("speechSynthesis" in window && speechSynthesis.paused) {
      speechSynthesis.resume();
      resumeVoiceBtn.disabled = true;
      if (pauseVoiceBtn) pauseVoiceBtn.disabled = false;
    }
  });
}

if (stopVoiceBtn) {
  stopVoiceBtn.addEventListener("click", () => {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    hideVoiceControls();
  });
}

// AI FEATURES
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

// SAVE CONVERSATION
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

// LOAD CONVERSATION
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

// TEXT FORMATTING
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
  text = text.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*(.*?)\*/g, "<em>$1</em>");
  text = text.replace(/`(.*?)`/g, "<code>$1</code>");
  text = text.replace(/\n/g, "<br>");
  return text;
}

// SHOW HOME
function showHome() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  hideVoiceControls();

  homepage.classList.remove("hidden");
  chatPage.classList.add("hidden");

  if (pixelPage) pixelPage.classList.add("hidden");

  activeFeature = null;

  document.querySelectorAll(".sidebar-link").forEach(button => {
    button.classList.remove("active");
  });

  document.getElementById("homeBtn").classList.add("active");
}

// OPEN FEATURE
function openFeature(featureId) {
  if (featureId === "pixel") {
    showPixelStudio();
    return;
  }

  if ("speechSynthesis" in window) speechSynthesis.cancel();
  hideVoiceControls();

  const feature = features[featureId];
  if (!feature) return;

  activeFeature = featureId;

  homepage.classList.add("hidden");
  chatPage.classList.remove("hidden");

  if (pixelPage) pixelPage.classList.add("hidden");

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

  if (featureId === "voice") addVoiceButton();

  messageInput.placeholder = `Ask ${feature.title} anything...`;
  messageInput.focus();

  document.querySelectorAll(".sidebar-link").forEach(button => {
    button.classList.remove("active");
  });
}

// PIXEL STUDIO PAGE
function showPixelStudio() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  hideVoiceControls();

  activeFeature = "pixel";

  homepage.classList.add("hidden");
  chatPage.classList.add("hidden");

  if (pixelPage) pixelPage.classList.remove("hidden");

  document.querySelectorAll(".sidebar-link").forEach(button => {
    button.classList.remove("active");
  });

  if (pixelStatus) {
    pixelStatus.textContent = "Your creations will appear here.";
  }
}

// PIXEL STUDIO TABS
function showPixelTab(tab) {
  const editing = tab === "edit";

  if (createPanel) createPanel.classList.toggle("hidden", editing);
  if (editPanel) editPanel.classList.toggle("hidden", !editing);

  if (createTab) createTab.classList.toggle("active", !editing);
  if (editTab) editTab.classList.toggle("active", editing);
}

if (createTab) {
  createTab.addEventListener("click", () => showPixelTab("create"));
}

if (editTab) {
  editTab.addEventListener("click", () => showPixelTab("edit"));
}

// CREATE PROMPT COUNTER
if (imagePrompt && promptCount) {
  imagePrompt.addEventListener("input", () => {
    promptCount.textContent = `${imagePrompt.value.length} / 1800`;
  });
}

// GENERATE IMAGE
if (pixelForm) {
  pixelForm.addEventListener("submit", async event => {
    event.preventDefault();

    const prompt = imagePrompt.value.trim();

    if (!prompt) {
      pixelStatus.textContent = "Please describe the image you want.";
      return;
    }

    generateImageBtn.disabled = true;
    generateImageBtn.textContent = "Creating image...";
    pixelStatus.textContent = "✨ Pixel Studio is creating your image. Please wait.";
    pixelResult.classList.add("hidden");

    try {
      const response = await fetch("/api/generate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt })
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || "Image generation failed.");
      if (!data.imageUrl) throw new Error("No image was returned. Please try again.");

      generatedImage.src = data.imageUrl;
      downloadImageBtn.href = data.imageUrl;
      pixelResult.classList.remove("hidden");
      pixelStatus.textContent = "Your image is ready! 🎉";

    } catch (error) {
      pixelStatus.textContent = error.message || "Could not create your image.";
    } finally {
      generateImageBtn.disabled = false;
      generateImageBtn.textContent = "✨ Generate Image";
    }
  });
}

// PHOTO UPLOAD AND PREVIEW
function clearEditPhoto() {
  selectedEditPhoto = null;

  if (editPreviewURL) {
    URL.revokeObjectURL(editPreviewURL);
    editPreviewURL = null;
  }

  if (editPhotoInput) editPhotoInput.value = "";
  if (editPhotoPreview) editPhotoPreview.removeAttribute("src");

  if (editPhotoPreviewArea) editPhotoPreviewArea.classList.add("hidden");
  if (editUploadArea) editUploadArea.classList.remove("hidden");
  if (editedPhotoResult) editedPhotoResult.classList.add("hidden");

  if (editPhotoBtn) editPhotoBtn.disabled = true;

  if (editPhotoStatus) {
    editPhotoStatus.textContent = "Upload a photo to get started.";
  }
}

function handleEditPhoto(file) {
  if (!file) return;

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    editPhotoStatus.textContent = "Please select a JPG, PNG or WebP image.";
    return;
  }

  if (file.size > 8 * 1024 * 1024) {
    editPhotoStatus.textContent = "Your photo must be smaller than 8 MB.";
    return;
  }

  if (editPreviewURL) URL.revokeObjectURL(editPreviewURL);

  selectedEditPhoto = file;
  editPreviewURL = URL.createObjectURL(file);

  if (editPhotoPreview) editPhotoPreview.src = editPreviewURL;
  if (editUploadArea) editUploadArea.classList.add("hidden");
  if (editPhotoPreviewArea) editPhotoPreviewArea.classList.remove("hidden");

  // ENABLE THE EDIT BUTTON AFTER PHOTO UPLOAD
  if (editPhotoBtn) editPhotoBtn.disabled = false;

  if (editPhotoStatus) {
    editPhotoStatus.textContent = "Photo uploaded! Describe the changes you want.";
  }

  if (editedPhotoResult) editedPhotoResult.classList.add("hidden");
}

if (editPhotoInput) {
  editPhotoInput.addEventListener("change", event => {
    handleEditPhoto(event.target.files[0]);
  });
}

if (removeEditPhotoBtn) {
  removeEditPhotoBtn.addEventListener("click", clearEditPhoto);
}

// PHOTO EDIT PROMPT COUNTER
if (editPrompt && editPromptCount) {
  editPrompt.addEventListener("input", () => {
    editPromptCount.textContent = `${editPrompt.value.length} / 1000`;
  });
}

// EDIT PHOTO
if (editPhotoForm) {
  editPhotoForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!selectedEditPhoto) {
      editPhotoStatus.textContent = "Please upload a photo first.";
      return;
    }

    const prompt = editPrompt.value.trim();

    if (!prompt) {
      editPhotoStatus.textContent = "Describe what you want to change.";
      return;
    }

    if (prompt.length > 1000) {
      editPhotoStatus.textContent = "Please keep your instructions under 1000 characters.";
      return;
    }

    editPhotoBtn.disabled = true;
    editPhotoBtn.textContent = "Editing photo...";
    editPhotoStatus.textContent = "✨ Your photo is being processed. Please wait.";

    editedPhotoResult.classList.add("hidden");

    try {
      const formData = new FormData();
      formData.append("image", selectedEditPhoto);
      formData.append("prompt", prompt);

      const response = await fetch("/api/edit-image", {
        method: "POST",
        body: formData
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Photo editing failed.");
      }

      if (!data.imageUrl) {
        throw new Error("The server did not return an edited photo.");
      }

      editedPhoto.src = data.imageUrl;
      downloadEditedPhotoBtn.href = data.imageUrl;

      editedPhotoResult.classList.remove("hidden");
      editPhotoStatus.textContent = "Your edited photo is ready! 🎉";

    } catch (error) {
      editPhotoStatus.textContent =
        error.message || "Could not edit your photo. Please try again.";
    } finally {
      editPhotoBtn.disabled = !selectedEditPhoto;
      editPhotoBtn.textContent = "✨ Edit My Photo";
    }
  });
}

// CHAT MESSAGE DESIGN
function addMessage(role, content, sources = []) {
  const welcome = document.getElementById("welcomeMessage");
  if (welcome) welcome.remove();

  const isUser = role === "user";
  const message = document.createElement("div");

  message.className = `chat-message ${isUser ? "user-message" : "assistant-message"}`;

  message.innerHTML = `
    ${!isUser ? `<div class="chat-avatar">✦</div>` : ""}
    <div class="chat-bubble">
      <div class="chat-sender">${isUser ? "You" : "GeoGenius"}</div>
      <div class="message-content">${formatText(content)}</div>
    </div>
  `;

  if (sources.length && !isUser) {
    const sourceBox = document.createElement("div");
    sourceBox.className = "message-sources";

    const heading = document.createElement("strong");
    heading.textContent = "Sources";
    sourceBox.appendChild(heading);

    sources.forEach(source => {
      const url = typeof source === "string" ? source : source.url;
      const title = typeof source === "string" ? source : (source.title || source.url);

      if (!url || !/^https?:\/\//i.test(url)) return;

      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = title;
      sourceBox.appendChild(link);
    });

    if (sourceBox.querySelector("a")) {
      message.querySelector(".chat-bubble").appendChild(sourceBox);
    }
  }

  chatMessages.appendChild(message);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// VOICE INPUT BUTTON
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

// VOICE INPUT
function startVoiceInput() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  hideVoiceControls();

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    addMessage("assistant", "Voice input is not supported in this browser. Try Chrome.");
    return;
  }

  if (recognition) recognition.stop();

  recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = false;

  recognition.onstart = () => {
    const button = document.getElementById("voiceControl");
    if (button) button.textContent = "🎙️ Listening...";
  };

  recognition.onresult = event => {
    messageInput.value = event.results[0][0].transcript;
    messageInput.focus();
    const button = document.getElementById("voiceControl");
    if (button) button.textContent = "🎙️ Speak";
  };

  recognition.onerror = () => {
    const button = document.getElementById("voiceControl");
    if (button) button.textContent = "🎙️ Speak";
  };

  recognition.onend = () => {
    const button = document.getElementById("voiceControl");
    if (button) button.textContent = "🎙️ Speak";
  };

  recognition.start();
}

// TYPING INDICATOR
function showTyping() {
  const typing = document.createElement("div");
  typing.id = "typingIndicator";
  typing.className = "chat-message assistant-message";

  typing.innerHTML = `
    <div class="chat-avatar">✦</div>
    <div class="chat-bubble">
      <div class="chat-sender">GeoGenius</div>
      <div class="message-content">Thinking...</div>
    </div>
  `;

  chatMessages.appendChild(typing);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// SEND CHAT MESSAGE
async function sendMessage(text) {
  if (!text.trim()) return;

  const feature = features[activeFeature];
  if (!feature) return;

  const cleanText = text.trim();
  addMessage("user", cleanText);

  messages.push({ role: "user", content: cleanText });
  saveMessages();

  messageInput.value = "";
  messageInput.disabled = true;
  document.getElementById("sendBtn").disabled = true;

  showTyping();

  try {
    const featureInstruction =
      `[Current mode: ${feature.title}. ${feature.instruction}]\n\n`;

    const recentMessages = messages.slice(-30);

    const requestMessages = recentMessages.map((message, index) => {
      if (index === recentMessages.length - 1) {
        return {
          role: message.role,
          content: featureInstruction + message.content
        };
      }
      return message;
    });

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: requestMessages,
        webSearch: activeFeature === "geomind" || activeFeature === "truth"
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || "The AI could not respond. Please try again.");
    }

    const answer = data.answer || data.reply || data.response || data.text;
    if (!answer) throw new Error("The AI returned an empty response.");

    document.getElementById("typingIndicator")?.remove();
    addMessage("assistant", answer, data.sources || data.searchResults || []);

    messages.push({ role: "assistant", content: answer });
    saveMessages();

    if (activeFeature === "voice") speakAnswer(answer);

  } catch (error) {
    document.getElementById("typingIndicator")?.remove();
    addMessage("assistant", error.message || "Something went wrong. Please try again.");

  } finally {
    messageInput.disabled = false;
    document.getElementById("sendBtn").disabled = false;
    messageInput.focus();
  }
}

// FEATURE CARDS
document.querySelectorAll(".feature-card").forEach(card => {
  card.addEventListener("click", () => openFeature(card.dataset.feature));
});

// CHAT FORM
if (chatForm) {
  chatForm.addEventListener("submit", event => {
    event.preventDefault();
    sendMessage(messageInput.value);
  });
}

// ENTER TO SEND
if (messageInput) {
  messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      chatForm.requestSubmit();
    }
  });
}

// NEW CHAT
document.getElementById("newChatBtn").addEventListener("click", () => {
  messages = [];
  saveMessages();

  if (activeFeature && features[activeFeature]) {
    openFeature(activeFeature);
  } else {
    showHome();
  }
});

// NAVIGATION
document.getElementById("homeBtn").addEventListener("click", showHome);
document.getElementById("backBtn").addEventListener("click", showHome);

const pixelBackBtn = document.getElementById("pixelBackBtn");
if (pixelBackBtn) pixelBackBtn.addEventListener("click", showHome);

// RECENT CHATS
document.getElementById("historyBtn").addEventListener("click", () => {
  loadMessages();

  if (!activeFeature || !features[activeFeature]) {
    openFeature("space");
  }

  chatMessages.innerHTML = "";

  if (messages.length === 0) {
    addMessage("assistant", "Your recent conversations will appear here when you start chatting.");
    return;
  }

  messages.forEach(message => {
    addMessage(message.role === "user" ? "user" : "assistant", message.content);
  });
});

// MOBILE SIDEBAR
document.getElementById("menuBtn").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});

// START WEBSITE
loadMessages();
showHome();

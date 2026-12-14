
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  doc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// Keep your existing Firebase project configuration.
const firebaseConfig = {
  apiKey: "AIzaSyA04xbLmLuxC1JR5o2KLedsXOGH6CihSOg",
  authDomain: "askspace-ai.firebaseapp.com",
  projectId: "askspace-ai",
  appId: "1:832503500974:web:d4520ff4d265302fd65d3f"
};

const ADMIN_EMAIL = "ashray.agrawal1501@gmail.com";

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
const provider = new GoogleAuthProvider();

const $ = id => document.getElementById(id);

let currentUser = null;
let notes = [];
let activeChat = null;
let chats = [];

try {
  chats = JSON.parse(localStorage.getItem("askspace-chats-v1") || "[]");
} catch {
  chats = [];
}

const pageNames = {
  dashboard: "Dashboard",
  notes: "Notes Library",
  doubts: "Ask Doubts",
  quizzes: "Quizzes",
  flashcards: "Flashcards",
  progress: "My Progress",
  admin: "Admin Centre"
};

// ==========================================
// HELPERS
// ==========================================

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function showWelcomeMessage(message) {
  setText("welcomeMessage", message);
}

function saveChats() {
  localStorage.setItem("askspace-chats-v1", JSON.stringify(chats));
}

function isAdmin() {
  return currentUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

function escapeText(value) {
  return String(value ?? "");
}

// ==========================================
// SIGNUP / LOGIN
// ==========================================

$("showLoginBtn")?.addEventListener("click", () => {
  $("signupFields")?.classList.add("hidden");
  $("loginFields")?.classList.remove("hidden");

  $("showLoginBtn")?.classList.add("hidden");
  $("showSignupBtn")?.classList.remove("hidden");

  setText("switchText", "New to AskSpace?");
  showWelcomeMessage("");
});

$("showSignupBtn")?.addEventListener("click", () => {
  $("loginFields")?.classList.add("hidden");
  $("signupFields")?.classList.remove("hidden");

  $("showSignupBtn")?.classList.add("hidden");
  $("showLoginBtn")?.classList.remove("hidden");

  setText("switchText", "Already have an account?");
  showWelcomeMessage("");
});

$("signupBtn")?.addEventListener("click", async () => {
  const first = $("firstName")?.value.trim();
  const last = $("lastName")?.value.trim();
  const email = $("signupEmail")?.value.trim();
  const password = $("signupPassword")?.value;

  if (!first || !last || !email || !password) {
    showWelcomeMessage("Please complete all fields.");
    return;
  }

  if (password.length < 6) {
    showWelcomeMessage("Your password must have at least 6 characters.");
    return;
  }

  const button = $("signupBtn");
  button.disabled = true;
  button.textContent = "Creating account...";

  try {
    const result = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    await updateProfile(result.user, {
      displayName: `${first} ${last}`
    });

    showWelcomeMessage("Your account has been created!");
  } catch (error) {
    showWelcomeMessage(error.message);
  } finally {
    button.disabled = false;
    button.innerHTML = 'Create account <span>→</span>';
  }
});

$("loginBtn")?.addEventListener("click", async () => {
  const email = $("loginEmail")?.value.trim();
  const password = $("loginPassword")?.value;

  if (!email || !password) {
    showWelcomeMessage("Enter your email and password.");
    return;
  }

  const button = $("loginBtn");
  button.disabled = true;
  button.textContent = "Logging in...";

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    showWelcomeMessage(error.message);
  } finally {
    button.disabled = false;
    button.innerHTML = 'Log in <span>→</span>';
  }
});

async function googleLogin() {
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    showWelcomeMessage(error.message);
  }
}

$("welcomeGoogleBtn")?.addEventListener("click", googleLogin);

// ==========================================
// AUTHENTICATION
// ==========================================

onAuthStateChanged(auth, async user => {
  currentUser = user;

  $("welcomePage")?.classList.toggle("hidden", !!user);
  document.querySelector(".app-shell")?.classList.toggle("hidden", !user);

  if (!user) {
    activeChat = null;
    return;
  }

  setText("accountName", user.displayName || "Student");
  setText("accountEmail", user.email || "");

  const avatar = $("accountAvatar");
  if (avatar) {
    avatar.textContent =
      (user.displayName || user.email || "S").charAt(0).toUpperCase();
  }

  const admin = isAdmin();

  $("adminNavBtn")?.classList.toggle("hidden", !admin);
  $("adminFeatureCard")?.classList.toggle("hidden", !admin);

  $("signOutBtn")?.classList.remove("hidden");

  await loadNotes();
  renderHistory();
  openPage("dashboard");
});

$("accountMenuBtn")?.addEventListener("click", () => {
  $("accountMenu")?.classList.toggle("hidden");
});

$("signOutBtn")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    $("accountMenu")?.classList.add("hidden");
  } catch (error) {
    alert("Could not sign out. Please try again.");
  }
});

// ==========================================
// NAVIGATION
// ==========================================

function openPage(page) {
  if (!currentUser) return;

  if (page === "admin" && !isAdmin()) {
    return;
  }

  document.querySelectorAll(".page-content").forEach(element => {
    element.classList.add("hidden");
  });

  const target = $(page + "Page");
  target?.classList.remove("hidden");

  document.querySelectorAll(".nav-btn[data-page]").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  setText("pageTitle", pageNames[page] || "AskSpace");

  $("composerWrap")?.classList.toggle("hidden", page !== "doubts");

  if (page === "notes") {
    renderNotes();
  }

  if (page === "doubts") {
    renderMessages();
  }

  if (page === "progress") {
    updateProgress();
  }

  closeSidebar();
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    openPage(button.dataset.page);
  });
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => {
    openPage(button.dataset.go);
  });
});

// ==========================================
// SIDEBAR
// ==========================================

$("openSidebarBtn")?.addEventListener("click", () => {
  $("sidebar")?.classList.add("open");
  $("mobileScrim")?.classList.remove("hidden");
  $("mobileScrim")?.classList.add("show");
});

function closeSidebar() {
  $("sidebar")?.classList.remove("open");
  $("mobileScrim")?.classList.remove("show");
  $("mobileScrim")?.classList.add("hidden");
}

$("closeSidebarBtn")?.addEventListener("click", closeSidebar);
$("mobileScrim")?.addEventListener("click", closeSidebar);

// ==========================================
// NOTES LIBRARY
// ==========================================

async function loadNotes() {
  if (!$("notesGrid")) return;

  $("notesGrid").innerHTML =
    '<div class="empty-state">Loading your study notes...</div>';

  try {
    const snapshot = await getDocs(collection(db, "notes"));

    notes = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    renderNotes();
  } catch (error) {
    $("notesGrid").innerHTML =
      '<div class="empty-state">Unable to load notes. Please try again.</div>';
  }
}

function renderNotes() {
  const grid = $("notesGrid");
  if (!grid) return;

  const grade = $("gradeFilter")?.value || "";
  const subject = $("subjectFilter")?.value || "";

  const filtered = notes.filter(note => {
    return (!grade || note.grade === grade) &&
      (!subject || note.subject === subject);
  });

  grid.innerHTML = "";

  if (!filtered.length) {
    grid.innerHTML =
      '<div class="empty-state">No notes found for these filters.</div>';
    return;
  }

  filtered.forEach(note => {
    const card = document.createElement("article");
    card.className = "note-card";

    const title = document.createElement("h3");
    title.textContent = escapeText(note.title || "Untitled note");

    const details = document.createElement("p");
    details.textContent = [
      note.grade,
      note.subject,
      note.chapter
    ].filter(Boolean).join(" · ");

    const link = document.createElement("a");
    link.href = note.url || "#";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open Notes →";

    card.append(title, details, link);

    if (isAdmin()) {
      const remove = document.createElement("button");
      remove.className = "secondary-btn";
      remove.textContent = "Delete note";
      remove.addEventListener("click", () => removeNote(note.id));
      card.append(remove);
    }

    grid.append(card);
  });
}

$("gradeFilter")?.addEventListener("change", renderNotes);
$("subjectFilter")?.addEventListener("change", renderNotes);

// ==========================================
// ADMIN: ADD NOTES
// ==========================================

$("noteForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!isAdmin()) {
    alert("Administrator access required.");
    return;
  }

  const title = $("noteTitle").value.trim();
  const grade = $("noteGrade").value;
  const subject = $("noteSubject").value.trim();
  const chapter = $("noteChapter").value.trim();
  const url = $("noteUrl").value.trim();

  if (!title || !grade || !subject || !chapter || !url) {
    setText("adminMessage", "Please complete all fields.");
    return;
  }

  if (
    !url.startsWith("/notes/") &&
    !/^https:\/\//i.test(url)
  ) {
    setText("adminMessage", "Use a /notes/ path or a valid HTTPS URL.");
    return;
  }

  const button = $("noteForm").querySelector('button[type="submit"]');
  button.disabled = true;

  try {
    await addDoc(collection(db, "notes"), {
      title,
      grade,
      subject,
      chapter,
      url,
      createdBy: currentUser.email,
      createdAt: serverTimestamp()
    });

    $("noteForm").reset();
    setText("adminMessage", "Note added successfully!");
    await loadNotes();
  } catch (error) {
    setText("adminMessage", "Could not save the note. Check Firestore permissions.");
  } finally {
    button.disabled = false;
  }
});

async function removeNote(id) {
  if (!isAdmin()) return;

  if (!confirm("Delete this note from the library?")) return;

  try {
    await deleteDoc(doc(db, "notes", id));
    await loadNotes();
  } catch (error) {
    alert("Could not delete this note.");
  }
}

// ==========================================
// DOUBT CHAT
// ==========================================

function createChat() {
  activeChat = {
    id: Date.now(),
    title: "New Doubt",
    messages: []
  };

  chats.unshift(activeChat);
  saveChats();
  renderHistory();
  renderMessages();
  openPage("doubts");
  $("messageInput")?.focus();
}

$("newChatBtn")?.addEventListener("click", createChat);

$("startDoubtBtn")?.addEventListener("click", () => {
  $("messageInput")?.focus();
});

function renderHistory() {
  const area = $("chatHistory");
  if (!area) return;

  area.innerHTML = "";

  if (!chats.length) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = "Your recent doubts will appear here.";
    area.append(empty);
    return;
  }

  chats.forEach(chat => {
    const button = document.createElement("button");
    button.textContent = chat.title || "New Doubt";

    button.addEventListener("click", () => {
      activeChat = chat;
      renderMessages();
      openPage("doubts");
    });

    area.append(button);
  });
}

function renderMessages() {
  const area = $("chatMessages");
  if (!area) return;

  area.innerHTML = "";

  if (!activeChat) return;

  activeChat.messages.forEach(message => {
    const bubble = document.createElement("div");
    bubble.className =
      "message " + (message.role === "user" ? "user" : "assistant");
    bubble.textContent = message.content;
    area.append(bubble);
  });

  area.scrollTop = area.scrollHeight;
}

async function askAI() {
  const messages = activeChat.messages.map(message => ({
    role: message.role,
    content: message.content
  }));

  const response = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      messages
    })
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "The AI request failed.");
  }

  return result.answer || result.response || result.message ||
    "I couldn't generate an answer. Please try again.";
}

$("chatForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const input = $("messageInput");
  const button = $("sendBtn");
  const message = input?.value.trim();

  if (!message || !currentUser) return;

  if (!activeChat) {
    activeChat = {
      id: Date.now(),
      title: message.slice(0, 35),
      messages: []
    };
    chats.unshift(activeChat);
  }

  if (!activeChat.messages.length) {
    activeChat.title = message.slice(0, 35);
  }

  const grade = $("doubtGrade")?.value || "Grade 8";

  activeChat.messages.push({
    role: "user",
    content: `(${grade} level) ${message}`
  });

  input.value = "";
  button.disabled = true;

  saveChats();
  renderMessages();
  renderHistory();

  const loading = document.createElement("div");
  loading.className = "message assistant";
  loading.textContent = "Thinking...";
  $("chatMessages")?.append(loading);

  try {
    const answer = await askAI();
    loading.remove();

    activeChat.messages.push({
      role: "assistant",
      content: answer
    });

    saveChats();
    renderMessages();
    renderHistory();
  } catch (error) {
    loading.textContent = "Something went wrong: " + error.message;
  } finally {
    button.disabled = false;
    input.focus();
  }
});

// ==========================================
// FILE PICKER DISPLAY
// Note: selecting a file only displays its name.
// It is not uploaded to the AI yet.
// ==========================================

$("attachBtn")?.addEventListener("click", () => {
  $("fileInput")?.click();
});

$("fileInput")?.addEventListener("change", event => {
  const file = event.target.files?.[0];

  if ($("fileName")) {
    $("fileName").textContent = file ? `Selected: ${file.name}` : "";
    $("fileName").classList.toggle("hidden", !file);
  }
});

// ==========================================
// QUIZZES AND FLASHCARDS
// ==========================================

async function generateMaterial(type, topic, output, button) {
  if (!topic) {
    output.textContent = "Please enter a topic first.";
    return;
  }

  button.disabled = true;
  output.textContent = "Creating your study material...";

  const prompt = type === "quiz"
    ? `Create a school-level practice quiz for ${topic}. Include 5 multiple-choice questions, four options per question, and an answer key at the end.`
    : `Create 10 concise question-and-answer flashcards for ${topic}. Clearly separate each flashcard.`;

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: prompt }]
      })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Generation failed.");
    }

    output.textContent =
      result.answer || result.response || result.message ||
      "No material was returned.";
  } catch (error) {
    output.textContent = "Could not generate material: " + error.message;
  } finally {
    button.disabled = false;
  }
}

function setupGenerator(type) {
  const area = $(type === "quiz" ? "quizArea" : "flashcardArea");
  if (!area) return;

  area.innerHTML = "";

  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Enter a topic or chapter...";

  const button = document.createElement("button");
  button.className = "primary-btn";
  button.textContent = type === "quiz" ? "Generate quiz" : "Generate flashcards";

  const output = document.createElement("div");
  output.className = "study-output";
  output.setAttribute("aria-live", "polite");

  button.addEventListener("click", () => {
    generateMaterial(type, input.value.trim(), output, button);
  });

  area.append(input, button, output);
}

$("createQuizBtn")?.addEventListener("click", () => {
  setupGenerator("quiz");
});

$("createFlashcardsBtn")?.addEventListener("click", () => {
  setupGenerator("flashcards");
});

// ==========================================
// PROGRESS
// ==========================================

function updateProgress() {
  setText("completedNotes", "0");
  setText("quizCount", "0");
  setText("averageScore", "—");
  setText(
    "progressMessage",
    "Your progress tracking will become available as you complete study activities."
  );
}

// ==========================================
// SETTINGS AND HELP
// ==========================================

$("settingsBtn")?.addEventListener("click", () => {
  alert("Settings will be added in a future update.");
});

$("helpBtn")?.addEventListener("click", () => {
  alert("AskSpace helps you explore notes, ask doubts and practise with quizzes and flashcards.");
});

// ==========================================
// INITIAL STATE
// ==========================================

if (!auth.currentUser) {
  $("welcomePage")?.classList.remove("hidden");
  document.querySelector(".app-shell")?.classList.add("hidden");
}

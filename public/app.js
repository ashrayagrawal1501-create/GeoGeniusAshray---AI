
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

// ==========================================
// FIREBASE CONFIGURATION
// ==========================================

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
let chats = JSON.parse(localStorage.getItem("askspace-chats-v1") || "[]");
let activeChat = null;

// ==========================================
// GENERAL HELPERS
// ==========================================

function showMessage(message) {
  alert(message);
}

function showWelcomeMessage(message) {
  if ($("welcomeMessage")) {
    $("welcomeMessage").textContent = message;
  }
}

// ==========================================
// WELCOME PAGE
// ==========================================

$("showLoginBtn")?.addEventListener("click", () => {
  $("signupFields")?.classList.add("hidden");
  $("loginFields")?.classList.remove("hidden");
  $("showLoginBtn")?.classList.add("hidden");
  $("showSignupBtn")?.classList.remove("hidden");
  showWelcomeMessage("");
});

$("showSignupBtn")?.addEventListener("click", () => {
  $("loginFields")?.classList.add("hidden");
  $("signupFields")?.classList.remove("hidden");
  $("showSignupBtn")?.classList.add("hidden");
  $("showLoginBtn")?.classList.remove("hidden");
  showWelcomeMessage("");
});

// EMAIL SIGNUP

$("signupBtn")?.addEventListener("click", async () => {
  const first = $("firstName")?.value.trim();
  const last = $("lastName")?.value.trim();
  const email = $("signupEmail")?.value.trim();
  const password = $("signupPassword")?.value;

  if (!first || !last || !email || !password) {
    showWelcomeMessage("Please fill in all fields.");
    return;
  }

  if (password.length < 6) {
    showWelcomeMessage("Password must have at least 6 characters.");
    return;
  }

  try {
    const result = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    await updateProfile(result.user, {
      displayName: `${first} ${last}`
    });

    showWelcomeMessage("Account created successfully!");
  } catch (error) {
    showWelcomeMessage(error.message);
  }
});

// EMAIL LOGIN

$("loginBtn")?.addEventListener("click", async () => {
  const email = $("loginEmail")?.value.trim();
  const password = $("loginPassword")?.value;

  if (!email || !password) {
    showWelcomeMessage("Enter your email and password.");
    return;
  }

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    showWelcomeMessage(error.message);
  }
});

// GOOGLE LOGIN

async function googleLogin() {
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    showWelcomeMessage(error.message);
  }
}

$("welcomeGoogleBtn")?.addEventListener("click", googleLogin);

$("signInBtn")?.addEventListener("click", googleLogin);

// ==========================================
// PAGE NAVIGATION
// ==========================================

const pageNames = {
  dashboard: "Dashboard",
  notes: "Study Notes",
  doubts: "Ask Doubts",
  quizzes: "Quizzes",
  flashcards: "Flashcards",
  progress: "My Progress",
  admin: "Admin Dashboard"
};

function openPage(page) {
  if (!currentUser) return;

  if (page === "admin" && currentUser.email !== ADMIN_EMAIL) {
    showMessage("Admin access only.");
    return;
  }

  document.querySelectorAll(".page-content").forEach(element => {
    element.classList.add("hidden");
  });

  const target = $(page + "Page");

  if (target) {
    target.classList.remove("hidden");
  }

  document.querySelectorAll("[data-page]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  if ($("pageTitle")) {
    $("pageTitle").textContent = pageNames[page] || "AskSpace";
  }

  const isDoubts = page === "doubts";

  $("chatView")?.classList.toggle("hidden", !isDoubts);
  $("composerWrap")?.classList.toggle("hidden", !isDoubts);

  if (page === "notes") loadNotes();
  if (page === "progress") updateProgress();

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
  $("mobileScrim")?.classList.add("show");
});

function closeSidebar() {
  $("sidebar")?.classList.remove("open");
  $("mobileScrim")?.classList.remove("show");
}

$("closeSidebarBtn")?.addEventListener("click", closeSidebar);
$("mobileScrim")?.addEventListener("click", closeSidebar);

// ==========================================
// ACCOUNT
// ==========================================

$("accountMenuBtn")?.addEventListener("click", () => {
  $("accountMenu")?.classList.toggle("hidden");
});

$("signOutBtn")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    $("accountMenu")?.classList.add("hidden");
  } catch (error) {
    showMessage("Could not sign out.");
  }
});

// ==========================================
// AUTHENTICATION STATE
// ==========================================

onAuthStateChanged(auth, async user => {
  currentUser = user;

  $("welcomePage")?.classList.toggle("hidden", !!user);
  document.querySelector(".app-shell")?.classList.toggle("hidden", !user);

  if (!user) {
    activeChat = null;
    return;
  }

  if ($("accountName")) {
    $("accountName").textContent =
      user.displayName || "Student";
  }

  if ($("accountEmail")) {
    $("accountEmail").textContent =
      user.email || "";
  }

  if ($("accountAvatar")) {
    $("accountAvatar").textContent =
      user.displayName?.charAt(0)?.toUpperCase() || "S";
  }

  $("signInBtn")?.classList.add("hidden");
  $("signOutBtn")?.classList.remove("hidden");

  $("adminNavBtn")?.classList.toggle(
    "hidden",
    user.email !== ADMIN_EMAIL
  );

  await loadNotes();
  renderHistory();
  openPage("dashboard");
});

// ==========================================
// STUDY NOTES
// ==========================================

async function loadNotes() {
  if (!$("notesGrid")) return;

  $("notesGrid").innerHTML =
    '<div class="empty-state">Loading notes...</div>';

  try {
    const snapshot = await getDocs(collection(db, "notes"));

    notes = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    renderNotes();
  } catch (error) {
    $("notesGrid").innerHTML =
      '<div class="empty-state">Could not load notes. Please try again.</div>';
  }
}

function renderNotes() {
  const grid = $("notesGrid");
  if (!grid) return;

  const grade = $("gradeFilter")?.value || "";
  const subject = $("subjectFilter")?.value || "";

  const filtered = notes.filter(note =>
    (!grade || note.grade === grade) &&
    (!subject || note.subject === subject)
  );

  grid.innerHTML = "";

  if (!filtered.length) {
    grid.innerHTML =
      '<div class="empty-state">No notes available yet.</div>';
    return;
  }

  filtered.forEach(note => {
    const card = document.createElement("div");
    card.className = "note-card";

    const title = document.createElement("h3");
    title.textContent = note.title || "Untitled note";

    const details = document.createElement("p");
    details.textContent =
      `${note.grade || ""} • ${note.subject || ""} • ${note.chapter || ""}`;

    const link = document.createElement("a");
    link.href = note.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open Notes →";

    card.append(title, details, link);

    if (currentUser?.email === ADMIN_EMAIL) {
      const remove = document.createElement("button");
      remove.className = "secondary-btn";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => removeNote(note.id));
      card.append(remove);
    }

    grid.append(card);
  });
}

$("gradeFilter")?.addEventListener("change", renderNotes);
$("subjectFilter")?.addEventListener("change", renderNotes);

// ADD NOTES

$("noteForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (currentUser?.email !== ADMIN_EMAIL) {
    showMessage("Administrator access required.");
    return;
  }

  const title = $("noteTitle").value.trim();
  const grade = $("noteGrade").value;
  const subject = $("noteSubject").value;
  const chapter = $("noteChapter").value.trim();
  const url = $("noteUrl").value.trim();

  if (!title || !grade || !subject || !chapter || !url) {
    showMessage("Please complete all fields.");
    return;
  }

  if (!url.startsWith("/notes/") && !url.startsWith("https://")) {
    showMessage("Enter a valid notes URL.");
    return;
  }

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

    if ($("adminMessage")) {
      $("adminMessage").textContent = "Notes added successfully!";
    }

    await loadNotes();
  } catch (error) {
    showMessage("Could not add notes. Check Firestore permissions.");
  }
});

// DELETE NOTES

async function removeNote(id) {
  if (currentUser?.email !== ADMIN_EMAIL) return;

  if (!confirm("Are you sure you want to delete this note?")) return;

  try {
    await deleteDoc(doc(db, "notes", id));
    await loadNotes();
  } catch (error) {
    showMessage("Could not delete note.");
  }
}

// ==========================================
// AI DOUBTS AND CHAT HISTORY
// ==========================================

function saveChats() {
  localStorage.setItem(
    "askspace-chats-v1",
    JSON.stringify(chats)
  );
}

function createChat() {
  activeChat = {
    id: Date.now(),
    title: "New Doubt",
    messages: []
  };

  chats.unshift(activeChat);

  saveChats();
  renderMessages();
  renderHistory();
  openPage("doubts");
}

$("newChatBtn")?.addEventListener("click", createChat);

function renderMessages() {
  const area = $("chatMessages");
  if (!area) return;

  area.innerHTML = "";

  if (!activeChat) return;

  activeChat.messages.forEach(message => {
    const bubble = document.createElement("div");

    bubble.className =
      "message " +
      (message.role === "user" ? "user" : "assistant");

    bubble.textContent = message.content;
    area.append(bubble);
  });

  area.scrollTop = area.scrollHeight;
}

function renderHistory() {
  const area = $("chatHistory");
  if (!area) return;

  area.innerHTML = "";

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

// AI REQUEST

async function askAI() {
  const formData = new FormData();

  const messages = activeChat.messages.map(message => ({
    role: message.role,
    content: message.content
  }));

  formData.append("messages", JSON.stringify(messages));

  const response = await fetch("/api/chat", {
    method: "POST",
    body: formData
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "AI request failed.");
  }

  return result.answer ||
    result.response ||
    result.message ||
    "No answer received.";
}

// SEND MESSAGE

$("chatForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const input = $("messageInput");
  const sendButton = $("sendBtn");
  const message = input?.value.trim();

  if (!message) return;

  if (!activeChat) {
    activeChat = {
      id: Date.now(),
      title: message.slice(0, 35),
      messages: []
    };

    chats.unshift(activeChat);
  }

  if (activeChat.messages.length === 0) {
    activeChat.title = message.slice(0, 35);
  }

  activeChat.messages.push({
    role: "user",
    content: message
  });

  input.value = "";

  renderMessages();
  saveChats();

  if (sendButton) sendButton.disabled = true;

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
    loading.textContent =
      "Something went wrong. Please try again.";
  } finally {
    if (sendButton) sendButton.disabled = false;
  }
});

// ==========================================
// FILE ATTACHMENT DISPLAY
// ==========================================

$("attachBtn")?.addEventListener("click", () => {
  $("fileInput")?.click();
});

$("fileInput")?.addEventListener("change", event => {
  const file = event.target.files[0];

  if ($("fileName")) {
    $("fileName").textContent = file ? file.name : "";
  }
});

// ==========================================
// QUIZZES AND FLASHCARDS
// ==========================================

async function generateMaterial(type) {
  const area = type === "quiz"
    ? $("quizArea")
    : $("flashcardArea");

  if (!area) return;

  area.innerHTML = "";

  const heading = document.createElement("h3");
  heading.textContent =
    type === "quiz" ? "Create a Quiz" : "Create Flashcards";

  const input = document.createElement("input");
  input.placeholder = "Enter a subject or chapter";

  const button = document.createElement("button");
  button.className = "primary-btn";
  button.textContent = "Generate";

  const output = document.createElement("div");
  output.className = "study-output";

  button.addEventListener("click", async () => {
    const topic = input.value.trim();

    if (!topic) {
      showMessage("Enter a topic first.");
      return;
    }

    output.textContent = "Creating your study material...";
    button.disabled = true;

    try {
      const prompt = type === "quiz"
        ? `Create a 5-question school-level multiple-choice quiz about ${topic}. Give four options per question and an answer key at the end.`
        : `Create 10 useful question-and-answer flashcards about ${topic}. Clearly separate each card.`;

      const formData = new FormData();

      formData.append("messages", JSON.stringify([
        { role: "user", content: prompt }
      ]));

      const response = await fetch("/api/chat", {
        method: "POST",
        body: formData
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error("Generation failed.");
      }

      output.textContent =
        result.answer || result.response || "No content generated.";
    } catch (error) {
      output.textContent =
        "Could not generate material. Please try again.";
    } finally {
      button.disabled = false;
    }
  });

  area.append(heading, input, button, output);
}

$("createQuizBtn")?.addEventListener("click", () => {
  generateMaterial("quiz");
});

$("createFlashcardsBtn")?.addEventListener("click", () => {
  generateMaterial("flashcards");
});

// ==========================================
// PROGRESS
// ==========================================

function updateProgress() {
  if ($("completedNotes")) {
    $("completedNotes").textContent = "0";
  }

  if ($("quizCount")) {
    $("quizCount").textContent = "0";
  }

  if ($("averageScore")) {
    $("averageScore").textContent = "—";
  }

  if ($("progressMessage")) {
    $("progressMessage").textContent =
      "Your learning journey starts here. Keep studying!";
  }
}

// ==========================================
// SETTINGS AND HELP
// ==========================================

$("settingsBtn")?.addEventListener("click", () => {
  showMessage("Settings will be available in a future update.");
});

$("helpBtn")?.addEventListener("click", () => {
  showMessage(
    "Welcome to AskSpace! Explore notes, ask doubts and create study materials."
  );
});

// ==========================================
// INITIAL STARTUP
// ==========================================

if (auth.currentUser) {
  $("welcomePage")?.classList.add("hidden");
  document.querySelector(".app-shell")?.classList.remove("hidden");
} else {
  $("welcomePage")?.classList.remove("hidden");
  document.querySelector(".app-shell")?.classList.add("hidden");
}

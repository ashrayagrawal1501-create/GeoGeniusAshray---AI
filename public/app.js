import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail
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
let announcements = [];
let activeChat = null;
let chats = [];
let activeClassId = null;

try {
  chats = JSON.parse(localStorage.getItem("askspace-chats-v1") || "[]");
  if (!Array.isArray(chats)) chats = [];
} catch {
  chats = [];
}

const pageNames = {
  classes: "My Classes",
  classStream: "Class Stream",
  dashboard: "Dashboard",
  notes: "Notes Library",
  doubts: "Ask Doubts",
  quizzes: "Quizzes",
  flashcards: "Flashcards",
  progress: "My Progress",
  admin: "Admin Centre"
};

const classInfo = {
  "8c": { name: "Grade 8C", teacher: "Class Teacher", year: "2026–27" },
  "7c": { name: "Grade 7C", teacher: "Class Teacher", year: "2025–26" }
};

// HELPERS

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = String(value ?? "");
}

function showWelcomeMessage(message) {
  setText("welcomeMessage", message);
}

function isAdmin() {
  return currentUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

function saveChats() {
  localStorage.setItem("askspace-chats-v1", JSON.stringify(chats));
}

function friendlyError(error) {
  const code = error?.code || "";
  const messages = {
    "auth/email-already-in-use": "An account already exists with this email. Please log in.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/weak-password": "Choose a stronger password with at least 6 characters.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/user-not-found": "No account was found with this email.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/popup-closed-by-user": "The Google sign-in window was closed.",
    "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups and try again.",
    "auth/unauthorized-domain": "This website domain is not authorised in Firebase Authentication.",
    "auth/too-many-requests": "Too many attempts. Please wait a little and try again.",
    "permission-denied": "You do not have permission to do that. Check your Firestore rules."
  };
  return messages[code] || error?.message || "Something went wrong. Please try again.";
}

function safeHtml(html) {
  const parsed = new DOMParser().parseFromString(String(html || ""), "text/html");
  parsed.querySelectorAll("script,style,iframe,object,embed,form").forEach(el => el.remove());
  parsed.body.querySelectorAll("*").forEach(el => {
    [...el.attributes].forEach(attr => {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();
      if (name.startsWith("on") || ((name === "href" || name === "src") && value.startsWith("javascript:"))) {
        el.removeAttribute(attr.name);
      }
    });
  });
  return parsed.body.innerHTML;
}

function closeSidebar() {
  $("sidebar")?.classList.remove("open");
  $("mobileScrim")?.classList.remove("show");
  $("mobileScrim")?.classList.add("hidden");
}

// SIGNUP / LOGIN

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
  const password = $("signupPassword")?.value || "";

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
    const result = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(result.user, { displayName: `${first} ${last}` });
    showWelcomeMessage("Your account has been created!");
  } catch (error) {
    showWelcomeMessage(friendlyError(error));
  } finally {
    button.disabled = false;
    button.innerHTML = 'Create account <span>→</span>';
  }
});

$("loginBtn")?.addEventListener("click", async () => {
  const email = $("loginEmail")?.value.trim();
  const password = $("loginPassword")?.value || "";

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
    showWelcomeMessage(friendlyError(error));
  } finally {
    button.disabled = false;
    button.innerHTML = 'Log in <span>→</span>';
  }
});

$("forgotPasswordBtn")?.addEventListener("click", async () => {
  const email = $("loginEmail")?.value.trim();

  if (!email) {
    showWelcomeMessage("Enter your email in the email field first.");
    $("loginEmail")?.focus();
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    showWelcomeMessage("Password reset email sent. Check your inbox.");
  } catch (error) {
    showWelcomeMessage(friendlyError(error));
  }
});

async function googleLogin() {
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    showWelcomeMessage(friendlyError(error));
  }
}

$("welcomeGoogleBtn")?.addEventListener("click", googleLogin);

// AUTHENTICATION

onAuthStateChanged(auth, async user => {
  currentUser = user;

  $("welcomePage")?.classList.toggle("hidden", !!user);
  document.querySelector(".app-shell")?.classList.toggle("hidden", !user);

  if (!user) {
    activeChat = null;
    activeClassId = null;
    return;
  }

  setText("accountName", user.displayName || "Student");
  setText("accountEmail", user.email || "");

  const avatar = $("accountAvatar");

  if (avatar) {
    avatar.textContent =
      (user.displayName || user.email || "S").charAt(0).toUpperCase();
  }

  $("adminNavBtn")?.classList.toggle("hidden", !isAdmin());
  $("adminFeatureCard")?.classList.toggle("hidden", !isAdmin());
  $("signOutBtn")?.classList.remove("hidden");

  await Promise.all([loadNotes(), loadAnnouncements()]);
  renderHistory();
  openPage("classes");
});

$("accountMenuBtn")?.addEventListener("click", () => {
  $("accountMenu")?.classList.toggle("hidden");
});

$("signOutBtn")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    $("accountMenu")?.classList.add("hidden");
  } catch (error) {
    alert(friendlyError(error));
  }
});

// NAVIGATION

function openPage(page) {
  if (!currentUser) return;
  if (page === "admin" && !isAdmin()) return;

  document.querySelectorAll(".page-content").forEach(element => {
    element.classList.add("hidden");
  });

  $(page + "Page")?.classList.remove("hidden");

  document.querySelectorAll(".nav-btn[data-page]").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  setText("pageTitle", pageNames[page] || "AskSpace");

  $("composerWrap")?.classList.toggle("hidden", page !== "doubts");

  if (page === "notes") renderNotes();
  if (page === "doubts") renderMessages();
  if (page === "progress") updateProgress();
  if (page === "classes") loadAnnouncements();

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

// SIDEBAR

$("openSidebarBtn")?.addEventListener("click", () => {
  $("sidebar")?.classList.add("open");
  $("mobileScrim")?.classList.remove("hidden");
  $("mobileScrim")?.classList.add("show");
});

$("closeSidebarBtn")?.addEventListener("click", closeSidebar);
$("mobileScrim")?.addEventListener("click", closeSidebar);
// CLASSES AND CLASS ANNOUNCEMENTS

function openClass(classId) {
  if (!currentUser) return;

  activeClassId = classId;

  const info = classInfo[classId] || {
    name: `Class ${String(classId).toUpperCase()}`,
    teacher: "Class Teacher",
    year: ""
  };

  setText("currentClassName", info.name);
  setText("currentClassTeacher", info.teacher);
  setText(
    "classStreamBanner",
    info.year ? `${info.name} · ${info.year}` : info.name
  );

  $("newAnnouncementBtn")?.classList.toggle("hidden", !isAdmin());

  openPage("classStream");
  renderAnnouncements();
}

document.querySelectorAll("[data-open-class], [data-class-id]").forEach(card => {
  card.addEventListener("click", event => {
    if (event.target.closest("button, a")) return;

    const id = card.dataset.openClass || card.dataset.classId;
    if (id) openClass(id);
  });
});

$("backToClassesBtn")?.addEventListener("click", () => {
  openPage("classes");
});

async function loadAnnouncements() {
  if (!currentUser) return;

  try {
    const snapshot = await getDocs(collection(db, "announcements"));

    announcements = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    announcements.sort((a, b) => {
      const aTime = a.createdAt?.toMillis?.() || 0;
      const bTime = b.createdAt?.toMillis?.() || 0;
      return bTime - aTime;
    });

    if (activeClassId) renderAnnouncements();

  } catch (error) {
    const list = $("announcementsList");

    if (list) {
      list.textContent =
        `Could not load announcements: ${friendlyError(error)}`;
    }
  }
}

function renderAnnouncements() {
  const list = $("announcementsList");
  if (!list) return;

  list.innerHTML = "";

  const visible = announcements.filter(item =>
    !item.classId || item.classId === activeClassId
  );

  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No announcements yet.";
    list.append(empty);
    return;
  }

  visible.forEach(item => {
    const card = document.createElement("article");
    card.className = "announcement-card";

    const heading = document.createElement("h3");
    heading.textContent = item.title || "Class announcement";

    const meta = document.createElement("p");
    meta.className = "announcement-meta";

    const date = item.createdAt?.toDate
      ? item.createdAt.toDate().toLocaleString()
      : "Recently posted";

    meta.textContent =
      `${item.authorName || "AskSpace Admin"} · ${date}`;

    const body = document.createElement("div");
    body.className = "announcement-text";
    body.innerHTML = safeHtml(item.body || "");

    card.append(heading, meta, body);

    if (item.linkUrl) {
      const link = document.createElement("a");
      link.href = item.linkUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = item.linkLabel || "Open link →";
      card.append(link);
    }

    if (isAdmin()) {
      const remove = document.createElement("button");
      remove.className = "secondary-btn";
      remove.textContent = "Delete announcement";

      remove.addEventListener("click", async () => {
        if (!confirm("Delete this announcement?")) return;

        try {
          await deleteDoc(doc(db, "announcements", item.id));

          announcements = announcements.filter(
            entry => entry.id !== item.id
          );

          renderAnnouncements();

        } catch (error) {
          alert(friendlyError(error));
        }
      });

      card.append(remove);
    }

    list.append(card);
  });
}

// ANNOUNCEMENT COMPOSER

function openAnnouncementModal() {
  if (!isAdmin() || !activeClassId) return;

  $("announcementModal")?.classList.remove("hidden");

  setText("announcementModalTitle", "Create announcement");

  $("announcementTarget")?.replaceChildren();

  const option = document.createElement("option");
  option.value = activeClassId;
  option.textContent =
    classInfo[activeClassId]?.name || activeClassId;

  $("announcementTarget")?.append(option);

  if ($("announcementText")) {
    $("announcementText").innerHTML = "";
  }

  if ($("announcementFile")) {
    $("announcementFile").value = "";
  }

  if ($("announcementAttachmentList")) {
    $("announcementAttachmentList").textContent = "";
  }

  setText("announcementMessage", "");
}

function closeAnnouncementModal() {
  $("announcementModal")?.classList.add("hidden");
}

$("newAnnouncementBtn")?.addEventListener(
  "click",
  openAnnouncementModal
);

$("closeAnnouncementBtn")?.addEventListener(
  "click",
  closeAnnouncementModal
);

$("cancelAnnouncementBtn")?.addEventListener(
  "click",
  closeAnnouncementModal
);

document.querySelectorAll("[data-format]").forEach(button => {
  button.addEventListener("click", () => {
    $("announcementText")?.focus();

    document.execCommand(
      button.dataset.format,
      false,
      null
    );
  });
});

$("announcementLinkBtn")?.addEventListener("click", () => {
  const url = prompt("Paste the full HTTPS link:");
  if (!url) return;

  if (!/^https:\/\//i.test(url)) {
    setText(
      "announcementMessage",
      "Please use a link beginning with https://"
    );
    return;
  }

  const label =
    prompt("What should the link say?", "Open resource") ||
    "Open resource";

  $("announcementText")?.focus();

  document.execCommand(
    "insertHTML",
    false,
    `<a href="${url.replace(/"/g, "&quot;")}" target="_blank" rel="noopener noreferrer">${label.replace(/[<>&"]/g, "")}</a>`
  );
});

$("announcementFile")?.addEventListener("change", event => {
  const files = [...(event.target.files || [])];

  setText(
    "announcementAttachmentList",
    files.length
      ? `Selected: ${files.map(file => file.name).join(", ")}. File uploads are not enabled yet; add a hosted link in the announcement text.`
      : ""
  );
});

$("announcementForm")?.addEventListener(
  "submit",
  async event => {
    event.preventDefault();

    if (!isAdmin()) {
      setText(
        "announcementMessage",
        "Administrator access required."
      );
      return;
    }

    const classId =
      $("announcementTarget")?.value || activeClassId;

    const body =
      $("announcementText")?.innerHTML.trim() || "";

    const plainText =
      $("announcementText")?.innerText.trim() || "";

    if (!plainText) {
      setText(
        "announcementMessage",
        "Write your announcement first."
      );
      return;
    }

    const button = $("postAnnouncementBtn");

    if (button) {
      button.disabled = true;
      button.textContent = "Posting...";
    }

    try {
      await addDoc(collection(db, "announcements"), {
        classId,
        title: classInfo[classId]?.name
          ? `${classInfo[classId].name} announcement`
          : "Class announcement",
        body: safeHtml(body),
        authorName:
          // ADMIN: ADD NOTES

$("noteForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!isAdmin()) {
    alert("Administrator access required.");
    return;
  }

  const title = $("noteTitle")?.value.trim();
  const grade = $("noteGrade")?.value;
  const subject = $("noteSubject")?.value.trim();
  const chapter = $("noteChapter")?.value.trim();
  const url = $("noteUrl")?.value.trim();

  if (!title || !grade || !subject || !chapter || !url) {
    setText("adminMessage", "Please complete all fields.");
    return;
  }

  if (
    !url.startsWith("/notes/") &&
    !/^https:\/\//i.test(url)
  ) {
    setText(
      "adminMessage",
      "Use a /notes/ path or a valid HTTPS URL."
    );
    return;
  }

  const button = $("noteForm").querySelector(
    'button[type="submit"]'
  );

  if (button) button.disabled = true;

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
    setText(
      "adminMessage",
      `Could not save the note: ${friendlyError(error)}`
    );

  } finally {
    if (button) button.disabled = false;
  }
});

async function removeNote(id) {
  if (!isAdmin()) return;

  if (!confirm("Delete this note from the library?")) return;

  try {
    await deleteDoc(doc(db, "notes", id));
    await loadNotes();

  } catch (error) {
    alert(friendlyError(error));
  }
}

// DOUBT CHAT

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
    empty.textContent =
      "Your recent doubts will appear here.";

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

  (activeChat.messages || []).forEach(message => {
    const bubble = document.createElement("div");

    bubble.className =
      "message " +
      (message.role === "user" ? "user" : "assistant");

    bubble.textContent = message.content;
    area.append(bubble);
  });

  area.scrollTop = area.scrollHeight;
}

async function askAI() {
  const response = await fetch("/api/chat", {
    method: "POST",

    headers: {
      "Content-Type": "application/json"
    },

    body: JSON.stringify({
      messages: activeChat.messages.map(message => ({
        role: message.role,
        content: message.content
      }))
    })
  });

  const raw = await response.text();

  let result;

  try {
    result = JSON.parse(raw);
  } catch {
    throw new Error(
      "The server returned an unreadable response. Check that the latest server is running."
    );
  }

  if (!response.ok) {
    throw new Error(result.error || "The AI request failed.");
  }

  return (
    result.answer ||
    result.response ||
    result.message ||
    "I couldn't generate an answer. Please try again."
  );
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

  if (button) button.disabled = true;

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
    loading.textContent =
      `Something went wrong: ${friendlyError(error)}`;

  } finally {
    if (button) button.disabled = false;
    input?.focus();
  }
});

// FILE PICKER DISPLAY

$("attachBtn")?.addEventListener("click", () => {
  $("fileInput")?.click();
});

$("fileInput")?.addEventListener("change", event => {
  const file = event.target.files?.[0];

  if ($("fileName")) {
    $("fileName").textContent =
      file ? `Selected: ${file.name}` : "";

    $("fileName").classList.toggle("hidden", !file);
  }
});
      // QUIZ GENERATOR

$("createQuizBtn")?.addEventListener("click", async () => {
  const area = $("quizArea");

  if (!area) return;

  area.textContent = "Creating your quiz...";

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{
          role: "user",
          content:
            "Create a short 5-question multiple-choice quiz for Grade 8 students about general school subjects. Return the questions, four options each, and the correct answer."
        }]
      })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Quiz generation failed.");
    }

    area.textContent =
      result.answer ||
      result.response ||
      result.message ||
      "No quiz was generated.";

  } catch (error) {
    area.textContent = friendlyError(error);
  }
});

// FLASHCARD GENERATOR

$("createFlashcardsBtn")?.addEventListener("click", async () => {
  const area = $("flashcardArea");

  if (!area) return;

  area.textContent = "Creating flashcards...";

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{
          role: "user",
          content:
            "Create 5 useful Grade 8 study flashcards. Show each as a question followed by its answer."
        }]
      })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Flashcard generation failed.");
    }

    area.textContent =
      result.answer ||
      result.response ||
      result.message ||
      "No flashcards were generated.";

  } catch (error) {
    area.textContent = friendlyError(error);
  }
});

// PROGRESS TRACKER

async function updateProgress() {
  const completed = localStorage.getItem("askspaceCompleted") || "0";
  const quizCountValue = localStorage.getItem("askspaceQuizCount") || "0";
  const average = localStorage.getItem("askspaceAverage") || "0";

  setText("completedNotes", completed);
  setText("quizCount", quizCountValue);
  setText("averageScore", `${average}%`);

  setText(
    "progressMessage",
    "Keep learning! Your progress will grow as you complete more activities."
  );
}

// SETTINGS AND HELP

$("helpBtn")?.addEventListener("click", () => {
  alert(
    "AskSpace Help\n\nOpen Classes to view announcements.\nOpen Notes to study.\nUse Ask Doubts to ask questions.\nUse Quizzes and Flashcards to practise."
  );
});

$("logoutBtn")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    alert(friendlyError(error));
  }
});

// INITIAL SETUP

renderHistory();
updateProgress();

if ($("welcomePage")) {
  $("welcomePage").classList.remove("hidden");
}

if ($("appShell")) {
  $("appShell").classList.add("hidden");
}
          currentUser.displayName ||
          currentUser.email ||
          "AskSpace Admin",
        authorEmail: currentUser.email,
        createdAt: serverTimestamp()
      });

      await loadAnnouncements();
      closeAnnouncementModal();
      renderAnnouncements();

    } catch (error) {
      setText(
        "announcementMessage",
        friendlyError(error)
      );

    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = "Post";
      }
    }
  }
);

// NOTES LIBRARY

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
    $("notesGrid").textContent =
      `Unable to load notes: ${friendlyError(error)}`;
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
      '<div class="empty-state">No notes found for these filters.</div>';
    return;
  }

  filtered.forEach(note => {
    const card = document.createElement("article");
    card.className = "note-card";

    const title = document.createElement("h3");
    title.textContent = note.title || "Untitled note";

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

      remove.addEventListener("click", () => {
        removeNote(note.id);
      });

      card.append(remove);
    }

    grid.append(card);
  });
}

$("gradeFilter")?.addEventListener("change", renderNotes);
$("subjectFilter")?.addEventListener("change", renderNotes);

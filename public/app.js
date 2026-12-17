import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore, collection, getDocs, addDoc, deleteDoc, doc, serverTimestamp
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
let currentGrade = localStorage.getItem("askspace-grade") || "";
let notes = [];
let announcements = [];
let activeChat = null;
let chats = [];

try {
  const saved = JSON.parse(localStorage.getItem("askspace-chats-v1") || "[]");
  chats = Array.isArray(saved) ? saved : [];
} catch { chats = []; }

const pageNames = {
  classes: "Choose Grade", dashboard: "Dashboard", notes: "Notes Library",
  doubts: "Ask Doubts", quizzes: "Quizzes", flashcards: "Flashcards",
  progress: "My Progress", admin: "Admin Centre"
};

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = String(value ?? "");
}
function showWelcomeMessage(message) { setText("welcomeMessage", message); }
function isAdmin() {
  return (currentUser?.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();
}
function saveChats() {
  try { localStorage.setItem("askspace-chats-v1", JSON.stringify(chats)); } catch {}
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
function availableGrade(grade) {
  return /^Grade (?:[1-9]|1[0-2])$/.test(String(grade || ""));
}

// Grades 1–5 use the primary learning dashboard.
function isKidsGrade() {
  return ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5"].includes(currentGrade);
}

function requireGrade() {
  if (!availableGrade(currentGrade)) {
    openPage("classes");
    return false;
  }
  return true;
}
function updateGradeLabels() {
  setText("selectedGradeChip", `✦ ${currentGrade} workspace`);
  setText("dashboardGradeText", `Your ${currentGrade} learning journey starts here.`);
  setText("notesGradeText", `Showing study notes for ${currentGrade}.`);
  if ($("gradeFilter")) {
    $("gradeFilter").value = currentGrade;
    [...$("gradeFilter").options].forEach(option => {
      option.disabled = false;
    });
  }
  setText("topbarGrade", `${currentGrade} learning space`);
  setText("kidsGradeText", `Welcome to ${currentGrade}! Pick an activity and have fun learning.`);
}
function selectGrade(grade) {
  if (!availableGrade(grade)) return;

  const board = $("schoolBoard")?.value;
  if (!board) {
    alert("Please choose your school board first.");
    $("schoolBoard")?.focus();
    return;
  }

  currentGrade = grade;
  localStorage.setItem("askspace-grade", grade);
  localStorage.setItem("askspace-board", board);
  updateGradeLabels();
  openPage("dashboard");
  renderAnnouncements();
}

// WELCOME / AUTH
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
  if (!first || !last || !email || !password) return showWelcomeMessage("Please complete all fields.");
  if (password.length < 6) return showWelcomeMessage("Your password must have at least 6 characters.");
  const button = $("signupBtn");
  button.disabled = true;
  button.textContent = "Creating account...";
  try {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(result.user, { displayName: `${first} ${last}` });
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
  if (!email || !password) return showWelcomeMessage("Enter your email and password.");
  const button = $("loginBtn");
  button.disabled = true;
  button.textContent = "Logging in...";
  try { await signInWithEmailAndPassword(auth, email, password); }
  catch (error) { showWelcomeMessage(friendlyError(error)); }
  finally {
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
  } catch (error) { showWelcomeMessage(friendlyError(error)); }
});
$("welcomeGoogleBtn")?.addEventListener("click", async () => {
  try { await signInWithPopup(auth, provider); }
  catch (error) { showWelcomeMessage(friendlyError(error)); }
});

// AUTH STATE
onAuthStateChanged(auth, async user => {
  currentUser = user;
  $("welcomePage")?.classList.toggle("hidden", !!user);
  $("gradePage")?.classList.toggle("hidden", !user);
  $("appShell")?.classList.add("hidden");

  if (!user) {
    activeChat = null;
    return;
  }

  setText("accountName", user.displayName || "Student");
  setText("accountEmail", user.email || "");
  if ($("accountAvatar")) {
    $("accountAvatar").textContent = (user.displayName || user.email || "S").charAt(0).toUpperCase();
  }

  $("adminNavBtn")?.classList.toggle("hidden", !isAdmin());
  $("adminFeatureCard")?.classList.toggle("hidden", !isAdmin());
  $("newAnnouncementBtn")?.classList.toggle("hidden", !isAdmin() || !currentGrade);

  await Promise.all([loadNotes(), loadAnnouncements()]);
  renderHistory();

  currentGrade = localStorage.getItem("askspace-grade") || "";
  const savedBoard = localStorage.getItem("askspace-board") || "";
  if ($("schoolBoard") && savedBoard) $("schoolBoard").value = savedBoard;

  if (availableGrade(currentGrade)) {
    updateGradeLabels();
    openPage("dashboard");
  } else {
    openPage("classes");
  }
});

$("accountMenuBtn")?.addEventListener("click", () => $("accountMenu")?.classList.toggle("hidden"));
$("signOutBtn")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    $("accountMenu")?.classList.add("hidden");
  } catch (error) { alert(friendlyError(error)); }
});
$("brandHome")?.addEventListener("click", event => {
  event.preventDefault();
  openPage("classes");
});

// PAGE ROUTING
function openPage(page) {
  if (!currentUser) return;

  if (page === "classes") {
    $("gradePage")?.classList.remove("hidden");
    $("appShell")?.classList.add("hidden");
    setText("pageTitle", "Choose Grade");
    closeSidebar();
    return;
  }

  $("gradePage")?.classList.add("hidden");
  $("appShell")?.classList.remove("hidden");

  if (page === "admin" && !isAdmin()) return;
  if (["dashboard", "notes", "doubts", "quizzes", "flashcards", "progress"].includes(page) && !requireGrade()) return;

  document.querySelectorAll(".page-content").forEach(el => el.classList.add("hidden"));

  const visiblePage = page === "dashboard" && isKidsGrade() ? "kidsPage" : page + "Page";
  $(visiblePage)?.classList.remove("hidden");

  document.querySelectorAll(".nav-btn[data-page]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.page === page);
  });

  setText("pageTitle", pageNames[page] || "AskSpace");
  $("composerWrap")?.classList.toggle("hidden", page !== "doubts");

  if (page === "notes") renderNotes();
  if (page === "doubts") renderMessages();
  if (page === "progress") updateProgress();

  if (page === "dashboard") {
    updateGradeLabels();
    if (isKidsGrade()) updateKidRewards();
    $("newAnnouncementBtn")?.classList.toggle("hidden", !isAdmin());
    renderAnnouncements();
  }

  if (page === "admin") {
    renderAdminLists();
  }

  closeSidebar();
}

document.querySelectorAll(".nav-btn[data-page]").forEach(button => {
  button.addEventListener("click", () => openPage(button.dataset.page));
});
document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => openPage(button.dataset.go));
});
document.querySelectorAll("[data-grade]").forEach(card => {
  card.addEventListener("click", () => selectGrade(card.dataset.grade));
});
$("changeGradeBtn")?.addEventListener("click", () => openPage("classes"));
$("gradeSignOutBtn")?.addEventListener("click", async () => {
  try { await signOut(auth); }
  catch (error) { alert(friendlyError(error)); }
});
$("openSidebarBtn")?.addEventListener("click", () => {
  $("sidebar")?.classList.add("open");
  $("mobileScrim")?.classList.remove("hidden");
  $("mobileScrim")?.classList.add("show");
});
$("closeSidebarBtn")?.addEventListener("click", closeSidebar);
$("mobileScrim")?.addEventListener("click", closeSidebar);

// NOTES
async function loadNotes() {
  if ($("notesGrid")) $("notesGrid").textContent = "Loading your study notes...";
  try {
    const snapshot = await getDocs(collection(db, "notes"));
    notes = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderNotes();
    renderAdminLists();
  } catch (error) {
    if ($("notesGrid")) $("notesGrid").textContent = `Unable to load notes: ${friendlyError(error)}`;
  }
}
function renderNotes() {
  const grid = $("notesGrid");
  if (!grid) return;

  if (!currentGrade) {
    grid.textContent = "Choose a grade first.";
    return;
  }

  const selectedSubject = $("subjectFilter")?.value || "";
  const filtered = notes.filter(note =>
    note.grade === currentGrade && (!selectedSubject || note.subject === selectedSubject)
  );

  grid.innerHTML = "";
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = `No notes have been added for ${currentGrade} yet.`;
    grid.append(empty);
    return;
  }

  filtered.forEach(note => {
    const card = document.createElement("article");
    card.className = "note-card";

    const title = document.createElement("h3");
    title.textContent = note.title || "Untitled note";

    const details = document.createElement("p");
    details.textContent = [note.subject, note.chapter].filter(Boolean).join(" · ");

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
$("subjectFilter")?.addEventListener("change", renderNotes);

async function removeNote(id) {
  if (!isAdmin() || !confirm("Delete this note from the library?")) return;
  try {
    await deleteDoc(doc(db, "notes", id));
    await loadNotes();
  } catch (error) { alert(friendlyError(error)); }
}

$("noteForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!isAdmin()) return alert("Administrator access required.");

  const title = $("noteTitle")?.value.trim();
  const grade = $("noteGrade")?.value;
  const subject = $("noteSubject")?.value.trim();
  const chapter = $("noteChapter")?.value.trim();
  const url = $("noteUrl")?.value.trim();

  if (!title || !grade || !subject || !chapter || !url) {
    setText("adminMessage", "Please complete all fields.");
    return;
  }

  if (!availableGrade(grade)) {
    setText("adminMessage", "Please choose a grade from Grade 1 to Grade 12.");
    return;
  }

  if (!url.startsWith("/notes/") && !/^https:\/\//i.test(url)) {
    setText("adminMessage", "Use a /notes/ path or a valid HTTPS URL.");
    return;
  }

  const button = $("noteForm").querySelector('button[type="submit"]');
  if (button) button.disabled = true;

  try {
    await addDoc(collection(db, "notes"), {
      title, grade, subject, chapter, url,
      createdBy: currentUser.email,
      createdAt: serverTimestamp()
    });

    $("noteForm").reset();
    setText("adminMessage", "Note added successfully!");
    await loadNotes();
  } catch (error) {
    setText("adminMessage", `Could not save the note: ${friendlyError(error)}`);
  } finally {
    if (button) button.disabled = false;
  }
});

// GRADE ANNOUNCEMENTS
async function loadAnnouncements() {
  if (!currentUser) return;

  try {
    const snapshot = await getDocs(collection(db, "announcements"));
    announcements = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    announcements.sort((a, b) =>
      (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
    );
    renderAnnouncements();
    renderAdminLists();
  } catch (error) {
    const list = $("announcementsList");
    if (list) list.textContent = `Could not load announcements: ${friendlyError(error)}`;
  }
}

function renderAnnouncements() {
  const list = $("announcementsList");
  if (!list) return;

  list.innerHTML = "";
  if (!currentGrade) {
    list.textContent = "Choose a grade to view announcements.";
    return;
  }

  const visible = announcements.filter(item =>
    item.grade === currentGrade || item.grade === "All Grades"
  );

  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = `No announcements for ${currentGrade} yet.`;
    list.append(empty);
    return;
  }

  visible.forEach(item => {
    const card = document.createElement("article");
    card.className = "announcement-card";

    const heading = document.createElement("h3");
    heading.textContent = item.title || `${currentGrade} announcement`;

    const meta = document.createElement("p");
    meta.className = "announcement-meta";
    meta.textContent = `${item.authorName || "AskSpace Admin"} · ${
      item.createdAt?.toDate ? item.createdAt.toDate().toLocaleString() : "Recently posted"
    }`;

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
          announcements = announcements.filter(entry => entry.id !== item.id);
          renderAnnouncements();
          renderAdminLists();
        } catch (error) { alert(friendlyError(error)); }
      });
      card.append(remove);
    }

    list.append(card);
  });
}

function renderAdminLists() {
  const notesList = $("adminNotesList");
  if (notesList) {
    notesList.innerHTML = "";
    if (!notes.length) {
      notesList.innerHTML = '<div class="empty-state">No notes have been uploaded yet.</div>';
    } else {
      notes.forEach(note => {
        const row = document.createElement("div");
        row.className = "admin-note-row";

        const info = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = note.title || "Untitled note";
        const detail = document.createElement("small");
        detail.textContent = `${note.grade || ""} · ${note.subject || ""} · ${note.chapter || ""}`;
        info.append(title, detail);

        const remove = document.createElement("button");
        remove.textContent = "Delete";
        remove.addEventListener("click", () => removeNote(note.id));

        row.append(info, remove);
        notesList.append(row);
      });
    }
  }

  const announcementsList = $("adminAnnouncementsList");
  if (announcementsList) {
    announcementsList.innerHTML = "";
    if (!announcements.length) {
      announcementsList.innerHTML = '<div class="empty-state">No announcements have been posted yet.</div>';
    } else {
      announcements.forEach(item => {
        const row = document.createElement("div");
        row.className = "admin-note-row";

        const info = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = item.title || "Announcement";
        const detail = document.createElement("small");
        detail.textContent = item.grade || "All Grades";
        info.append(title, detail);

        const remove = document.createElement("button");
        remove.textContent = "Delete";
        remove.addEventListener("click", async () => {
          if (!isAdmin() || !confirm("Delete this announcement?")) return;
          try {
            await deleteDoc(doc(db, "announcements", item.id));
            announcements = announcements.filter(entry => entry.id !== item.id);
            renderAnnouncements();
            renderAdminLists();
          } catch (error) { alert(friendlyError(error)); }
        });

        row.append(info, remove);
        announcementsList.append(row);
      });
    }
  }
}

function openAnnouncementModal() {
  if (!isAdmin() || !currentGrade) return;

  $("announcementModal")?.classList.remove("hidden");
  setText("announcementTarget", `Announcement for ${currentGrade}`);

  if ($("announcementTitle")) $("announcementTitle").value = "";
  if ($("announcementText")) $("announcementText").innerHTML = "";
  if ($("announcementFile")) $("announcementFile").value = "";

  setText("announcementAttachmentList", "");
  setText("announcementMessage", "");
}
function closeAnnouncementModal() {
  $("announcementModal")?.classList.add("hidden");
}

$("newAnnouncementBtn")?.addEventListener("click", openAnnouncementModal);
$("adminNewAnnouncementBtn")?.addEventListener("click", openAnnouncementModal);
$("closeAnnouncementBtn")?.addEventListener("click", closeAnnouncementModal);
$("cancelAnnouncementBtn")?.addEventListener("click", closeAnnouncementModal);

document.querySelectorAll("[data-format]").forEach(button => {
  button.addEventListener("click", () => {
    $("announcementText")?.focus();
    document.execCommand(button.dataset.format, false, null);
  });
});

$("announcementLinkBtn")?.addEventListener("click", () => {
  const url = prompt("Paste the full HTTPS link:");
  if (!url) return;

  if (!/^https:\/\//i.test(url)) {
    setText("announcementMessage", "Please use a link beginning with https://");
    return;
  }

  const label = (prompt("What should the link say?", "Open resource") || "Open resource")
    .replace(/[<>&"]/g, "");

  $("announcementText")?.focus();
  document.execCommand(
    "insertHTML",
    false,
    `<a href="${url.replace(/"/g, "&quot;")}" target="_blank" rel="noopener noreferrer">${label}</a>`
  );
});

$("announcementFile")?.addEventListener("change", event => {
  const files = [...(event.target.files || [])];
  setText(
    "announcementAttachmentList",
    files.length
      ? `Selected: ${files.map(file => file.name).join(", ")}. File uploads are not enabled yet; add a hosted link instead.`
      : ""
  );
});

$("announcementForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!isAdmin() || !currentGrade) {
    return setText("announcementMessage", "Administrator access required.");
  }

  const editor = $("announcementText");
  const body = safeHtml(editor?.innerHTML || "");
  const plain = editor?.innerText?.trim() || "";
  const title = $("announcementTitle")?.value.trim() || `${currentGrade} announcement`;

  if (!plain) return setText("announcementMessage", "Write your announcement first.");

  const button = $("postAnnouncementBtn");
  button.disabled = true;
  button.textContent = "Posting...";

  try {
    await addDoc(collection(db, "announcements"), {
      grade: currentGrade,
      title,
      body,
      authorName: currentUser.displayName || currentUser.email || "AskSpace Admin",
      authorEmail: currentUser.email,
      createdAt: serverTimestamp()
    });

    await loadAnnouncements();
    closeAnnouncementModal();
  } catch (error) {
    setText("announcementMessage", friendlyError(error));
  } finally {
    button.disabled = false;
    button.textContent = "Publish";
  }
});

// DOUBT CHAT
function createChat() {
  activeChat = { id: Date.now(), title: "New Doubt", messages: [], grade: currentGrade };
  chats.unshift(activeChat);
  saveChats();
  renderHistory();
  renderMessages();
  openPage("doubts");
  $("messageInput")?.focus();
}
$("newChatBtn")?.addEventListener("click", createChat);

function renderHistory() {
  const area = $("chatHistory");
  if (!area) return;

  area.innerHTML = "";
  const relevant = chats.filter(chat => !chat.grade || chat.grade === currentGrade);

  if (!relevant.length) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = "Your recent doubts will appear here.";
    area.append(empty);
    return;
  }

  relevant.forEach(chat => {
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
    bubble.className = `message ${message.role === "user" ? "user" : "assistant"}`;

    const safe = String(message.content || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    bubble.innerHTML = safe
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\n/g, "<br>");

    area.append(bubble);
  });

  area.scrollTop = area.scrollHeight;
}
async function askAI() {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: activeChat.messages.map(message => ({
        role: message.role,
        content: message.content
      }))
    })
  });

  const raw = await response.text();
  let result;

  try { result = JSON.parse(raw); }
  catch {
    throw new Error("The server returned an unreadable response. Check the server deployment.");
  }

  if (!response.ok) throw new Error(result.error || "The AI request failed.");
  return result.answer || result.response || result.message || "I couldn't generate an answer. Please try again.";
}

$("chatForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const input = $("messageInput");
  const button = $("sendBtn");
  const message = input?.value.trim();

  if (!message || !currentUser || !requireGrade()) return;

  if (!activeChat || activeChat.grade !== currentGrade) {
    activeChat = { id: Date.now(), title: message.slice(0, 35), messages: [], grade: currentGrade };
    chats.unshift(activeChat);
  }

  if (!activeChat.messages.length) activeChat.title = message.slice(0, 35);

  activeChat.messages.push({
    role: "user",
    content: `(${currentGrade} level) ${message}`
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

    activeChat.messages.push({ role: "assistant", content: answer });
    saveChats();
    renderMessages();
    renderHistory();
  } catch (error) {
    loading.textContent = `Something went wrong: ${friendlyError(error)}`;
  } finally {
    if (button) button.disabled = false;
    input?.focus();
  }
});

// FILE PICKER
$("attachBtn")?.addEventListener("click", () => $("fileInput")?.click());
$("fileInput")?.addEventListener("change", event => {
  const file = event.target.files?.[0];

  if ($("fileName")) {
    $("fileName").textContent = file
      ? `Selected: ${file.name}. File analysis is not enabled yet.`
      : "";

    $("fileName").classList.toggle("hidden", !file);
  }
});

// QUIZZES AND FLASHCARDS
function gradeStudyContext() {
  const gradeNotes = notes.filter(note => note.grade === currentGrade);

  if (!gradeNotes.length) {
    return `There are currently no uploaded notes for ${currentGrade}. Create general ${currentGrade} level school content.`;
  }

  return gradeNotes
    .map(note => `${note.subject}: ${note.title} (${note.chapter})`)
    .join("\n");
}

function showQuiz(data, area) {
  if (!data || !Array.isArray(data.questions)) {
    throw new Error("The quiz format was incomplete. Please generate it again.");
  }

  const form = document.createElement("form");
  form.className = "quiz-form";

  data.questions.forEach((q, index) => {
    const card = document.createElement("section");
    card.className = "quiz-question";

    const heading = document.createElement("h3");
    heading.textContent = `${index + 1}. ${q.question || "Question"}`;
    card.append(heading);

    (q.options || []).forEach((option, optionIndex) => {
      const label = document.createElement("label");
      label.className = "quiz-option";

      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = `question-${index}`;
      radio.value = String(optionIndex);
      radio.required = true;

      const text = document.createElement("span");
      text.textContent = option;

      label.append(radio, text);
      card.append(label);
    });

    form.append(card);
  });

  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "button primary";
  submit.textContent = "Check my answers";
  form.append(submit);

  const result = document.createElement("div");
  result.className = "quiz-result";

  form.addEventListener("submit", event => {
    event.preventDefault();

    let score = 0;

    data.questions.forEach((q, index) => {
      const chosen = form.querySelector(`input[name="question-${index}"]:checked`);
      const correct = Number(q.answerIndex);
      const card = form.children[index];

      card.classList.remove("correct", "incorrect");

      if (chosen && Number(chosen.value) === correct) {
        score++;
        card.classList.add("correct");
      } else {
        card.classList.add("incorrect");
      }

      let explain = card.querySelector(".quiz-explanation");
      if (!explain) {
        explain = document.createElement("p");
        explain.className = "quiz-explanation";
        card.append(explain);
      }

      explain.textContent =
        `Correct answer: ${(q.options || [])[correct] || "See your notes"}${q.explanation ? ` — ${q.explanation}` : ""}`;
    });

    result.textContent = `You scored ${score} out of ${data.questions.length}.`;

    const count = Number(localStorage.getItem("askspaceQuizCount") || 0) + 1;
    localStorage.setItem("askspaceQuizCount", String(count));

    const prior = Number(localStorage.getItem("askspaceQuizTotal") || 0);
    const priorCount = Number(localStorage.getItem("askspaceQuizAttempts") || 0);

    const average = Math.round(
      (prior + score / data.questions.length * 100) / (priorCount + 1)
    );

    localStorage.setItem("askspaceQuizTotal", String(prior + score / data.questions.length * 100));
    localStorage.setItem("askspaceQuizAttempts", String(priorCount + 1));
    localStorage.setItem("askspaceAverage", String(average));

    updateProgress();

    submit.disabled = true;
    form.querySelectorAll("input").forEach(input => input.disabled = true);
  });

  area.replaceChildren(form, result);
}

async function generateStudySet(kind) {
  if (!requireGrade()) return;

  const isQuiz = kind === "quiz";
  const area = $(isQuiz ? "quizArea" : "flashcardArea");
  const button = $(isQuiz ? "createQuizBtn" : "createFlashcardsBtn");

  if (!area) return;

  area.textContent = isQuiz ? "Preparing your quiz..." : "Preparing your flashcards...";
  if (button) {
    button.disabled = true;
    button.textContent = "Preparing...";
  }

  const topic = (isQuiz ? $("quizTopic")?.value : $("flashcardTopic")?.value) || "the uploaded study topics";
  const subject = $("quizSubject")?.value || "Any subject";
  const count = Number($(isQuiz ? "quizLength" : "flashcardLength")?.value || (isQuiz ? 5 : 8));
  const context = gradeStudyContext();

  const instruction = isQuiz
    ? `Create exactly ${count} multiple-choice questions for ${currentGrade}, subject ${subject}, topic ${topic}. Use this note metadata only as topic guidance: ${context}. Return ONLY valid JSON, no markdown, with schema {"questions":[{"question":"...","options":["A","B","C","D"],"answerIndex":0,"explanation":"short explanation"}]}. answerIndex must be 0-3. Make questions accurate, age-appropriate and varied.`
    : `Create ${count} concise question-answer flashcards for ${currentGrade}, topic ${topic}. Use these uploaded note titles and chapters as topic guidance: ${context}. Return ONLY valid JSON with schema {"cards":[{"front":"question or term","back":"clear answer"}]}.`;

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: instruction }] })
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Generation failed.");

    const answer = result.answer || result.response || result.message || "";
    const cleaned = answer.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
    const data = JSON.parse(cleaned);

    if (isQuiz) {
      showQuiz(data, area);
    } else {
      if (!Array.isArray(data.cards)) {
        throw new Error("The flashcard format was incomplete. Please try again.");
      }

      area.innerHTML = "";
      const grid = document.createElement("div");
      grid.className = "flashcard-grid";

      data.cards.forEach(item => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "flashcard";

        const front = document.createElement("span");
        front.className = "flashcard-front";
        front.textContent = item.front || "Review";

        const back = document.createElement("span");
        back.className = "flashcard-back";
        back.textContent = item.back || "";

        const hint = document.createElement("small");
        hint.textContent = "Click to reveal answer";

        card.append(front, back, hint);

        card.addEventListener("click", () => {
          card.classList.toggle("revealed");
          hint.textContent = card.classList.contains("revealed")
            ? "Click to see question"
            : "Click to reveal answer";
        });

        grid.append(card);
      });

      area.append(grid);
    }
  } catch (error) {
    area.textContent = error instanceof SyntaxError
      ? "AskSpace returned an unexpected format. Please try again."
      : friendlyError(error);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = isQuiz ? "Generate quiz →" : "Create flashcards →";
    }
  }
}

$("createQuizBtn")?.addEventListener("click", () => generateStudySet("quiz"));
$("createFlashcardsBtn")?.addEventListener("click", () => generateStudySet("flashcards"));

// KIDS LEARNING ACTIVITIES
const kidPanel = () => $("kidsActivityPanel");

function kidXpKey() {
  return `askspace:${currentUser?.uid || "guest"}:${currentGrade}:xp`;
}

function updateKidRewards() {
  const xp = Number(localStorage.getItem(kidXpKey()) || 0);
  const level = Math.floor(xp / 100) + 1;
  const within = xp % 100;

  setText("kidsXp", xp);
  setText("kidsLevel", `Level ${level} Explorer`);
  setText("kidsXpHint", `${100 - within} XP to reach Level ${level + 1}. Keep exploring!`);

  const fill = $("kidsXpFill");
  if (fill) fill.style.width = `${within}%`;
}

function awardKidXp(points = 10, button) {
  if (button?.dataset.rewarded === "yes") return;
  if (button) {
    button.dataset.rewarded = "yes";
    button.disabled = true;
  }

  const xp = Number(localStorage.getItem(kidXpKey()) || 0) + points;
  localStorage.setItem(kidXpKey(), String(xp));
  updateKidRewards();
}

function showKidPanel(title, content) {
  const panel = kidPanel();
  if (!panel) return;

  panel.classList.remove("hidden");
  panel.innerHTML = `
    <div class="kids-panel-top">
      <h2>${title}</h2>
      <button class="kids-close" type="button" data-kid-close>Close ✕</button>
    </div>
    ${content}
  `;

  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function kidPlayMenu() {
  showKidPanel("Choose a mini adventure", `
    <p>Pick an activity to begin. You can try as many times as you like!</p>
    <div class="kids-options">
      <button data-kid-action="letters">🔤 Alphabet fun</button>
      <button data-kid-action="numbers">🔢 Number game</button>
      <button data-kid-action="trace">✍️ Trace a letter</button>
      <button data-kid-action="colour">🎨 Colour studio</button>
      <button data-kid-action="quiz">🧠 Quick quiz</button>
    </div>
  `);
}

function kidLetters() {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const words = [
    "Apple", "Ball", "Cat", "Dog", "Elephant", "Fish", "Grapes",
    "House", "Ice cream", "Juice", "Kite", "Lion", "Moon", "Nest",
    "Orange", "Parrot", "Queen", "Rabbit", "Sun", "Tree", "Umbrella",
    "Van", "Whale", "Xylophone", "Yak", "Zebra"
  ];

  showKidPanel("Alphabet fun", `
    <p>Tap a letter to hear its name and see an example word.</p>
    <div class="kids-options">
      ${letters.map((letter, index) =>
        `<button data-letter="${letter}" data-word="${words[index]}">${letter}</button>`
      ).join("")}
    </div>
    <div id="letterResult" class="kids-question">
      <div class="kids-big-letter">A</div>
      <p>A is for Apple 🍎</p>
    </div>
  `);
}

function kidTrace() {
  showKidPanel("Trace & write", `
    <p>Choose a letter, then trace over the pale guide with your finger or mouse.</p>
    <div class="kids-action-row">
      <select id="traceLetter" aria-label="Choose letter">
        ${"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map(letter => `<option>${letter}</option>`).join("")}
      </select>
      <button class="kids-pill" data-kid-clear>Clear</button>
    </div>
    <canvas id="traceCanvas" class="kids-canvas" width="900" height="360" aria-label="Letter tracing canvas"></canvas>
    <p>Tip: Start at the top and follow the letter shape.</p>
  `);

  setupKidCanvas("traceCanvas", true);
}

function kidColour() {
  showKidPanel("Colour studio", `
    <p>Choose a colour and draw your own picture on the canvas.</p>
    <div class="kids-colours">
      ${["#ef476f", "#ff9f1c", "#ffd166", "#06d6a0", "#118ab2", "#4361ee", "#9b5de5", "#222222"]
        .map(color => `<button style="background:${color}" data-brush="${color}" aria-label="Choose colour"></button>`)
        .join("")}
    </div>
    <div class="kids-action-row">
      <button class="kids-pill" data-kid-clear>Clear canvas</button>
      <button class="kids-pill" data-kid-save>Download artwork</button>
    </div>
    <canvas id="colourCanvas" class="kids-canvas" width="900" height="360" aria-label="Colouring canvas"></canvas>
  `);

  setupKidCanvas("colourCanvas", false);
}

let kidBrush = "#ef476f";

function setupKidCanvas(id, guide) {
  const canvas = $(id);
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  let drawing = false;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = guide ? 12 : 15;
  ctx.strokeStyle = kidBrush;

  if (guide) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = "bold 245px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e2eaf5";
    ctx.fillText($("traceLetter")?.value || "A", 450, 190);
  }

  const pos = event => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height
    };
  };

  canvas.addEventListener("pointerdown", event => {
    drawing = true;
    canvas.setPointerCapture(event.pointerId);
    const point = pos(event);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
  });

  canvas.addEventListener("pointermove", event => {
    if (!drawing) return;
    const point = pos(event);
    ctx.lineTo(point.x, point.y);
    ctx.strokeStyle = guide ? "#397ce5" : kidBrush;
    ctx.stroke();
  });

  canvas.addEventListener("pointerup", () => drawing = false);
  canvas.addEventListener("pointercancel", () => drawing = false);

  canvas._reset = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (guide) {
      ctx.font = "bold 245px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#e2eaf5";
      ctx.fillText($("traceLetter")?.value || "A", 450, 190);
    }
  };
}

const stories = [
  {
    title: "The Kind Little Seed",
    text: "A tiny seed rested in the soil. The rain gave it water and the sun gave it warmth. Slowly, a green shoot appeared. The seed grew into a plant and shared its flowers with the garden. The little seed learned that small things can grow when we care for them.",
    q: "What helped the seed grow?",
    opts: ["Water and sunlight", "A toy car", "A loud song"],
    a: 0
  },
  {
    title: "Milo Shares His Toys",
    text: "Milo had a bright red ball. When his friend Tara came to play, Milo shared the ball. They took turns, laughed and invented a new game. Both friends had more fun together. Milo discovered that sharing can make playtime happier.",
    q: "What did Milo learn?",
    opts: ["Sharing can be kind", "Never play outside", "Keep every toy hidden"],
    a: 0
  },
  {
    title: "The Curious Little Star",
    text: "A little star wondered how the moon shone. Each night it watched the sky and asked questions. It learned that the moon reflects light from the sun. The star was happy because curiosity helped it discover something new.",
    q: "What helped the star learn?",
    opts: ["Asking questions", "Going to sleep", "Closing its eyes"],
    a: 0
  }
];

function kidStories() {
  const story = stories[Math.floor(Math.random() * stories.length)];

  showKidPanel("Story time 📖", `
    <div class="kids-story-card">
      <h3>${story.title}</h3>
      <p>${story.text}</p>
      <div class="kids-action-row">
        <button class="kids-pill" data-kid-speak>🔊 Read story aloud</button>
        <button class="kids-pill" data-kid-stop>Stop audio</button>
      </div>
    </div>
    <h3>Story check!</h3>
    <p>${story.q}</p>
    <div class="kids-options">
      ${story.opts.map((option, index) =>
        `<button data-story-answer="${index}" data-correct="${story.a}">${option}</button>`
      ).join("")}
    </div>
    <p id="storyFeedback" class="kids-feedback"></p>
  `);
}

function kidRhyme() {
  const rhymes = [
    {
      t: "The Counting Train",
      v: "One little train goes down the track, Two bright wheels go clickety-clack. Three little birds fly up in the sky, Count with me as they go by!"
    },
    {
      t: "Hello, Sunny Day",
      v: "Hello, sun, hello, sky, Watch the fluffy clouds float by. Clap your hands and tap your feet, Learning makes the day so sweet!"
    }
  ];

  const rhyme = rhymes[Math.floor(Math.random() * rhymes.length)];

  showKidPanel("Rhymes & songs 🎵", `
    <div class="kids-story-card">
      <h3>${rhyme.t}</h3>
      <p>${rhyme.v}</p>
      <button class="kids-pill" data-rhyme-speak>🔊 Listen</button>
      <button class="kids-pill" data-kid-stop>Stop</button>
    </div>
    <p>These are original AskSpace rhymes. More audio and recorded songs can be added as we build the library.</p>
  `);
}

const quizBank = [
  { q: "How many sides does a triangle have?", o: ["2", "3", "4"], a: 1 },
  { q: "Which letter comes after B?", o: ["A", "C", "D"], a: 1 },
  { q: "What do plants need to grow?", o: ["Sunlight and water", "Shoes", "A television"], a: 0 },
  { q: "What is 5 + 3?", o: ["7", "8", "9"], a: 1 },
  { q: "Which animal says 'meow'?", o: ["Dog", "Cow", "Cat"], a: 2 }
];

function kidQuiz() {
  const question = quizBank[Math.floor(Math.random() * quizBank.length)];

  showKidPanel("Quick quiz 🧠", `
    <div class="kids-question">
      <strong>${question.q}</strong>
      <div class="kids-options">
        ${question.o.map((option, index) =>
          `<button data-kid-answer="${index}" data-correct="${question.a}">${option}</button>`
        ).join("")}
      </div>
      <p class="kids-feedback" id="kidQuizFeedback"></p>
    </div>
    <button class="kids-pill" data-kid-action="quiz">Next question →</button>
  `);
}

function kidNumbers() {
  const a = Math.floor(Math.random() * 9) + 1;
  const b = Math.floor(Math.random() * 9) + 1;
  const answer = a + b;

  showKidPanel("Number world 🔢", `
    <p>Count carefully and choose the answer.</p>
    <div class="kids-question">
      <h2 style="text-align:center;font-size:34px;color:#2876e8">${a} + ${b} = ?</h2>
      <div class="kids-options">
        ${[answer, answer + 1, Math.max(0, answer - 1)]
          .sort(() => Math.random() - .5)
          .map(number =>
            `<button data-kid-number="${number}" data-correct="${answer}">${number}</button>`
          ).join("")}
      </div>
      <p id="kidNumberFeedback" class="kids-feedback"></p>
    </div>
    <button class="kids-pill" data-kid-action="numbers">Try another →</button>
  `);
}

function speakText(text) {
  if (!("speechSynthesis" in window)) {
    alert("Audio reading is not supported in this browser.");
    return;
  }

  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = .88;
  utterance.pitch = 1.08;
  speechSynthesis.speak(utterance);
}

document.addEventListener("click", event => {
  const action = event.target.closest("[data-kid-action]")?.dataset.kidAction;

  if (action) {
    if (action === "play") kidPlayMenu();
    if (action === "letters") kidLetters();
    if (action === "trace") kidTrace();
    if (action === "colour") kidColour();
    if (action === "stories") kidStories();
    if (action === "rhymes") kidRhyme();
    if (action === "quiz") kidQuiz();
    if (action === "numbers") kidNumbers();
    return;
  }

  if (event.target.closest("[data-kid-close]")) {
    kidPanel()?.classList.add("hidden");
    return;
  }

  if (event.target.closest("[data-kid-clear]")) {
    const canvas = kidPanel()?.querySelector("canvas");
    canvas?._reset?.();
    return;
  }

  const brush = event.target.closest("[data-brush]");
  if (brush) {
    kidBrush = brush.dataset.brush;
    return;
  }

  const letter = event.target.closest("[data-letter]");
  if (letter) {
    const box = $("letterResult");

    if (box) {
      box.innerHTML = `
        <div class="kids-big-letter">${letter.dataset.letter}</div>
        <p>${letter.dataset.letter} is for ${letter.dataset.word} ✨</p>
      `;
    }

    speakText(`${letter.dataset.letter} is for ${letter.dataset.word}`);
    return;
  }

  const story = event.target.closest("[data-story-answer]");
  if (story) {
    const correct = story.dataset.storyAnswer === story.dataset.correct;

    setText(
      "storyFeedback",
      correct ? "Wonderful listening! +10 XP ⭐" : "Good try! Listen to the story once more."
    );

    if (correct) awardKidXp(10, story);
    return;
  }

  const answer = event.target.closest("[data-kid-answer]");
  if (answer) {
    const correct = answer.dataset.kidAnswer === answer.dataset.correct;

    setText(
      "kidQuizFeedback",
      correct ? "Correct! +10 XP. You're a star! 🌟" : "Nice try! Have another go."
    );

    if (correct) awardKidXp(10, answer);
    return;
  }

  const number = event.target.closest("[data-kid-number]");
  if (number) {
    const correct = number.dataset.kidNumber === number.dataset.correct;

    setText(
      "kidNumberFeedback",
      correct ? "You got it! +10 XP! 🎉" : "Almost! Count again and try."
    );

    if (correct) awardKidXp(10, number);
    return;
  }

  if (event.target.closest("[data-kid-speak]")) {
    const text = kidPanel()?.querySelector(".kids-story-card p")?.textContent;
    speakText(text || "");
    return;
  }

  if (event.target.closest("[data-rhyme-speak]")) {
    const text = kidPanel()?.querySelector(".kids-story-card p")?.textContent;
    speakText(text || "");
    return;
  }

  if (event.target.closest("[data-kid-stop]")) {
    window.speechSynthesis?.cancel();
    return;
  }

  if (event.target.closest("[data-kid-save]")) {
    const canvas = $("colourCanvas");

    if (canvas) {
      const link = document.createElement("a");
      link.download = "my-askspace-art.png";
      link.href = canvas.toDataURL("image/png");
      link.click();
    }
    return;
  }
});

document.addEventListener("change", event => {
  if (event.target.id === "traceLetter") {
    const canvas = $("traceCanvas");
    canvas?._reset?.();
  }
});

// PROGRESS / HELP
function updateProgress() {
  const prefix = currentGrade ? `askspace:${currentGrade}:` : "askspace:";

  setText("completedNotes", localStorage.getItem(prefix + "completed") || "0");
  setText("quizCount", localStorage.getItem("askspaceQuizCount") || "0");

  const average = localStorage.getItem("askspaceAverage");
  setText("averageScore", average ? `${average}%` : "—");
  setText("progressMessage", "Keep learning! Your progress will grow as you complete more activities.");
}

$("helpBtn")?.addEventListener("click", () => {
  alert(
    "AskSpace Help\n\n" +
    "1. Choose your grade.\n" +
    "2. Open Notes to study.\n" +
    "3. Use Ask Doubts to ask questions.\n" +
    "4. Use Quizzes and Flashcards to practise.\n" +
    "5. Only the administrator can add or delete notes and announcements."
  );
});

// Initial visual state. Firebase controls the actual signed-in state.
$("welcomePage")?.classList.remove("hidden");
$("appShell")?.classList.add("hidden");
renderHistory();
updateProgress();

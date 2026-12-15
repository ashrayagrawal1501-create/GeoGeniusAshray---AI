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
  return ["Grade 6", "Grade 7", "Grade 8"].includes(grade);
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
      if (option.value && option.value !== currentGrade) option.disabled = true;
    });
  }
  setText("topbarGrade", `${currentGrade} learning space`);
}
function selectGrade(grade) {
  if (!availableGrade(grade)) return;
  currentGrade = grade;
  localStorage.setItem("askspace-grade", grade);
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
  if ($("accountAvatar")) $("accountAvatar").textContent = (user.displayName || user.email || "S").charAt(0).toUpperCase();
  $("adminNavBtn")?.classList.toggle("hidden", !isAdmin());
  $("adminFeatureCard")?.classList.toggle("hidden", !isAdmin());
  $("newAnnouncementBtn")?.classList.toggle("hidden", !isAdmin() || !currentGrade);
  await Promise.all([loadNotes(), loadAnnouncements()]);
  renderHistory();
  currentGrade = "";
  localStorage.removeItem("askspace-grade");
  openPage("classes");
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
  $(page + "Page")?.classList.remove("hidden");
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
    $("newAnnouncementBtn")?.classList.toggle("hidden", !isAdmin());
    renderAnnouncements();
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
$("gradeSignOutBtn")?.addEventListener("click", async () => { try { await signOut(auth); } catch (error) { alert(friendlyError(error)); } });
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
    setText("adminMessage", "Notes can currently be added for Grades 6, 7 and 8 only.");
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
  } finally { if (button) button.disabled = false; }
});

// GRADE ANNOUNCEMENTS
async function loadAnnouncements() {
  if (!currentUser) return;
  try {
    const snapshot = await getDocs(collection(db, "announcements"));
    announcements = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    announcements.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    renderAnnouncements();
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
  const visible = announcements.filter(item => item.grade === currentGrade || item.grade === "All Grades");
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
    meta.textContent = `${item.authorName || "AskSpace Admin"} · ${item.createdAt?.toDate ? item.createdAt.toDate().toLocaleString() : "Recently posted"}`;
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
        } catch (error) { alert(friendlyError(error)); }
      });
      card.append(remove);
    }
    list.append(card);
  });
}
function openAnnouncementModal() {
  if (!isAdmin() || !currentGrade) return;
  $("announcementModal")?.classList.remove("hidden");
  setText("announcementTarget", `Announcement for ${currentGrade}`);
  if ($("announcementText")) $("announcementText").innerHTML = "";
  if ($("announcementFile")) $("announcementFile").value = "";
  setText("announcementAttachmentList", "");
  setText("announcementMessage", "");
}
function closeAnnouncementModal() { $("announcementModal")?.classList.add("hidden"); }
$("newAnnouncementBtn")?.addEventListener("click", openAnnouncementModal);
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
  const label = (prompt("What should the link say?", "Open resource") || "Open resource").replace(/[<>&"]/g, "");
  $("announcementText")?.focus();
  document.execCommand("insertHTML", false, `<a href="${url.replace(/"/g, "&quot;")}" target="_blank" rel="noopener noreferrer">${label}</a>`);
});
$("announcementFile")?.addEventListener("change", event => {
  const files = [...(event.target.files || [])];
  setText("announcementAttachmentList", files.length
    ? `Selected: ${files.map(file => file.name).join(", ")}. File uploads are not enabled yet; add a hosted link instead.`
    : "");
});
$("announcementForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!isAdmin() || !currentGrade) return setText("announcementMessage", "Administrator access required.");
  const editor = $("announcementText");
  const body = safeHtml(editor?.innerHTML || "");
  const plain = editor?.innerText?.trim() || "";
  if (!plain) return setText("announcementMessage", "Write your announcement first.");
  const button = $("postAnnouncementBtn");
  button.disabled = true;
  button.textContent = "Posting...";
  try {
    await addDoc(collection(db, "announcements"), {
      grade: currentGrade,
      title: `${currentGrade} announcement`,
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
    button.textContent = "Post";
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
    const safe = String(message.content || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    bubble.innerHTML = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\n/g, "<br>");
    area.append(bubble);
  });
  area.scrollTop = area.scrollHeight;
}
async function askAI() {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: activeChat.messages.map(message => ({ role: message.role, content: message.content }))
    })
  });
  const raw = await response.text();
  let result;
  try { result = JSON.parse(raw); }
  catch { throw new Error("The server returned an unreadable response. Check the server deployment."); }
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
  activeChat.messages.push({ role: "user", content: `(${currentGrade} level) ${message}` });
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

// FILE PICKER: selection display only; files are not uploaded to the AI yet.
$("attachBtn")?.addEventListener("click", () => $("fileInput")?.click());
$("fileInput")?.addEventListener("change", event => {
  const file = event.target.files?.[0];
  if ($("fileName")) {
    $("fileName").textContent = file ? `Selected: ${file.name}. File analysis is not enabled yet.` : "";
    $("fileName").classList.toggle("hidden", !file);
  }
});

// QUIZZES AND FLASHCARDS: use selected-grade note metadata as context.
function gradeStudyContext() {
  const gradeNotes = notes.filter(note => note.grade === currentGrade);
  if (!gradeNotes.length) return `There are currently no uploaded notes for ${currentGrade}. Create general ${currentGrade} level school content.`;
  return gradeNotes.map(note => `${note.subject}: ${note.title} (${note.chapter})`).join("\n");
}
function showQuiz(data, area) {
  if (!data || !Array.isArray(data.questions)) throw new Error("The quiz format was incomplete. Please generate it again.");
  let score = 0;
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
      radio.type = "radio"; radio.name = `question-${index}`; radio.value = String(optionIndex); radio.required = true;
      const text = document.createElement("span"); text.textContent = option;
      label.append(radio, text); card.append(label);
    });
    form.append(card);
  });
  const submit = document.createElement("button"); submit.type = "submit"; submit.className = "button primary"; submit.textContent = "Check my answers"; form.append(submit);
  const result = document.createElement("div"); result.className = "quiz-result";
  form.addEventListener("submit", event => {
    event.preventDefault(); score = 0;
    data.questions.forEach((q, index) => {
      const chosen = form.querySelector(`input[name="question-${index}"]:checked`);
      const correct = Number(q.answerIndex);
      const card = form.children[index];
      card.classList.remove("correct", "incorrect");
      if (chosen && Number(chosen.value) === correct) { score++; card.classList.add("correct"); }
      else { card.classList.add("incorrect"); }
      let explain = card.querySelector(".quiz-explanation");
      if (!explain) { explain = document.createElement("p"); explain.className = "quiz-explanation"; card.append(explain); }
      explain.textContent = `Correct answer: ${(q.options || [])[correct] || "See your notes"}${q.explanation ? ` — ${q.explanation}` : ""}`;
    });
    result.textContent = `You scored ${score} out of ${data.questions.length}.`;
    const count = Number(localStorage.getItem("askspaceQuizCount") || 0) + 1;
    localStorage.setItem("askspaceQuizCount", String(count));
    const prior = Number(localStorage.getItem("askspaceQuizTotal") || 0);
    const priorCount = Number(localStorage.getItem("askspaceQuizAttempts") || 0);
    const average = Math.round((prior + score / data.questions.length * 100) / (priorCount + 1));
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
  if (button) { button.disabled = true; button.textContent = "Preparing..."; }
  const topic = (isQuiz ? $("quizTopic")?.value : $("flashcardTopic")?.value) || "the uploaded study topics";
  const subject = $("quizSubject")?.value || "Any subject";
  const count = Number($(isQuiz ? "quizLength" : "flashcardLength")?.value || (isQuiz ? 5 : 8));
  const context = gradeStudyContext();
  const instruction = isQuiz
    ? `Create exactly ${count} multiple-choice questions for ${currentGrade}, subject ${subject}, topic ${topic}. Use this note metadata only as topic guidance: ${context}. Return ONLY valid JSON, no markdown, with schema {"questions":[{"question":"...","options":["A","B","C","D"],"answerIndex":0,"explanation":"short explanation"}]}. answerIndex must be 0-3. Make questions accurate, age-appropriate and varied.`
    : `Create ${count} concise question-answer flashcards for ${currentGrade}, topic ${topic}. Use these uploaded note titles and chapters as topic guidance: ${context}. Return ONLY valid JSON with schema {"cards":[{"front":"question or term","back":"clear answer"}]}.`;
  try {
    const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content: instruction }] }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Generation failed.");
    const answer = result.answer || result.response || result.message || "";
    const cleaned = answer.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
    const data = JSON.parse(cleaned);
    if (isQuiz) showQuiz(data, area);
    else {
      if (!Array.isArray(data.cards)) throw new Error("The flashcard format was incomplete. Please try again.");
      area.innerHTML = "";
      const grid = document.createElement("div"); grid.className = "flashcard-grid";
      data.cards.forEach(item => {
        const card = document.createElement("button"); card.type = "button"; card.className = "flashcard";
        const front = document.createElement("span"); front.className = "flashcard-front"; front.textContent = item.front || "Review";
        const back = document.createElement("span"); back.className = "flashcard-back"; back.textContent = item.back || "";
        const hint = document.createElement("small"); hint.textContent = "Click to reveal answer";
        card.append(front, back, hint); card.addEventListener("click", () => { card.classList.toggle("revealed"); hint.textContent = card.classList.contains("revealed") ? "Click to see question" : "Click to reveal answer"; }); grid.append(card);
      });
      area.append(grid);
    }
  } catch (error) {
    area.textContent = error instanceof SyntaxError ? "AskSpace returned an unexpected format. Please try again." : friendlyError(error);
  } finally {
    if (button) { button.disabled = false; button.textContent = isQuiz ? "Generate quiz →" : "Create flashcards →"; }
  }
}
$("createQuizBtn")?.addEventListener("click", () => generateStudySet("quiz"));
$("createFlashcardsBtn")?.addEventListener("click", () => generateStudySet("flashcards"));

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
  alert("AskSpace Help\n\n1. Choose your grade.\n2. Open Notes to study.\n3. Use Ask Doubts to ask questions.\n4. Use Quizzes and Flashcards to practise.\n5. Only the administrator can add or delete notes and announcements.");
});

// Initial visual state. Firebase controls the actual signed-in state.
$("welcomePage")?.classList.remove("hidden");
$("appShell")?.classList.add("hidden");
renderHistory();
updateProgress();

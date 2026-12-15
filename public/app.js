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

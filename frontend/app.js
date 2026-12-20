const configuredApiBase =
  typeof window.FARAZ_AI_API_BASE === "string"
    ? window.FARAZ_AI_API_BASE.trim().replace(/\/+$/, "")
    : "";
const isLocalStaticFrontend =
  ["localhost", "127.0.0.1"].includes(window.location.hostname)
  && window.location.port !== "8000";
const API_BASE =
  configuredApiBase ||
  (isLocalStaticFrontend
    ? "http://127.0.0.1:8000"
    : window.location.origin);
const messagesElement = document.querySelector("#messages");
const historyElement = document.querySelector("#chat-history");
const form = document.querySelector("#chat-form");
const textarea = document.querySelector("#question");
const sendButton = document.querySelector("#send-button");
const charCount = document.querySelector("#char-count");
const topbarCurrent = document.querySelector("#topbar-current");
const sidebar = document.querySelector("#sidebar");
const backdrop = document.querySelector("#sidebar-backdrop");
const chatModeButton = document.querySelector("#chat-mode");
const matchModeButton = document.querySelector("#match-mode");
const composerHint = document.querySelector("#composer-hint-text");
const questionLabel = document.querySelector("#question-label");
const sampleJdButton = document.querySelector("#sample-jd");
const stopButton = document.querySelector("#stop-button");
const searchInput = document.querySelector("#history-search");
const themeToggle = document.querySelector("#theme-toggle");
const jumpLatestButton = document.querySelector("#jump-latest");
const CHAT_IDS_STORAGE_KEY = "faraz-ai-chat-ids";
const CHAT_NAMES_STORAGE_KEY = "faraz-ai-chat-names";
const THEME_STORAGE_KEY = "faraz-ai-theme";
const SAMPLE_JOB_DESCRIPTION = `Backend Developer Intern

We are looking for an early-career backend developer to help build reliable web APIs and data-driven applications.

Responsibilities:
- Build and maintain REST APIs using Python and a web framework.
- Work with relational databases such as PostgreSQL.
- Collaborate using Git and write tests for backend features.
- Explore integrations with LLM APIs and external services.

Requirements:
- Familiarity with Python, Django or FastAPI, SQL, and REST API concepts.
- Understanding of data structures, OOP, and software engineering fundamentals.
- Clear communication and willingness to learn.`;

const iconPaths = {
  sparkle: '<path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2Z"/>',
  code: '<path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-10-2 12"/>',
  briefcase: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m-13 5h18m-11 0v2h4v-2"/>',
  project: '<path d="M4 5h6v6H4zM14 5h6v6h-6zM9 14h6v6H9z"/><path d="M10 8h4m-7 3v3m10-3v3"/>',
  file: '<path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5m-9 5h5m-5 4h5"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  github: '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 6v-3.9a3.4 3.4 0 0 0-.9-2.7c3-.3 6.1-1.5 6.1-6.7a5.2 5.2 0 0 0-1.4-3.6 4.8 4.8 0 0 0-.1-3.6S17.5 1.2 15 3a13.2 13.2 0 0 0-7 0C5.5 1.2 4.3 1.5 4.3 1.5a4.8 4.8 0 0 0-.1 3.6A5.2 5.2 0 0 0 2.8 8.7c0 5.2 3.1 6.4 6.1 6.7A3.4 3.4 0 0 0 8 18.1V22"/>',
  linkedin: '<path d="M5 9v10m0-14v.1M9 19v-6a4 4 0 0 1 8 0v6m0 0v-6a4 4 0 0 0-8 0"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
  rename: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18m-2 0-1 14H6L5 6m4 0V4h6v2m-5 4v6m4-6v6"/>'
};

const suggestions = [
  {
    title: "Give me a quick introduction",
    description: "Summarize Faraz's background and strengths.",
    question: "Can you give me a brief introduction to Faraz?",
    icon: "sparkle"
  },
  {
    title: "Explore technical skills",
    description: "See the skills and tools listed on the resume.",
    question: "What technical skills does Faraz have?",
    icon: "code"
  },
  {
    title: "Talk about experience",
    description: "Review roles, responsibilities, and experience.",
    question: "Tell me about Faraz's work experience.",
    icon: "briefcase"
  },
  {
    title: "Ask about projects",
    description: "Learn about projects included in the resume.",
    question: "Which projects has Faraz worked on?",
    icon: "project"
  }
];

let chats = [createChat()];
let activeChatId = chats[0].id;
let isSending = false;
let isJobMatchMode = false;
let hasInteracted = false;
let requestController = null;
let isFollowingLatest = true;
let searchQuery = "";
let chatNames = {};
let openHistoryMenuId = null;

function makeIcon(name, className = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.setAttribute("class", className);
  svg.innerHTML = iconPaths[name] || iconPaths.sparkle;
  return svg;
}

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : JSON.parse(stored);
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep the current chat usable if browser storage is disabled or full.
  }
}

function setTheme(theme) {
  if (theme === "light" || theme === "dark") {
    document.documentElement.dataset.theme = theme;
    writeStorage(THEME_STORAGE_KEY, theme);
  } else {
    delete document.documentElement.dataset.theme;
  }
  const dark = document.documentElement.dataset.theme === "dark"
    || (!document.documentElement.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
  themeToggle.setAttribute("aria-label", `Switch to ${dark ? "light" : "dark"} theme`);
  themeToggle.title = `Switch to ${dark ? "light" : "dark"} theme`;
}

function applySavedTheme() {
  const theme = readStorage(THEME_STORAGE_KEY, null);
  setTheme(theme === "light" || theme === "dark" ? theme : null);
}

function createChat() {
  return {
    id: crypto.randomUUID(),
    title: "New conversation",
    messages: [],
    updatedAt: new Date().toISOString()
  };
}

function activeChat() {
  return chats.find((chat) => chat.id === activeChatId);
}

function persistChatIds() {
  writeStorage(CHAT_IDS_STORAGE_KEY, chats.slice(-25).map((chat) => chat.id));
}

function chatTitle(chat) {
  return chatNames[chat.id] || chat.title;
}

function historyGroup(timestamp) {
  const date = new Date(timestamp || Date.now());
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
  if (sameDay(date, today)) return "Today";
  if (sameDay(date, yesterday)) return "Yesterday";
  return "Earlier";
}

function persistChatNames() {
  writeStorage(CHAT_NAMES_STORAGE_KEY, chatNames);
}

function closeHistoryMenus() {
  openHistoryMenuId = null;
}

function renderHistory() {
  historyElement.replaceChildren();

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredChats = [...chats].reverse().filter((chat) => (
    !normalizedQuery || chatTitle(chat).toLowerCase().includes(normalizedQuery)
  ));
  const groups = ["Today", "Yesterday", "Earlier"];
  let visibleCount = 0;

  for (const groupName of groups) {
    const groupChats = filteredChats.filter((chat) => historyGroup(chat.updatedAt) === groupName);
    if (!groupChats.length) continue;
    const group = document.createElement("section");
    group.className = "history-group";
    const heading = document.createElement("h2");
    heading.className = "history-group-title";
    heading.textContent = groupName;
    group.append(heading);

    for (const chat of groupChats) {
      visibleCount += 1;
      const entry = document.createElement("div");
      entry.className = "history-entry";
      const item = document.createElement("button");
      item.className = `history-item${chat.id === activeChatId ? " active" : ""}`;
      item.type = "button";
      item.textContent = chatTitle(chat);
      item.title = chatTitle(chat);
      item.addEventListener("click", () => {
        hasInteracted = true;
        activeChatId = chat.id;
        closeHistoryMenus();
        render();
        closeSidebar();
      });
      entry.append(item);

      const menuButton = document.createElement("button");
      menuButton.className = "history-menu-button";
      menuButton.type = "button";
      menuButton.setAttribute("aria-label", `Options for ${chatTitle(chat)}`);
      menuButton.setAttribute("aria-expanded", String(openHistoryMenuId === chat.id));
      menuButton.textContent = "···";
      menuButton.addEventListener("click", (event) => {
        event.stopPropagation();
        openHistoryMenuId = openHistoryMenuId === chat.id ? null : chat.id;
        renderHistory();
      });
      entry.append(menuButton);

      if (openHistoryMenuId === chat.id) {
        const menu = document.createElement("div");
        menu.className = "history-entry-menu";
        const renameButton = document.createElement("button");
        renameButton.type = "button";
        renameButton.textContent = "Rename conversation";
        renameButton.addEventListener("click", () => renameChat(chat));
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "Delete conversation";
        deleteButton.addEventListener("click", () => deleteChat(chat));
        menu.append(renameButton, deleteButton);
        entry.append(menu);
      }

      group.append(entry);
    }

    historyElement.append(group);
  }

  if (!visibleCount) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = normalizedQuery ? "No conversations match your search." : "Your conversations will appear here.";
    historyElement.append(empty);
  }
}

async function renameChat(chat) {
  const name = window.prompt("Choose a name for this conversation:", chatTitle(chat));
  if (name === null) return;
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName) return;
  chatNames[chat.id] = cleanName;
  persistChatNames();
  closeHistoryMenus();
  render();
}

async function deleteChat(chat) {
  if (!window.confirm(`Delete “${chatTitle(chat)}”? This also deletes its saved messages.`)) return;
  try {
    const response = await fetch(`${API_BASE}/chats/${encodeURIComponent(chat.id)}`, { method: "DELETE" });
    if (!response.ok) throw new Error(`Could not delete this conversation (HTTP ${response.status}).`);
    chats = chats.filter((item) => item.id !== chat.id);
    delete chatNames[chat.id];
    persistChatNames();
    persistChatIds();
    if (!chats.length) chats = [createChat()];
    if (activeChatId === chat.id) activeChatId = chats[chats.length - 1].id;
    closeHistoryMenus();
    render();
  } catch {
    window.alert("We couldn't delete this conversation. Please try again.");
  }
}

function createAssistantIcon() {
  const avatar = document.createElement("span");
  avatar.className = "assistant-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = "FA";
  return avatar;
}

function renderInlineMarkdown(element, text) {
  const tokenPattern = /(\*\*[^*]+?\*\*|`[^`]+?`|\*[^*]+?\*)/g;
  let lastIndex = 0;

  for (const match of text.matchAll(tokenPattern)) {
    element.append(document.createTextNode(text.slice(lastIndex, match.index)));
    const token = match[0];
    const tag = token.startsWith("**") ? "strong" : token.startsWith("`") ? "code" : "em";
    const node = document.createElement(tag);
    node.textContent = tag === "strong" ? token.slice(2, -2) : token.slice(1, -1);
    element.append(node);
    lastIndex = match.index + token.length;
  }
  element.append(document.createTextNode(text.slice(lastIndex)));
}

function isListLine(line) {
  return /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(line);
}

function isTableStart(lines, index) {
  return index + 1 < lines.length
    && lines[index].includes("|")
    && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[index + 1])
    && lines[index + 1].includes("-");
}

function tableCells(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function renderAssistantText(container, text) {
  const lines = text.split(/\r?\n/);
  let index = 0;

  while (index < lines.length) {
    if (!lines[index].trim()) {
      index += 1;
      continue;
    }

    if (isTableStart(lines, index)) {
      const wrapper = document.createElement("div");
      wrapper.className = "answer-table-wrap";
      const table = document.createElement("table");
      table.className = "answer-table";
      const header = document.createElement("thead");
      const headerRow = document.createElement("tr");
      for (const cellText of tableCells(lines[index])) {
        const cell = document.createElement("th");
        renderInlineMarkdown(cell, cellText);
        headerRow.append(cell);
      }
      header.append(headerRow);
      table.append(header);
      index += 2;

      const body = document.createElement("tbody");
      while (index < lines.length && lines[index].includes("|") && lines[index].trim()) {
        const row = document.createElement("tr");
        for (const cellText of tableCells(lines[index])) {
          const cell = document.createElement("td");
          renderInlineMarkdown(cell, cellText);
          row.append(cell);
        }
        body.append(row);
        index += 1;
      }
      table.append(body);
      wrapper.append(table);
      container.append(wrapper);
      continue;
    }

    if (isListLine(lines[index])) {
      const ordered = /^\s*\d+[.)]\s+/.test(lines[index]);
      const list = document.createElement(ordered ? "ol" : "ul");
      while (index < lines.length && isListLine(lines[index])) {
        const item = document.createElement("li");
        renderInlineMarkdown(item, lines[index].replace(/^\s*(?:[-*+]\s+|\d+[.)]\s+)/, ""));
        list.append(item);
        index += 1;
      }
      container.append(list);
      continue;
    }

    const paragraphLines = [];
    while (
      index < lines.length
      && lines[index].trim()
      && !isListLine(lines[index])
      && !isTableStart(lines, index)
    ) {
      paragraphLines.push(lines[index].trim());
      index += 1;
    }
    const paragraph = document.createElement("p");
    renderInlineMarkdown(paragraph, paragraphLines.join(" "));
    container.append(paragraph);
  }
}

function renderMessage(message) {
  const row = document.createElement("article");
  row.className = `message ${message.role}${message.error ? " error" : ""}`;

  if (message.role === "user") {
    const bubble = document.createElement("div");
    bubble.className = "message-content";
    bubble.textContent = message.content;
    row.append(bubble);
    return row;
  }

  row.append(createAssistantIcon());
  const contentWrap = document.createElement("div");
  contentWrap.className = "message-content-wrap";

  const heading = document.createElement("div");
  heading.className = "message-heading";
  const name = document.createElement("strong");
  name.textContent = "Faraz AI";
  const timestamp = document.createElement("span");
  timestamp.textContent = message.confidence
    ? `Source coverage: ${message.confidence}`
    : "Just now";
  heading.append(name, timestamp);

  const content = document.createElement("div");
  content.className = "message-content";
  if (message.error) {
    content.textContent = message.content;
  } else if (message.matchResult) {
    renderMatchResult(content, message.matchResult);
  } else {
    renderAssistantText(content, message.content);
  }
  if (message.streaming && message.content) content.classList.add("generating-caret");
  if (message.streaming && !message.content) {
    const loading = document.createElement("div");
    loading.className = "typing-indicator";
    loading.setAttribute("aria-label", "Faraz AI is preparing a response");
    loading.innerHTML = "<span></span><span></span><span></span>";
    content.append(loading);
  }
  contentWrap.append(heading, content);
  if (message.sources?.length) {
    const sources = document.createElement("div");
    sources.className = "answer-sources";
    for (const source of message.sources) {
      const citation = document.createElement("button");
      citation.className = "answer-source";
      citation.type = "button";
      citation.textContent = source.label;
      citation.title = `Profile source: ${source.id}`;
      citation.setAttribute("aria-label", `Source: ${source.label}`);
      sources.append(citation);
    }
    contentWrap.append(sources);
  }
  if (message.error && message.retryQuestion) {
    const actions = document.createElement("div");
    actions.className = "error-actions";
    const retry = document.createElement("button");
    retry.className = "retry-button";
    retry.type = "button";
    retry.textContent = "Try again";
    retry.addEventListener("click", () => sendMessage(message.retryQuestion, message.retryMode));
    actions.append(retry);
    contentWrap.append(actions);
  } else if (message.role === "assistant" && !message.streaming) {
    const actions = document.createElement("div");
    actions.className = "message-actions";
    const copy = document.createElement("button");
    copy.className = "message-action";
    copy.type = "button";
    copy.append(makeIcon("copy"), document.createTextNode("Copy"));
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(message.content);
        copy.lastChild.textContent = "Copied";
        window.setTimeout(() => { copy.lastChild.textContent = "Copy"; }, 1200);
      } catch {
        copy.lastChild.textContent = "Unavailable";
      }
    });
    actions.append(copy);
    contentWrap.append(actions);
  }
  row.append(contentWrap);
  return row;
}

function addMatchSection(container, title, values, tone) {
  const section = document.createElement("section");
  section.className = "match-section";
  const heading = document.createElement("h3");
  heading.textContent = title;
  section.append(heading);
  if (values.length) {
    const chips = document.createElement("div");
    chips.className = "match-chips";
    for (const value of values) {
      const chip = document.createElement("span");
      chip.className = `match-chip ${tone}`;
      chip.textContent = value;
      chips.append(chip);
    }
    section.append(chips);
  } else {
    const empty = document.createElement("p");
    empty.className = "match-empty";
    empty.textContent = "No profile details to show here.";
    section.append(empty);
  }
  container.append(section);
}

function renderMatchResult(container, result) {
  const card = document.createElement("div");
  card.className = "match-result";
  const summary = document.createElement("p");
  summary.className = "match-summary";
  summary.textContent = result.summary;
  card.append(summary);
  addMatchSection(card, "Matching skills", result.matching_skills || [], "good");
  addMatchSection(card, "Gaps and unknowns", result.gaps || [], "gap");
  const projects = document.createElement("section");
  projects.className = "match-section";
  const heading = document.createElement("h3");
  heading.textContent = "Relevant projects";
  projects.append(heading);
  if (result.relevant_projects?.length) {
    for (const project of result.relevant_projects) {
      const item = document.createElement("div");
      item.className = "match-project";
      item.textContent = project;
      projects.append(item);
    }
  } else {
    const empty = document.createElement("p");
    empty.className = "match-empty";
    empty.textContent = "No directly relevant projects identified.";
    projects.append(empty);
  }
  card.append(projects);
  container.append(card);
}

function renderWelcome() {
  const welcome = document.createElement("section");
  welcome.className = "welcome";
  welcome.innerHTML = `
    <div class="identity">
      <div class="identity-avatar" aria-hidden="true">FA</div>
      <div class="identity-copy">
        <strong>Faraz Ali</strong>
        <span class="identity-role">Backend developer · Python, Django &amp; AI</span>
        <span class="identity-location"><svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths.pin}</svg> Maharashtra, India</span>
      </div>
    </div>
    <div class="welcome-eyebrow">Your career, clearly</div>
    <h1>Good questions.<br /><span>Clear answers.</span></h1>
    <p class="welcome-copy">Get to know Faraz's work, or see how his experience connects to your open role.</p>
    <div class="quick-links" aria-label="Faraz's links">
      <a class="resume-download" href="./Faraz_Ali_Resume_BEST.pdf" download>
        <svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths.file}</svg> Download resume
      </a>
      <a class="quick-link" href="https://github.com/farazalisayyed2728" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths.github}</svg> GitHub
      </a>
      <a class="quick-link" href="https://linkedin.com/in/faraz-ali-8269292b3" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths.linkedin}</svg> LinkedIn
      </a>
      <a class="quick-link" href="mailto:sayyedfarazali4@gmail.com">
        <svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths.mail}</svg> Email
      </a>
    </div>
    <div class="suggestion-heading">Start with a question</div>
    <button class="suggestion-featured" id="featured-match" type="button">
      <span class="featured-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5m0 14h16M7 15l4-4 3 2 5-6" /></svg></span>
      <span class="featured-copy"><strong>Match a job description</strong><span>Find relevant strengths, potential gaps, and projects for your role.</span></span>
      <span class="featured-arrow" aria-hidden="true">→</span>
    </button>
    <div class="suggestions"></div>
  `;

  const suggestionList = welcome.querySelector(".suggestions");
  welcome.querySelector("#featured-match").addEventListener("click", () => {
    setMode(true);
    textarea.focus();
  });
  for (const suggestion of suggestions) {
    const card = document.createElement("button");
    card.className = "suggestion-card";
    card.type = "button";
    const icon = document.createElement("span");
    icon.className = "suggestion-icon";
    icon.append(makeIcon(suggestion.icon));
    const copy = document.createElement("span");
    copy.className = "suggestion-copy";
    const title = document.createElement("strong");
    title.textContent = suggestion.title;
    const description = document.createElement("span");
    description.textContent = suggestion.description;
    copy.append(title, description);
    card.append(icon, copy);
    card.addEventListener("click", () => {
      textarea.value = suggestion.question;
      updateComposer();
      form.requestSubmit();
    });
    suggestionList.append(card);
  }

  return welcome;
}

function renderTyping() {
  const row = document.createElement("article");
  row.className = "message assistant";
  row.setAttribute("aria-label", "Faraz AI is preparing a response");
  row.append(createAssistantIcon());

  const contentWrap = document.createElement("div");
  contentWrap.className = "message-content-wrap";
  const heading = document.createElement("div");
  heading.className = "message-heading";
  const name = document.createElement("strong");
  name.textContent = "Faraz AI";
  const status = document.createElement("span");
  status.textContent = "Reading Faraz's profile…";
  heading.append(name, status);

  const dots = document.createElement("div");
  dots.className = "typing-indicator";
  dots.innerHTML = "<span></span><span></span><span></span>";
  contentWrap.append(heading, dots);
  row.append(contentWrap);
  return row;
}

function render() {
  const chat = activeChat();
  if (!chat) return;

  topbarCurrent.textContent = chatTitle(chat);
  messagesElement.replaceChildren();
  const isWelcome = chat.messages.length === 0;
  if (isWelcome) {
    messagesElement.append(renderWelcome());
  } else {
    for (const message of chat.messages) {
      messagesElement.append(renderMessage(message));
    }
    if (isSending && !chat.messages.some((message) => message.streaming)) {
      messagesElement.append(renderTyping());
    }
  }
  requestAnimationFrame(() => {
    if (isWelcome) {
      messagesElement.scrollTop = 0;
    } else if (isFollowingLatest) {
      messagesElement.scrollTop = messagesElement.scrollHeight;
    }
    updateJumpLatest();
  });
  renderHistory();
}

function updateComposer() {
  const length = textarea.value.length;
  const maximum = isJobMatchMode ? 10000 : 1000;
  charCount.textContent = `${length} / ${maximum}`;
  charCount.classList.toggle("near-limit", length >= maximum * 0.8 && length < maximum * 0.95);
  charCount.classList.toggle("at-limit", length >= maximum * 0.95);
  sendButton.disabled = length === 0 || !textarea.value.trim() || isSending;
  textarea.style.height = "auto";
  textarea.style.height = `${Math.min(textarea.scrollHeight, isJobMatchMode ? 180 : 140)}px`;
}

function setMode(jobMatch) {
  isJobMatchMode = jobMatch;
  const maximum = isJobMatchMode ? 10000 : 1000;
  textarea.maxLength = maximum;
  if (textarea.value.length > maximum) textarea.value = textarea.value.slice(0, maximum);
  form.dataset.mode = isJobMatchMode ? "match" : "chat";
  textarea.placeholder = isJobMatchMode
    ? "Paste a job description to see matching skills, gaps, and relevant projects..."
    : "Ask anything about Faraz...";
  questionLabel.textContent = isJobMatchMode ? "Paste the job description" : "Ask a question";
  sampleJdButton.hidden = !isJobMatchMode;
  composerHint.textContent = isJobMatchMode
    ? "Job-fit analysis uses only verified profile information"
    : "Answers are based on the resume";
  chatModeButton.classList.toggle("active", !isJobMatchMode);
  chatModeButton.setAttribute("aria-pressed", String(!isJobMatchMode));
  matchModeButton.classList.toggle("active", isJobMatchMode);
  matchModeButton.setAttribute("aria-pressed", String(isJobMatchMode));
  updateComposer();
}

function updateJumpLatest() {
  const chat = activeChat();
  if (!chat?.messages.length) {
    jumpLatestButton.hidden = true;
    return;
  }
  const distanceFromBottom = messagesElement.scrollHeight
    - messagesElement.scrollTop
    - messagesElement.clientHeight;
  jumpLatestButton.hidden = distanceFromBottom < 100;
}

function stopGeneration() {
  if (requestController) requestController.abort();
}

function closeSidebar() {
  sidebar.classList.remove("open");
  backdrop.classList.remove("visible");
}

function addMessage(chat, message) {
  chat.messages.push(message);
  chat.updatedAt = new Date().toISOString();
  if (chat.messages.length === 1 && message.role === "user") {
    chat.title = message.content.length > 48
      ? `${message.content.slice(0, 48).trimEnd()}…`
      : message.content;
  }
}

async function consumeEventStream(response, chat) {
  if (!response.body) throw new Error("The browser could not read the streaming response.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let metadata = null;
  const message = { role: "assistant", content: "", sources: [], streaming: true };
  chat.messages.push(message);

  function processEvent(block) {
    let eventName = "message";
    const dataLines = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;
    const dataText = dataLines.join("\n");
    if (eventName === "error") throw new Error(JSON.parse(dataText).error || "The AI service failed.");
    if (eventName === "metadata") {
      metadata = JSON.parse(dataText);
      message.content = metadata.answer;
      message.sources = metadata.sources || [];
      message.confidence = metadata.confidence;
      return;
    }
    if (eventName === "message") {
      const data = JSON.parse(dataText);
      if (typeof data.token === "string") message.content += data.token;
    }
  }

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop();
      for (const block of blocks) processEvent(block);
      if (done) break;
      if (message.content) message.streaming = true;
      render();
    }
    if (!metadata) throw new Error("The server ended the stream before sending its final response.");
    message.streaming = false;
    render();
  } catch (error) {
    if (chat.messages.at(-1) === message) chat.messages.pop();
    throw error;
  }
}

async function sendMessage(question, retryMode = isJobMatchMode) {
  const chat = activeChat();
  if (!chat || isSending || !question.trim()) return;

  hasInteracted = true;
  const wasMatchMode = retryMode;
  const trimmedQuestion = question.trim();
  addMessage(chat, { role: "user", content: trimmedQuestion });
  persistChatIds();
  textarea.value = "";
  isSending = true;
  updateComposer();
  render();
  isFollowingLatest = true;
  requestController = new AbortController();
  stopButton.hidden = false;

  try {
    if (wasMatchMode) {
      const response = await fetch(`${API_BASE}/match`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_description: trimmedQuestion, conversation_id: chat.id }),
        signal: requestController.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(humanizeRequestError(response.status, data.detail));
      }
      addMessage(chat, {
        role: "assistant",
        content: "",
        matchResult: data,
        sources: data.sources || [],
        confidence: data.confidence
      });
    } else {
      const response = await fetch(`${API_BASE}/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmedQuestion, conversation_id: chat.id }),
        signal: requestController.signal
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(humanizeRequestError(response.status, data.detail));
      }
      await consumeEventStream(response, chat);
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      const detail = error instanceof TypeError
        ? "I couldn't reach the assistant just now. Please check your connection and try again."
        : error.message;
      addMessage(chat, {
        role: "assistant",
        content: detail,
        error: true,
        retryQuestion: trimmedQuestion,
        retryMode: wasMatchMode,
        sources: []
      });
    }
  } finally {
    requestController = null;
    isSending = false;
    stopButton.hidden = true;
    updateComposer();
    render();
    if (document.activeElement !== searchInput) textarea.focus();
  }
}

function humanizeRequestError(status, detail) {
  if (status === 429) return "The assistant is taking a short breather. Please wait a minute, then try again.";
  if (status === 503) return "The assistant is temporarily unavailable. Please try again in a little while.";
  if (status >= 500) return "Something went wrong on our end. Please try again.";
  if (typeof detail === "string" && /job description must contain at least 50|at least 50 characters/i.test(detail)) {
    return "Please add a little more of the job description so I can compare it accurately.";
  }
  return "I couldn't complete that just now. Please check the details and try again.";
}

async function loadSavedChats() {
  try {
    const savedIds = JSON.parse(localStorage.getItem(CHAT_IDS_STORAGE_KEY) || "[]");
    if (!Array.isArray(savedIds) || !savedIds.length) return;
    const query = new URLSearchParams();
    for (const id of savedIds.slice(-25)) {
      if (typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
        query.append("ids", id);
      }
    }
    if (!query.size) return;
    const response = await fetch(`${API_BASE}/chats?${query}`);
    if (!response.ok) throw new Error(`Chat history request failed with HTTP ${response.status}.`);
    const savedChats = await response.json();
    if (!savedChats.length) return;
    const restoredChats = savedChats.map((chat) => ({
      id: chat.id,
      title: chat.title,
      updatedAt: chat.updated_at,
      messages: chat.messages.map((message) => ({
        role: message.role,
        content: message.content,
        sources: message.sources || []
      }))
    }));
    if (hasInteracted) {
      const restoredIds = new Set(restoredChats.map((chat) => chat.id));
      chats = [...restoredChats, ...chats.filter((chat) => !restoredIds.has(chat.id))];
    } else {
      chats = restoredChats;
      activeChatId = chats[0].id;
    }
    persistChatIds();
    render();
  } catch (error) {
    console.warn("Could not restore saved conversations:", error);
  }
}

function openNewChat() {
  hasInteracted = true;
  const chat = createChat();
  chats.push(chat);
  chats = chats.slice(-25);
  activeChatId = chat.id;
  persistChatIds();
  isFollowingLatest = true;
  render();
  closeSidebar();
  textarea.focus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(textarea.value);
});

textarea.addEventListener("input", updateComposer);
textarea.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    if (!sendButton.disabled) form.requestSubmit();
  }
});

document.querySelector("#new-chat").addEventListener("click", openNewChat);

document.querySelector("#menu-button").addEventListener("click", () => {
  sidebar.classList.add("open");
  backdrop.classList.add("visible");
  searchInput.focus();
});
document.querySelector("#sidebar-close").addEventListener("click", closeSidebar);
backdrop.addEventListener("click", closeSidebar);
chatModeButton.addEventListener("click", () => setMode(false));
matchModeButton.addEventListener("click", () => setMode(true));
stopButton.addEventListener("click", stopGeneration);
sampleJdButton.addEventListener("click", () => {
  textarea.value = SAMPLE_JOB_DESCRIPTION;
  updateComposer();
  textarea.focus();
});
searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value;
  renderHistory();
});
themeToggle.addEventListener("click", () => {
  const isDark = document.documentElement.dataset.theme === "dark"
    || (!document.documentElement.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
  setTheme(isDark ? "light" : "dark");
});
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (!readStorage(THEME_STORAGE_KEY, null)) setTheme(null);
});
messagesElement.addEventListener("scroll", () => {
  const distanceFromBottom = messagesElement.scrollHeight
    - messagesElement.scrollTop
    - messagesElement.clientHeight;
  isFollowingLatest = distanceFromBottom < 100;
  updateJumpLatest();
});
jumpLatestButton.addEventListener("click", () => {
  isFollowingLatest = true;
  messagesElement.scrollTo({ top: messagesElement.scrollHeight, behavior: "smooth" });
  updateJumpLatest();
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".history-entry")) {
    if (openHistoryMenuId) {
      closeHistoryMenus();
      renderHistory();
    }
  }
});

document.querySelector("#share-button").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const originalLabel = button.querySelector("span").textContent;
  try {
    const transcript = activeChat().messages
      .map((message) => `${message.role === "user" ? "You" : "Faraz AI"}:\n${message.content}`)
      .join("\n\n");
    if (!transcript) {
      button.querySelector("span").textContent = "No messages";
      window.setTimeout(() => {
        button.querySelector("span").textContent = originalLabel;
      }, 1400);
      return;
    }
    await navigator.clipboard.writeText(transcript);
    button.querySelector("span").textContent = "Copied";
    window.setTimeout(() => {
      button.querySelector("span").textContent = originalLabel;
    }, 1400);
  } catch {
    button.querySelector("span").textContent = "Unavailable";
    window.setTimeout(() => {
      button.querySelector("span").textContent = originalLabel;
    }, 1600);
  }
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openNewChat();
  }
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
  if (event.key === "Escape") {
    if (openHistoryMenuId) {
      closeHistoryMenus();
      renderHistory();
    } else {
      closeSidebar();
    }
  }
});

chatNames = readStorage(CHAT_NAMES_STORAGE_KEY, {});
applySavedTheme();
setMode(false);
render();
updateComposer();
loadSavedChats();

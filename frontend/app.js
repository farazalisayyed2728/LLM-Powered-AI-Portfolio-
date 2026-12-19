const API_BASE = "http://127.0.0.1:8000";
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
const CHAT_IDS_STORAGE_KEY = "faraz-ai-chat-ids";

const suggestions = [
  {
    title: "Give me a quick introduction",
    description: "Summarize Faraz's background and strengths.",
    question: "Can you give me a brief introduction to Faraz?"
  },
  {
    title: "Explore technical skills",
    description: "See the skills and tools listed on the resume.",
    question: "What technical skills does Faraz have?"
  },
  {
    title: "Talk about experience",
    description: "Review roles, responsibilities, and experience.",
    question: "Tell me about Faraz's work experience."
  },
  {
    title: "Ask about projects",
    description: "Learn about projects included in the resume.",
    question: "Which projects has Faraz worked on?"
  }
];

let chats = [createChat()];
let activeChatId = chats[0].id;
let isSending = false;
let isJobMatchMode = false;
let hasInteracted = false;

function createChat() {
  return {
    id: crypto.randomUUID(),
    title: "New conversation",
    messages: []
  };
}

function activeChat() {
  return chats.find((chat) => chat.id === activeChatId);
}

function persistChatIds() {
  localStorage.setItem(CHAT_IDS_STORAGE_KEY, JSON.stringify(chats.slice(-25).map((chat) => chat.id)));
}

function renderHistory() {
  historyElement.replaceChildren();

  for (const chat of [...chats].reverse()) {
    const item = document.createElement("button");
    item.className = `history-item${chat.id === activeChatId ? " active" : ""}`;
    item.type = "button";
    item.textContent = chat.title;
    item.title = chat.title;
    item.addEventListener("click", () => {
      hasInteracted = true;
      activeChatId = chat.id;
      render();
      closeSidebar();
    });
    historyElement.append(item);
  }
}

function createAssistantIcon() {
  const avatar = document.createElement("span");
  avatar.className = "assistant-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.innerHTML = '<svg viewBox="0 0 24 24" fill="none"><path d="m12 2.8 2.6 6.6 6.6 2.6-6.6 2.6-2.6 6.6-2.6-6.6L2.8 12l6.6-2.6L12 2.8Z" fill="currentColor"/></svg>';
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
  } else {
    renderAssistantText(content, message.content);
  }
  contentWrap.append(heading, content);
  if (message.sources?.length) {
    const sources = document.createElement("div");
    sources.className = "answer-sources";
    for (const source of message.sources) {
      const citation = document.createElement("span");
      citation.className = "answer-source";
      citation.textContent = source.label;
      sources.append(citation);
    }
    contentWrap.append(sources);
  }
  row.append(contentWrap);
  return row;
}

function renderWelcome() {
  const welcome = document.createElement("section");
  welcome.className = "welcome";
  welcome.innerHTML = `
    <div class="welcome-eyebrow">Your personal career assistant</div>
    <h1>Good questions.<br /><span>Clear answers.</span></h1>
    <p class="welcome-copy">
      Explore Faraz's experience, skills, and projects. Ask naturally and get
      thoughtful answers grounded in the resume.
    </p>
    <div class="suggestion-heading">Start with a question</div>
    <div class="suggestions"></div>
  `;

  const suggestionList = welcome.querySelector(".suggestions");
  for (const suggestion of suggestions) {
    const card = document.createElement("button");
    card.className = "suggestion-card";
    card.type = "button";
    const title = document.createElement("strong");
    title.textContent = suggestion.title;
    const description = document.createElement("span");
    description.textContent = suggestion.description;
    const arrow = document.createElement("span");
    arrow.className = "suggestion-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "↗";
    card.append(title, description, arrow);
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
  status.textContent = "Checking profile and thinking";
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

  topbarCurrent.textContent = chat.title;
  messagesElement.replaceChildren();
  if (chat.messages.length === 0) {
    messagesElement.append(renderWelcome());
  } else {
    for (const message of chat.messages) {
      messagesElement.append(renderMessage(message));
    }
    if (isSending) messagesElement.append(renderTyping());
    messagesElement.scrollTop = messagesElement.scrollHeight;
  }
  renderHistory();
}

function updateComposer() {
  const length = textarea.value.length;
  const maximum = isJobMatchMode ? 10000 : 1000;
  charCount.textContent = `${length} / ${maximum}`;
  sendButton.disabled = length === 0 || !textarea.value.trim() || isSending;
  textarea.style.height = "auto";
  textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
}

function setMode(jobMatch) {
  isJobMatchMode = jobMatch;
  const maximum = isJobMatchMode ? 10000 : 1000;
  textarea.maxLength = maximum;
  if (textarea.value.length > maximum) textarea.value = textarea.value.slice(0, maximum);
  textarea.placeholder = isJobMatchMode
    ? "Paste a job description to see matching skills, gaps, and relevant projects..."
    : "Ask anything about Faraz...";
  composerHint.textContent = isJobMatchMode
    ? "Job-fit analysis uses only verified profile information"
    : "Answers are based on the resume";
  chatModeButton.classList.toggle("active", !isJobMatchMode);
  chatModeButton.setAttribute("aria-pressed", String(!isJobMatchMode));
  matchModeButton.classList.toggle("active", isJobMatchMode);
  matchModeButton.setAttribute("aria-pressed", String(isJobMatchMode));
  updateComposer();
}

function closeSidebar() {
  sidebar.classList.remove("open");
  backdrop.classList.remove("visible");
}

function addMessage(chat, message) {
  chat.messages.push(message);
  if (chat.messages.length === 1 && message.role === "user") {
    chat.title = message.content.length > 34
      ? `${message.content.slice(0, 34).trimEnd()}…`
      : message.content;
  }
}

function formatMatchResult(result) {
  const sections = [
    `**Assessment**\n${result.summary}`,
    `**Matching skills**\n${result.matching_skills.length ? result.matching_skills.map((item) => `- ${item}`).join("\n") : "- No confirmed matches identified."}`,
    `**Gaps or unknowns**\n${result.gaps.length ? result.gaps.map((item) => `- ${item}`).join("\n") : "- No specific gaps identified."}`,
    `**Relevant projects**\n${result.relevant_projects.length ? result.relevant_projects.map((item) => `- ${item}`).join("\n") : "- No directly relevant projects identified."}`
  ];
  return sections.join("\n\n");
}

async function consumeEventStream(response, chat) {
  if (!response.body) throw new Error("The browser could not read the streaming response.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let metadata = null;
  const message = { role: "assistant", content: "", sources: [] };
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
      render();
    }
    if (!metadata) throw new Error("The server ended the stream before sending its final response.");
  } catch (error) {
    if (chat.messages.at(-1) === message) chat.messages.pop();
    throw error;
  }
}

async function sendMessage(question) {
  const chat = activeChat();
  if (!chat || isSending || !question.trim()) return;

  hasInteracted = true;
  const trimmedQuestion = question.trim();
  addMessage(chat, { role: "user", content: trimmedQuestion });
  persistChatIds();
  textarea.value = "";
  isSending = true;
  updateComposer();
  render();

  try {
    if (isJobMatchMode) {
      const response = await fetch(`${API_BASE}/match`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_description: trimmedQuestion, conversation_id: chat.id })
      });
      const data = await response.json();
      if (!response.ok) {
        const detail = data.detail || `The server returned HTTP ${response.status}.`;
        throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
      }
      addMessage(chat, {
        role: "assistant",
        content: formatMatchResult(data),
        sources: data.sources || [],
        confidence: data.confidence
      });
    } else {
      const response = await fetch(`${API_BASE}/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmedQuestion, conversation_id: chat.id })
      });
      if (!response.ok) {
        const data = await response.json();
        const detail = data.detail || `The server returned HTTP ${response.status}.`;
        throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
      }
      await consumeEventStream(response, chat);
    }
  } catch (error) {
    const detail = error instanceof TypeError
      ? "Could not connect to the backend. Make sure FastAPI is running at http://127.0.0.1:8000."
      : error.message;
    addMessage(chat, {
      role: "assistant",
      content: `I couldn't get an answer. ${detail}`,
      error: true,
      sources: []
    });
  } finally {
    isSending = false;
    updateComposer();
    render();
    textarea.focus();
  }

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

document.querySelector("#new-chat").addEventListener("click", () => {
  hasInteracted = true;
  const chat = createChat();
  chats.push(chat);
  chats = chats.slice(-25);
  activeChatId = chat.id;
  persistChatIds();
  render();
  closeSidebar();
  textarea.focus();
});

document.querySelector("#menu-button").addEventListener("click", () => {
  sidebar.classList.add("open");
  backdrop.classList.add("visible");
});
document.querySelector("#sidebar-close").addEventListener("click", closeSidebar);
backdrop.addEventListener("click", closeSidebar);
chatModeButton.addEventListener("click", () => setMode(false));
matchModeButton.addEventListener("click", () => setMode(true));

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
    document.querySelector("#new-chat").click();
  }
  if (event.key === "Escape") closeSidebar();
});

render();
updateComposer();
loadSavedChats();

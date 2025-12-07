import { initializeEngine, addEducationalContent, askTutor } from "./tutor-engine.js";
import { sampleContent } from "./sample-content.js";

let engineReady = false;

const statusEl = document.getElementById("status");
const progressEl = document.getElementById("progress");
const progressBarEl = document.getElementById("progress-bar");
const chatHistoryEl = document.getElementById("chat-history");
const questionInput = document.getElementById("question");
const askBtn = document.getElementById("ask-btn");

function updateProgress(progress) {
  if (progress.status === "downloading") {
    const percent = Math.round((progress.loaded / progress.total) * 100);
    progressEl.style.display = "block";
    progressBarEl.style.width = `${percent}%`;
    statusEl.textContent = `Downloading ${progress.file}: ${percent}%`;
  }
}

async function initialize() {
  statusEl.textContent = "Loading AI models locally (first load may take 1-2 minutes)...";
  askBtn.disabled = true;

  try {
    await initializeEngine(updateProgress);
    progressEl.style.display = "none";
    statusEl.textContent = "Indexing educational content...";

    await addEducationalContent(sampleContent);

    engineReady = true;
    statusEl.textContent = "Ready! All AI processing happens locally on your device.";
    askBtn.disabled = false;
    questionInput.focus();
  } catch (error) {
    statusEl.textContent = "Error initializing: " + error.message;
    console.error(error);
  }
}

function addMessage(role, content) {
  const messageDiv = document.createElement("div");
  messageDiv.className = `message ${role}`;
  messageDiv.innerHTML = `<strong>${role === "student" ? "You" : "Tutor"}:</strong> <span class="content">${content}</span>`;
  chatHistoryEl.appendChild(messageDiv);
  chatHistoryEl.scrollTop = chatHistoryEl.scrollHeight;
  return messageDiv;
}

async function handleQuestion() {
  if (!engineReady) return;

  const question = questionInput.value.trim();
  if (!question) return;

  addMessage("student", question);
  questionInput.value = "";
  askBtn.disabled = true;
  statusEl.textContent = "Thinking...";

  const tutorMessage = addMessage("tutor", "");
  const contentSpan = tutorMessage.querySelector(".content");

  try {
    const result = await askTutor(question);

    contentSpan.textContent = result.response;

    if (result.sources && result.sources.length > 0) {
      const sourcesHtml = `<br><small class="sources">Sources: ${result.sources.map(s => s.topic).join(", ")}</small>`;
      contentSpan.innerHTML = result.response + sourcesHtml;
    }

    statusEl.textContent = "Ready! All AI processing happens locally on your device.";
  } catch (error) {
    contentSpan.textContent = "Sorry, I encountered an error. Please try again.";
    statusEl.textContent = "Error occurred. Please try again.";
    console.error(error);
  }

  askBtn.disabled = false;
  questionInput.focus();
}

questionInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter" && !askBtn.disabled) {
    handleQuestion();
  }
});

askBtn.addEventListener("click", handleQuestion);

// Sample question buttons
document.querySelectorAll(".sample-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    if (!engineReady) return;
    questionInput.value = btn.dataset.question;
    handleQuestion();
  });
});

initialize();

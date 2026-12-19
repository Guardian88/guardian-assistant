const conversation = document.querySelector("#conversation");
const promptInput = document.querySelector("#prompt");
const fileInput = document.querySelector("#file-input");
const fileList = document.querySelector("#file-list");
const errorMessage = document.querySelector("#error-message");
const modelStatus = document.querySelector("#model-status");
const accessTokenInput = document.querySelector("#access-token");
const sendButton = document.querySelector("#send-button");
const voiceButton = document.querySelector("#voice-button");
const speakButton = document.querySelector("#speak-button");
const messages = [];
const documents = [];
const maxFiles = 5;
const maxFileBytes = 1024 * 1024;
const maxContextChars = 12000;
let lastAnswer = "";

accessTokenInput.value = sessionStorage.getItem("guardian-access-token") ?? "";

function authorizationHeaders() {
  const token = sessionStorage.getItem("guardian-access-token");
  return token ? { authorization: `Bearer ${token}` } : {};
}

function showError(message = "") {
  errorMessage.textContent = message;
}

function addMessage(role, text) {
  const article = document.createElement("article");
  article.className = `message ${role}`;
  const label = document.createElement("strong");
  label.textContent = role === "user" ? "Anda" : "Guardian";
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  article.append(label, paragraph);
  conversation.append(article);
  conversation.scrollTop = conversation.scrollHeight;
}

async function refreshStatus() {
  try {
    const response = await fetch("/api/status", { headers: authorizationHeaders() });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Model lokal belum tersedia");
    if (data.available) {
      modelStatus.textContent = `Siap · ${data.model}`;
      modelStatus.classList.remove("offline");
    } else {
      modelStatus.textContent = `Jalankan: ollama pull ${data.model}`;
      modelStatus.classList.add("offline");
    }
  } catch (error) {
    modelStatus.textContent = error.message;
    modelStatus.classList.add("offline");
  }
}

document.querySelector("#save-token").addEventListener("click", () => {
  const token = accessTokenInput.value.trim();
  if (token) sessionStorage.setItem("guardian-access-token", token);
  else sessionStorage.removeItem("guardian-access-token");
  showError("");
  refreshStatus();
});

fileInput.addEventListener("change", async () => {
  showError("");
  const selectedFiles = Array.from(fileInput.files ?? []);
  if (documents.length + selectedFiles.length > maxFiles) {
    showError(`Pilih maksimal ${maxFiles} file dalam satu sesi.`);
    fileInput.value = "";
    return;
  }

  for (const file of selectedFiles) {
    if (file.size > maxFileBytes) {
      showError(`${file.name} melebihi batas 1 MB.`);
      continue;
    }
    try {
      const text = await file.text();
      documents.push({ name: file.name, text: text.slice(0, maxContextChars) });
    } catch {
      showError(`Tidak dapat membaca ${file.name}.`);
    }
  }
  fileInput.value = "";
  renderFiles();
});

function renderFiles() {
  fileList.replaceChildren();
  for (const [index, file] of documents.entries()) {
    const item = document.createElement("li");
    item.textContent = `${file.name} `;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-file";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Hapus ${file.name}`);
    remove.addEventListener("click", () => {
      documents.splice(index, 1);
      renderFiles();
    });
    item.append(remove);
    fileList.append(item);
  }
}

document.querySelector("#chat-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = promptInput.value.trim();
  if (!text) return;

  showError("");
  promptInput.value = "";
  messages.push({ role: "user", content: text });
  while (messages.length > 10) messages.shift();
  addMessage("user", text);
  sendButton.disabled = true;
  sendButton.textContent = "Berpikir…";

  const context = documents
    .map((document) => `File: ${document.name}\n${document.text}`)
    .join("\n\n")
    .slice(0, maxContextChars);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", ...authorizationHeaders() },
      body: JSON.stringify({ messages, context }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Permintaan gagal.");
    lastAnswer = data.answer;
    messages.push({ role: "assistant", content: data.answer });
    while (messages.length > 10) messages.shift();
    addMessage("assistant", data.answer);
  } catch (error) {
    showError(error.message);
    messages.pop();
  } finally {
    sendButton.disabled = false;
    sendButton.textContent = "Kirim";
    promptInput.focus();
  }
});

const SpeechRecognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
if (!SpeechRecognition) {
  voiceButton.disabled = true;
  voiceButton.title = "Pengenalan suara tidak tersedia di browser ini.";
} else {
  voiceButton.addEventListener("click", () => {
    showError("");
    const recognition = new SpeechRecognition();
    recognition.lang = "id-ID";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      promptInput.value = event.results[0][0].transcript;
      promptInput.focus();
    };
    recognition.onerror = () => showError("Pengenalan suara gagal atau izin mikrofon ditolak.");
    try {
      recognition.start();
    } catch {
      showError("Tidak dapat memulai mikrofon. Periksa izin browser dan coba lagi.");
    }
  });
}

speakButton.addEventListener("click", () => {
  if (!lastAnswer || !("speechSynthesis" in window)) {
    showError("Belum ada jawaban untuk dibacakan.");
    return;
  }
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(lastAnswer));
});

refreshStatus();

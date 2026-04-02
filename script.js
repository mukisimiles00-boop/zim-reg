const totalMessagesEl = document.getElementById("totalMessages");
const activeSessionsEl = document.getElementById("activeSessions");
const registeredCountEl = document.getElementById("registeredCount");
const pendingCountEl = document.getElementById("pendingCount");
const messageLogEl = document.getElementById("messageLog");
const recordListEl = document.getElementById("recordList");
const webhookForm = document.getElementById("webhookForm");
const searchInput = document.getElementById("searchInput");

let totalMessages = 0;
let sessions = {}; // keyed by sender phone
let records = [];

const STATE = {
  AWAIT_NAME: "await_name",
  AWAIT_DOCS: "await_docs",
  COMPLETE: "complete"
};

function refreshStats() {
  activeSessionsEl.textContent = Object.keys(sessions).length;
  registeredCountEl.textContent = records.length;
  pendingCountEl.textContent = records.filter((r) => r.status === "Pending").length;
}

function addLogEntry({ from, type, text }) {
  totalMessages += 1;
  totalMessagesEl.textContent = totalMessages;

  const item = document.createElement("div");
  item.className = "message-item";
  item.innerHTML = `
    <p><strong>${type === "out" ? "Bot" : "User"}</strong> <small>(${from})</small></p>
    <p>${text}</p>
    <p class="meta"><small>${new Date().toLocaleString()}</small></p>
  `;

  messageLogEl.prepend(item);
}

function addRecord({ name, regNo, docs, sender }) {
  const existingIndex = records.findIndex((rec) => rec.regNo === regNo || rec.name.toLowerCase() === name.toLowerCase());
  const record = {
    id: `rec_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    name,
    regNo,
    documents: docs,
    status: "Pending",
    createdBy: sender,
    createdAt: new Date().toISOString()
  };

  if (existingIndex > -1) {
    records[existingIndex] = { ...records[existingIndex], ...record, status: "Pending" };
  } else {
    records.unshift(record);
  }

  refreshRecordList();
  refreshStats();
}

function refreshRecordList(filter = "") {
  recordListEl.innerHTML = "";

  const normalizedFilter = filter.trim().toLowerCase();
  const visibleRecords = records.filter((rec) => {
    if (!normalizedFilter) return true;
    return rec.name.toLowerCase().includes(normalizedFilter) || rec.regNo.toLowerCase().includes(normalizedFilter);
  });

  if (!visibleRecords.length) {
    recordListEl.innerHTML = "<p style='opacity:.7'>No records found.</p>";
    return;
  }

  visibleRecords.forEach((record) => {
    const card = document.createElement("div");
    card.className = "record-item";
    card.innerHTML = `
      <h3>${record.name} <small>(${record.regNo})</small></h3>
      <p class="meta">Status: ${record.status} | Created by: ${record.createdBy} | ${new Date(record.createdAt).toLocaleString()}</p>
      <p><strong>Documents:</strong> ${record.documents}</p>
      <div class="actions">
        <button class="action-btn action-validate" data-id="${record.id}">Send to Validation</button>
        <button class="action-btn action-print" data-id="${record.id}">Print</button>
      </div>
    `;

    recordListEl.appendChild(card);
  });
}

function setRecordStatus(id, status) {
  const idx = records.findIndex((rec) => rec.id === id);
  if (idx === -1) return;
  records[idx].status = status;
  refreshRecordList(searchInput.value);
  refreshStats();
}

function botReply(sender, text) {
  addLogEntry({ from: sender, type: "out", text });
}

function receiveWhatsAppEvent(payload) {
  const from = payload.from || "unknown";
  const text = payload.text.trim();

  addLogEntry({ from, type: "in", text });

  if (!sessions[from]) {
    sessions[from] = {
      state: STATE.AWAIT_NAME,
      name: "",
      regNo: "",
      documents: ""
    };
    botReply(from, "Welcome! Please provide your full name or registration number.");
    refreshStats();
    return;
  }

  const session = sessions[from];

  if (session.state === STATE.AWAIT_NAME) {
    const gotName = text.replace(/^my name is\s*/i, "").trim();
    session.name = gotName || text;
    session.regNo = `REG-${Date.now().toString().slice(-6)}`;
    session.state = STATE.AWAIT_DOCS;
    botReply(from, `Thanks, ${session.name}. Now please send your documents list (e.g. ID card, Passport, birth certificate).`);
    refreshStats();
    return;
  }

  if (session.state === STATE.AWAIT_DOCS) {
    session.documents = text;
    session.state = STATE.COMPLETE;
    addRecord({ name: session.name || "Unknown", regNo: session.regNo, docs: session.documents, sender: from });
    botReply(from, `Thank you ${session.name}. Your file has been created under Reg No: ${session.regNo}.`);
    refreshStats();
    return;
  }

  if (session.state === STATE.COMPLETE) {
    botReply(from, "Your registration already exists. Use the search on the right to locate your file.");
  }
}

webhookForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const payload = {
    from: document.getElementById("sender").value.trim(),
    text: document.getElementById("message").value.trim(),
  };

  receiveWhatsAppEvent(payload);
  event.target.reset();
});

searchInput.addEventListener("input", (event) => {
  refreshRecordList(event.target.value);
});

recordListEl.addEventListener("click", (event) => {
  const target = event.target;
  if (target.matches(".action-validate")) {
    const id = target.dataset.id;
    setRecordStatus(id, "Validated");
    alert("Record sent to validation.");
  }

  if (target.matches(".action-print")) {
    const id = target.dataset.id;
    const record = records.find((r) => r.id === id);
    if (record) {
      const printable = `Name: ${record.name}\nReg No: ${record.regNo}\nDocuments: ${record.documents}\nStatus: ${record.status}`;
      console.log("Print output:\n", printable);
      alert("Print queued. Check console for demo output.");
    }
  }
});

// Initialize UI
refreshRecordList();
refreshStats();


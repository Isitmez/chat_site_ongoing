// ── State ──────────────────────────────────────────────────────────────────
let ws;
let myUsername;
let currentRoom = null;
let isAdmin = false;
let inCall = false;
let localStream = null;
let audioCtx = null;
let gainNode = null;
let peers = {};
let voiceUsers = new Set();
let silenceInterval = null;
let isReconnecting = false;
let reconnectTimer = null;
let lastRoomName = null;

const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }];
const loginScreen = document.getElementById("login-screen");
const chatScreen = document.getElementById("chat-screen");
const usernameInput = document.getElementById("username-input");
const serverInput = document.getElementById("server-input");
const joinBtn = document.getElementById("join-btn");
const messagesDiv = document.getElementById("messages");
const msgInput = document.getElementById("msg-input");
const sendBtn = document.getElementById("send-btn");
const userLabel = document.getElementById("user-label");
const voiceBtn = document.getElementById("voice-btn");
const voiceBar = document.getElementById("voice-bar");
const voicePartic = document.getElementById("voice-participants");
const audioContainer = document.getElementById("audio-container");
const fileInput = document.getElementById("file-input");
const fileBtn = document.getElementById("file-btn");
const muteBtn = document.getElementById("mute-btn");
const usersList = document.getElementById("users-list");
const roomLabel = document.getElementById("room-label");
const typingBar = document.getElementById("typing-bar");
const roomsList = document.getElementById("rooms-list");
const newRoomBtn = document.getElementById("new-room-btn");
const newroomOverlay = document.getElementById("newroom-modal-overlay");
const newroomClose = document.getElementById("newroom-modal-close");
const newroomInput = document.getElementById("newroom-input");
const newroomCreate = document.getElementById("newroom-create-btn");
const audioSettingsBtn = document.getElementById("audio-settings-btn");
const audioModalOverlay = document.getElementById("audio-modal-overlay");
const audioModalClose = document.getElementById("audio-modal-close");
const micSelect = document.getElementById("mic-select");
const speakerSelect = document.getElementById("speaker-select");
const micVolumeSlider = document.getElementById("mic-volume");
const micVolumeLabel = document.getElementById("mic-volume-label");


const savedServer = localStorage.getItem("chatServerUrl");
if (savedServer) {
    serverInput.value = savedServer;
    document.getElementById("server-details").open = true;
}
function handleDisconnect() {
    if (isReconnecting) return;
    isReconnecting = true;

    if (inCall) stopVoice();

    addMessage("⚠️ Connection lost. Attempting to reconnect...", "system");

    if (!document.getElementById("server-status-overlay")) {
        const overlay = document.createElement("div");
        overlay.id = "server-status-overlay";
        overlay.style.position = "absolute";
        overlay.style.top = "0";
        overlay.style.left = "0";
        overlay.style.width = "100%";
        overlay.style.backgroundColor = "var(--danger, #ff4444)";
        overlay.style.color = "white";
        overlay.style.textAlign = "center";
        overlay.style.padding = "5px";
        overlay.style.fontSize = "12px";
        overlay.style.fontWeight = "bold";
        overlay.style.zIndex = "1000";
        overlay.textContent = "Offline - Reconnecting...";
        document.getElementById("chat-screen").appendChild(overlay);
    }

    clearInterval(reconnectTimer);
    reconnectTimer = setInterval(() => {
        if (!myUsername) return clearInterval(reconnectTimer); // User never logged in
        joinChat(); // Re-initiate connection
    }, 2500); // Try every 2.5 seconds
}

function now() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function addMessage(text, type) {
    const div = document.createElement("div");
    div.classList.add("message");
    if (type) div.classList.add(type);

    const span = document.createElement("span");
    span.classList.add("msg-text");
    span.textContent = text;
    div.appendChild(span);

    if (type !== "system") {
        const time = document.createElement("span");
        time.classList.add("msg-time");
        time.textContent = now();
        div.appendChild(time);

        const copyBtn = document.createElement("button");
        copyBtn.classList.add("copy-btn");
        copyBtn.textContent = "📋";
        copyBtn.title = "Copy";
        copyBtn.addEventListener("click", () => {
            navigator.clipboard.writeText(text).then(() => {
                copyBtn.textContent = "✓";
                setTimeout(() => { copyBtn.textContent = "📋"; }, 1200);
            });
        });
        div.appendChild(copyBtn);
    }

    messagesDiv.appendChild(div);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

function updateUserList(csv) {
    usersList.innerHTML = "";
    if (!csv) return;
    csv.split(",").filter(Boolean).forEach(entry => {
        const isAdminUser = entry.endsWith("(admin)");
        const name = entry.replace("(admin)", "");
        const li = document.createElement("li");
        const nameSpan = document.createElement("span");
        nameSpan.textContent = (isAdminUser ? "👑 " : "") + name;
        li.appendChild(nameSpan);

        if (isAdmin && name !== myUsername) {
            const kick = document.createElement("button");
            kick.classList.add("kick-btn");
            kick.textContent = "✕";
            kick.title = "Kick " + name;
            kick.addEventListener("click", () => {
                if (confirm("Kick " + name + "?")) ws.send("__KICK__:" + name);
            });
            li.appendChild(kick);
        }
        usersList.appendChild(li);
    });
}

function updateRoomList(csv) {
    roomsList.innerHTML = "";
    if (!csv) return;
    csv.split(",").filter(Boolean).forEach(entry => {
        // Format: roomname(count)[A:adminname]
        const match = entry.match(/^(.+?)\((\d+)\)/);
        if (!match) return;
        const name = match[1];
        const count = match[2];

        const li = document.createElement("li");
        li.dataset.room = name;
        if (name === currentRoom) li.classList.add("active");

        const nameSpan = document.createElement("span");
        nameSpan.textContent = "# " + name;
        li.appendChild(nameSpan);

        const countSpan = document.createElement("span");
        countSpan.classList.add("room-count");
        countSpan.textContent = count;
        li.appendChild(countSpan);

        li.addEventListener("click", () => joinRoom(name));
        roomsList.appendChild(li);
    });
}

function joinRoom(name) {
    if (name === currentRoom) return;
    // Leave voice if changing rooms
    if (inCall) stopVoice();
    messagesDiv.innerHTML = "";
    ws.send("__JOINROOM__:" + name);
}

function createRoom(name) {
    if (!name) return;
    ws.send("__CREATEROOM__:" + name);
    newroomOverlay.classList.remove("open");
    newroomInput.value = "";
}

function setAdminMode(val) {
    isAdmin = val;
    if (val) {
        document.body.classList.add("is-admin");
    } else {
        document.body.classList.remove("is-admin");
    }
}

newRoomBtn.addEventListener("click", () => { newroomOverlay.classList.add("open"); newroomInput.focus(); });
newroomClose.addEventListener("click", () => newroomOverlay.classList.remove("open"));
newroomOverlay.addEventListener("click", e => { if (e.target === newroomOverlay) newroomOverlay.classList.remove("open"); });
newroomCreate.addEventListener("click", () => createRoom(newroomInput.value.trim()));
newroomInput.addEventListener("keydown", e => { if (e.key === "Enter") createRoom(newroomInput.value.trim()); });

async function populateAudioDevices() {
    try { await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (_) { }
    const devices = await navigator.mediaDevices.enumerateDevices();
    micSelect.innerHTML = "";
    speakerSelect.innerHTML = "";
    devices.forEach(d => {
        if (d.kind === "audioinput") {
            const opt = document.createElement("option");
            opt.value = d.deviceId;
            opt.textContent = d.label || "Microphone " + (micSelect.length + 1);
            micSelect.appendChild(opt);
        }
        if (d.kind === "audiooutput") {
            const opt = document.createElement("option");
            opt.value = d.deviceId;
            opt.textContent = d.label || "Speaker " + (speakerSelect.length + 1);
            speakerSelect.appendChild(opt);
        }
    });
}

audioSettingsBtn.addEventListener("click", () => { populateAudioDevices(); audioModalOverlay.classList.add("open"); });
audioModalClose.addEventListener("click", () => audioModalOverlay.classList.remove("open"));
audioModalOverlay.addEventListener("click", e => { if (e.target === audioModalOverlay) audioModalOverlay.classList.remove("open"); });

micVolumeSlider.addEventListener("input", () => {
    micVolumeLabel.textContent = micVolumeSlider.value + "%";
    if (gainNode) gainNode.gain.value = micVolumeSlider.value / 100;
});

speakerSelect.addEventListener("change", () => {
    audioContainer.querySelectorAll("audio").forEach(a => {
        if (typeof a.setSinkId === "function") a.setSinkId(speakerSelect.value).catch(() => { });
    });
});
joinBtn.addEventListener("click", joinChat);
usernameInput.addEventListener("keydown", e => { if (e.key === "Enter") joinChat(); });

function joinChat() {
    myUsername = usernameInput.value.trim();
    if (!myUsername) return;

    const customServer = serverInput.value.trim();
    let wsUrl;
    if (customServer) {
        wsUrl = customServer.replace(/\/ws$/, "") + "/ws";
        localStorage.setItem("chatServerUrl", customServer);
    } else {
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        wsUrl = `${proto}//${window.location.host}/ws`;
        localStorage.removeItem("chatServerUrl");
    }

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        isReconnecting = false;
        clearInterval(reconnectTimer);
        document.getElementById("server-status-overlay")?.remove();

        ws.send(myUsername);
        loginScreen.style.display = "none";
        chatScreen.style.display = "flex";
        userLabel.textContent = "You: " + myUsername;

        if (lastRoomName) {
            ws.send("__JOINROOM__:" + lastRoomName);
            addMessage("Reconnected successfully!", "system");
        } else {
            addMessage("Welcome! Select a room from the sidebar or create one.", "system");
        }
    };

    ws.onmessage = e => handleMessage(e.data);
    ws.onclose = () => handleDisconnect();
    ws.onerror = () => handleDisconnect();
    let typingTimer = null;
    let isTypingFlag = false;
    msgInput.addEventListener("input", () => {
        if (!isTypingFlag && currentRoom) {
            isTypingFlag = true;
            ws.send("__TYPING__:" + myUsername);
        }
        clearTimeout(typingTimer);
        typingTimer = setTimeout(() => { isTypingFlag = false; }, 2000);
    });
}


function handleMessage(raw) {
    if (raw.startsWith("__SIG__:")) { handleSignal(raw.substring(8)); return; }
    if (raw.startsWith("__FILE__:")) { handleFileMessage(raw.substring(9)); return; }
    if (raw.startsWith("__USERS__:")) { updateUserList(raw.substring(10)); return; }
    if (raw.startsWith("__ROOMLIST__:")) { updateRoomList(raw.substring(12)); return; }
    if (raw.startsWith("__ROOMNAME__:")) {
        currentRoom = raw.substring(13);
        lastRoomName = currentRoom; // Save for auto-reconnect
        roomLabel.textContent = "#" + currentRoom;
        document.querySelectorAll("#rooms-list li").forEach(li => {
            li.classList.toggle("active", li.dataset.room === currentRoom);
        });
        return;
    }
    if (raw.startsWith("__ADMIN__:")) {
        setAdminMode(raw.substring(10) === "1");
        return;
    }
    if (raw.startsWith("__KICKED__:")) {
        const fromRoom = raw.substring(11);
        addMessage("⚡ You were removed from #" + fromRoom + ".", "system");
        currentRoom = null;
        roomLabel.textContent = "#—";
        setAdminMode(false);
        messagesDiv.innerHTML = "";
        addMessage("Welcome! Select a room from the sidebar or create one.", "system");
        return;
    }
    if (raw.startsWith("__ERROR__:")) { addMessage("⚠️ " + raw.substring(10), "system"); return; }
    if (raw.startsWith("__TYPING__:")) {
        const typer = raw.substring(11);
        typingBar.textContent = typer + " is typing...";
        clearTimeout(typingBar._timer);
        typingBar._timer = setTimeout(() => { typingBar.textContent = ""; }, 2500);
        return;
    }

    if (raw.startsWith("[" + myUsername + "]:")) {
        addMessage(raw, "own");
    } else {
        addMessage(raw, null);
    }
}
sendBtn.addEventListener("click", sendMessage);
msgInput.addEventListener("keydown", e => { if (e.key === "Enter") sendMessage(); });

function sendMessage() {
    const text = msgInput.value.trim();
    if (!text || !ws || ws.readyState !== WebSocket.OPEN) return;
    if (!currentRoom) { addMessage("⚠️ Join a room first!", "system"); return; }
    ws.send(text);
    msgInput.value = "";
}


const MAX_FILE_MB = 10;
fileBtn.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;
    if (!currentRoom) { addMessage("⚠️ Join a room first!", "system"); return; }
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
        addMessage("⚠️ File too large (max 10MB).", "system");
        fileInput.value = "";
        return;
    }
    const reader = new FileReader();
    reader.onload = () => {
        const b64 = reader.result.split(",")[1];
        const payload = JSON.stringify({ name: file.name, mime: file.type, size: file.size, data: b64, from: myUsername });
        ws.send("__FILE__:" + payload);
    };
    reader.readAsDataURL(file);
    fileInput.value = "";
});

function handleFileMessage(json) {
    try {
        const f = JSON.parse(json);
        const isOwn = f.from === myUsername;
        const sizeMB = (f.size / (1024 * 1024)).toFixed(2) + " MB";
        const card = document.createElement("div");
        card.classList.add("file-card");
        if (isOwn) card.classList.add("own");

        const sender = document.createElement("div");
        sender.classList.add("file-card-meta");
        sender.textContent = isOwn ? "You sent a file:" : f.from + " sent a file:";
        const name = document.createElement("div");
        name.classList.add("file-card-name");
        name.textContent = "📄 " + f.name;
        const meta = document.createElement("div");
        meta.classList.add("file-card-meta");
        meta.textContent = sizeMB;
        const dlBtn = document.createElement("button");
        dlBtn.classList.add("file-card-dl");
        dlBtn.textContent = "⬇️ Download";
        dlBtn.addEventListener("click", () => {
            const a = document.createElement("a");
            a.href = "data:" + f.mime + ";base64," + f.data;
            a.download = f.name;
            a.click();
        });
        card.appendChild(sender);
        card.appendChild(name);
        card.appendChild(meta);
        card.appendChild(dlBtn);
        messagesDiv.appendChild(card);
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    } catch (_) { }
}
voiceBtn.addEventListener("click", () => { if (!inCall) startVoice(); else stopVoice(); });

function updateVoiceBar() {
    if (voiceUsers.size === 0) {
        voiceBar.style.display = "none";
    } else {
        voiceBar.style.display = "flex";
        voicePartic.textContent = [...voiceUsers].join(", ");
    }
}

async function startVoice() {
    if (!currentRoom) { addMessage("⚠️ Join a room first!", "system"); return; }
    const selectedMic = micSelect.value || undefined;
    try {
        localStream = await navigator.mediaDevices.getUserMedia({
            audio: selectedMic ? { deviceId: { exact: selectedMic } } : true,
            video: false
        });
    } catch {
        addMessage("⚠️ Microphone access denied.", "system");
        return;
    }

    audioCtx = new AudioContext();
    const source = audioCtx.createMediaStreamSource(localStream);
    gainNode = audioCtx.createGain();
    gainNode.gain.value = micVolumeSlider.value / 100;
    const dest = audioCtx.createMediaStreamDestination();
    source.connect(gainNode);
    gainNode.connect(dest);
    localStream = dest.stream;

    const SILENCE_TIMEOUT_SEC = 120;
    const SILENCE_WARN_SEC = 30;
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    gainNode.connect(analyser);
    const silenceData = new Uint8Array(analyser.fftSize);
    let silenceSeconds = 0;
    let warnShown = false;

    silenceInterval = setInterval(() => {
        analyser.getByteTimeDomainData(silenceData);
        const isSilent = silenceData.every(v => Math.abs(v - 128) < 6);
        if (isSilent) {
            silenceSeconds++;
            const remaining = SILENCE_TIMEOUT_SEC - silenceSeconds;
            if (remaining === SILENCE_WARN_SEC && !warnShown) {
                warnShown = true;
                addMessage("⏰ No audio detected — leaving voice in 30 seconds.", "system");
            }
            if (silenceSeconds >= SILENCE_TIMEOUT_SEC) {
                addMessage("🔇 Disconnected from voice (2 min silence).", "system");
                stopVoice();
            }
        } else {
            silenceSeconds = 0;
            warnShown = false;
        }
    }, 1000);

    inCall = true;
    voiceUsers.add(myUsername);
    updateVoiceBar();
    voiceBtn.textContent = "🔴 Leave Voice";
    voiceBtn.classList.add("active");
    muteBtn.style.display = "inline-flex";
    muteBtn.textContent = "🎤";
    muteBtn.classList.remove("muted");
    addMessage("🎙️ You joined the voice call.", "system");
    sendSignal({ type: "voice-join", from: myUsername });
}

function stopVoice() {
    inCall = false;
    if (silenceInterval) { clearInterval(silenceInterval); silenceInterval = null; }
    for (const user in peers) peers[user].close();
    peers = {};
    if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
    if (audioCtx) { audioCtx.close(); audioCtx = null; gainNode = null; }
    audioContainer.innerHTML = "";
    voiceUsers.delete(myUsername);
    updateVoiceBar();
    voiceBtn.textContent = "🎙️ Join Voice";
    voiceBtn.classList.remove("active");
    muteBtn.style.display = "none";
    addMessage("You left the voice call.", "system");
    sendSignal({ type: "voice-leave", from: myUsername });
}

muteBtn.addEventListener("click", () => {
    if (!localStream) return;
    const enabled = localStream.getAudioTracks()[0].enabled;
    localStream.getAudioTracks().forEach(t => t.enabled = !enabled);
    muteBtn.textContent = enabled ? "🔇" : "🎤";
    muteBtn.classList.toggle("muted", enabled);
    muteBtn.title = enabled ? "Unmute" : "Mute";
});
function sendSignal(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send("__SIG__:" + JSON.stringify(obj));
}

async function handleSignal(json) {
    let sig;
    try { sig = JSON.parse(json); } catch { return; }
    const { type, from } = sig;

    if (type === "voice-join") {
        voiceUsers.add(from);
        updateVoiceBar();
        if (inCall) await callUser(from);
        return;
    }
    if (type === "voice-leave") {
        voiceUsers.delete(from);
        updateVoiceBar();
        if (peers[from]) { peers[from].close(); delete peers[from]; }
        const el = document.getElementById("audio-" + from);
        if (el) el.remove();
        return;
    }

    if (!inCall) return;

    if (type === "offer") {
        const pc = createPeer(from);
        await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSignal({ type: "answer", from: myUsername, to: from, sdp: answer });
    } else if (type === "answer" && peers[from]) {
        await peers[from].setRemoteDescription(new RTCSessionDescription(sig.sdp));
    } else if (type === "ice" && peers[from]) {
        await peers[from].addIceCandidate(new RTCIceCandidate(sig.candidate));
    }
}

async function callUser(target) {
    const pc = createPeer(target);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    sendSignal({ type: "offer", from: myUsername, to: target, sdp: offer });
}

function createPeer(username) {
    if (peers[username]) { peers[username].close(); }
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    peers[username] = pc;

    if (localStream) localStream.getTracks().forEach(t => pc.addTrack(t, localStream));

    pc.onicecandidate = e => {
        if (e.candidate) sendSignal({ type: "ice", from: myUsername, to: username, candidate: e.candidate });
    };
    pc.ontrack = e => {
        let audio = document.getElementById("audio-" + username);
        if (!audio) {
            audio = document.createElement("audio");
            audio.id = "audio-" + username;
            audio.autoplay = true;
            audioContainer.appendChild(audio);
        }
        audio.srcObject = e.streams[0];
        if (speakerSelect.value && typeof audio.setSinkId === "function") {
            audio.setSinkId(speakerSelect.value).catch(() => { });
        }
    };
    return pc;
}

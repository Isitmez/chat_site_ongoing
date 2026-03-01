<div align="center">
  <img src="docs/screenshots/01-login.png" alt="Chat App Logo" width="120">
  <h1>💬 Chat App — Spring Boot WebSocket</h1>
  <p>Real-time chat application with rooms, P2P voice calls, file sharing, and robust admin controls.<br><i>Zero plugins, zero downloads — everything runs purely in the browser.</i></p>
</div>

---

## 🚀 How It Works (The Core Concept)

One of the biggest advantages of this architecture is that **only the host (you) needs to download or run any code.**

1. **The Host (Server):** Runs the Java Spring Boot application (`start_server.bat`). This starts the server on your local machine.
2. **The Tunnel (Optional but Recommended):** You use a service like **Cloudflare Tunnel** to expose your server securely to the internet (e.g., `https://my-chat.trycloudflare.com`).
3. **The Clients (Everyone Else):** Your friends or users **do not download anything**. They simply open the URL in Chrome, Safari, or their phone's browser, type a username, and start chatting instantly.

---

## 📸 Interface Preview

<div align="center">
  <img src="docs/screenshots/02-lobby.png" width="48%" alt="Main Lobby">
</div>

---

## ✨ Features Checklist

- [x] **Zero-Install Client** — 100% browser-based clients via Vanilla JS and HTML5.
- [x] **Auto-Reconnect System** — Seamlessly recovers dropped connections and places users back in their active room.
- [x] **Room Architecture** — Max 10 dynamic rooms. Isolated chat environments.
- [x] **Peer-to-Peer Voice** — Built-in low-latency audio using `WebRTC`.
- [x] **Admin Privileges** — Room creators are admins. They can kick disruptive users 👑.
- [x] **File Sharing** — Base64 WebSockets payload transfer (Up to 10MB limits).
- [x] **Smart Notifications** — "User is typing..." presence indicators and status events.
- [x] **Dynamic Audio Controls** — Hot-swap microphones, speakers, and adjust local volume.
- [x] **Live Admin Panel** — A standalone host control center to manage the server URL without restarting.

---

## 🛠️ Server Admin Panel

We include a standalone server administration panel accessible exclusively by the host at `http://localhost:8080/admin.html` (or your raw deployment IP).

<div align="center">
  <img src="file:///C:/Users/Slayer/.gemini/antigravity/brain/f26cc62f-4569-42c5-b20c-527a6846dd1e/admin_panel_demo_1772355588905.webp" width="80%" alt="Admin Panel Live Demo">
</div>

### Why do we need this panel?
Clients need to know where to connect the WebSocket (e.g., `wss://my-chat-app.com/ws`). Instead of hardcoding this into your JavaScript or recompiling the app every time your Cloudflare IP changes, you use the panel.
1. Enter your new web address.
2. Click **Save**.
3. The server updates `server-config.json` instantly. New clients connect flawlessly.

The panel also gives you a **Live Dashboard** showing active room counts and concurrent connected users.

---

## 🚀 Getting Started (For the Host)

### Prerequisites
- **Java (JDK) 17+**
- **Maven 3.9+** (Must be on system PATH)

### Quick Start (Windows)
1. Double-click **`start_server.bat`**. This automatically compiles the code using Maven and launches the Spring Boot embedded Tomcat server.
2. Open your browser and go to `http://localhost:8080`.
3. To configure your live domain URL, go to `http://localhost:8080/admin.html`.

### Quick Start (Linux/VPS/Mac)
```bash
# 1. Compile the project into a single executable JAR
mvn clean package -DskipTests

# 2. Run the server
java -jar target/chat-app-1.0.0.jar
```

---

## ☁️ Public Exposure (Cloudflare Tunnel)

To allow friends to connect to your local PC without port-forwarding your router:

1. Install Cloudflared.
2. Run this terminal command:
   ```bash
   cloudflared tunnel --url http://localhost:8080
   ```
3. Cloudflare gives you a temporary URL: `https://xxxx.trycloudflare.com`
4. **Important**: Go to your local Admin Panel (`http://localhost:8080/admin.html`), paste the Cloudflare URL, and hit Save.
5. Send the link to your friends!

> **⚠️ WebRTC (Voice Calls) Note:**
> Browsers (Chrome, iOS Safari) strictly require a secure origin (`HTTPS`) to allow microphone access. Therefore, if you plan to use voice calls, you *must* access the app via a secure tunnel (like Cloudflare) or a proper VPS with SSL certificates. Voice will not work over raw, unencrypted HTTP.

---

## 🗂️ Project Architecture

```text
chat-app/
├── pom.xml                              ← Maven dependencies (Spring Boot 3.2)
├── start_server.bat                     ← Quick launch script
└── src/main/
    ├── java/com/chatapp/
    │   ├── ChatApplication.java         ← Spring Boot Entry point
    │   ├── WebSocketConfig.java         ← Configures /ws endpoint with 15MB buffer
    │   ├── AdminController.java         ← REST API backend for the admin panel
    │   └── ChatHandler.java             ← Core WebSockets: Routing, signaling, logic
    └── resources/static/
        ├── index.html                   ← Main Chat UI (Login + 3-column layout)
        ├── admin.html                   ← Host Admin Panel UI
        ├── style.css                    ← Variables and component styling
        └── app.js                       ← WebSocket/WebRTC implementation
```

---

## 🔮 Future Improvements / Roadmap

- [ ] **Database Integration**: Currently, everything (Users, Rooms, Messages) is in-memory. If the server shuts down, history is cleared. Plugging in a lightweight SQLite or H2 database could persist rooms.
- [ ] **Video Calls**: Upgrading the WebRTC payload to support both audio and video tracks.

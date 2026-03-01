package com.chatapp;

import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.stream.Collectors;

@Component
public class ChatHandler extends TextWebSocketHandler {

    private static final String LOBBY = "__lobby__";
    private static final int MAX_ROOMS = 10;

    private final Map<String, List<WebSocketSession>> rooms = new ConcurrentHashMap<>();
    private final Map<String, String> roomAdmins = new ConcurrentHashMap<>(); // room → admin username

    private String getRoom(WebSocketSession s) {
        return (String) s.getAttributes().getOrDefault("room", LOBBY);
    }

    private String getUsername(WebSocketSession s) {
        return (String) s.getAttributes().getOrDefault("username", "Anonymous");
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        session.getAttributes().put("username", "Anonymous");
        session.getAttributes().put("room", LOBBY);
        rooms.computeIfAbsent(LOBBY, k -> new CopyOnWriteArrayList<>()).add(session);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        String room = getRoom(session);
        String username = getUsername(session);
        leaveRoom(session, room, username, true);
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
        String payload = message.getPayload();
        String username = getUsername(session);
        String room = getRoom(session);

        if (username.equals("Anonymous") && !payload.startsWith("__")) {
            username = payload.trim();
            session.getAttributes().put("username", username);
            sendTo(session, buildRoomList());
            sendTo(session, "__ADMIN__:0");
            return;
        }

        if (payload.startsWith("__CREATEROOM__:")) {
            String newRoom = payload.substring(15).trim();
            if (newRoom.isEmpty())
                return;
            long roomCount = rooms.keySet().stream().filter(k -> !k.equals(LOBBY)).count();
            if (roomCount >= MAX_ROOMS) {
                sendTo(session, "__ERROR__:Room limit reached (max " + MAX_ROOMS + ")");
                return;
            }
            if (rooms.containsKey(newRoom)) {
                sendTo(session, "__ERROR__:Room '" + newRoom + "' already exists");
                return;
            }
            switchRoom(session, username, room, newRoom);
            roomAdmins.put(newRoom, username);
            sendTo(session, "__ADMIN__:1");
            broadcastRoomList();
        } else if (payload.startsWith("__JOINROOM__:")) {
            String target = payload.substring(13).trim();
            if (target.isEmpty() || target.equals(room))
                return;
            if (!rooms.containsKey(target)) {
                sendTo(session, "__ERROR__:Room does not exist");
                return;
            }
            switchRoom(session, username, room, target);
            boolean isAdminUser = username.equals(roomAdmins.get(target));
            sendTo(session, "__ADMIN__:" + (isAdminUser ? "1" : "0"));
        } else if (payload.startsWith("__KICK__:")) {
            String target = payload.substring(9).trim();
            if (!username.equals(roomAdmins.get(room)))
                return;
            List<WebSocketSession> members = rooms.getOrDefault(room, List.of());
            members.stream()
                    .filter(s -> getUsername(s).equals(target))
                    .findFirst()
                    .ifPresent(victim -> {
                        sendTo(victim, "__KICKED__:" + room);
                        switchRoom(victim, target, room, LOBBY);
                    });
            broadcastRoom("⚡ " + target + " was removed by admin.", room);
            broadcastUserList(room);
        } else if (payload.startsWith("__SIG__:")) {
            broadcastRoomExcept(payload, room, session);
        } else if (payload.startsWith("__FILE__:")) {
            broadcastRoom(payload, room);
        } else if (payload.startsWith("__TYPING__:")) {
            broadcastRoomExcept(payload, room, session);
        } else {
            if (room.equals(LOBBY))
                return;
            String formatted = "[" + username + "]: " + payload;
            System.out.println("#" + room + " " + formatted);
            broadcastRoom(formatted, room);
        }

    }

    private void switchRoom(WebSocketSession session, String username, String fromRoom, String toRoom) {
        leaveRoom(session, fromRoom, username, false);
        session.getAttributes().put("room", toRoom);
        rooms.computeIfAbsent(toRoom, k -> new CopyOnWriteArrayList<>()).add(session);
        broadcastRoom("🟢 " + username + " joined!", toRoom);
        broadcastUserList(toRoom);
        sendTo(session, "__ROOMNAME__:" + toRoom);

        if (!toRoom.equals(LOBBY)) {
            roomAdmins.computeIfAbsent(toRoom, k -> username);
        }
    }

    private void leaveRoom(WebSocketSession session, String room, String username, boolean broadcast) {
        List<WebSocketSession> members = rooms.get(room);
        if (members != null) {
            members.remove(session);
            if (members.isEmpty() && !room.equals(LOBBY)) {
                rooms.remove(room);
                roomAdmins.remove(room);
                broadcastRoomList();
                return;
            }
        }
        if (broadcast && !room.equals(LOBBY)) {
            broadcastRoom("🔴 " + username + " left.", room);
            // Transfer admin if needed
            if (username.equals(roomAdmins.get(room))) {
                members = rooms.get(room);
                if (members != null && !members.isEmpty()) {
                    String newAdmin = getUsername(members.get(0));
                    roomAdmins.put(room, newAdmin);
                    sendTo(members.get(0), "__ADMIN__:1");
                    broadcastRoom("👑 " + newAdmin + " is now admin.", room);
                }
            }
            broadcastUserList(room);
            broadcastRoomList();
        }
    }

    private String buildRoomList() {
        String list = rooms.entrySet().stream()
                .filter(e -> !e.getKey().equals(LOBBY))
                .sorted(Map.Entry.comparingByKey())
                .map(e -> {
                    long count = e.getValue().stream()
                            .filter(s -> !getUsername(s).equals("Anonymous")).count();
                    boolean hasAdmin = roomAdmins.containsKey(e.getKey());
                    return e.getKey() + "(" + count + ")" + (hasAdmin ? "[A:" + roomAdmins.get(e.getKey()) + "]" : "");
                })
                .collect(Collectors.joining(","));
        return "__ROOMLIST__:" + list;
    }

    private void broadcastRoomList() {
        String msg = buildRoomList();
        rooms.values().forEach(members -> members.forEach(s -> sendTo(s, msg)));
    }

    private void broadcastUserList(String room) {
        List<WebSocketSession> members = rooms.getOrDefault(room, List.of());
        String adminName = roomAdmins.getOrDefault(room, "");
        String users = members.stream()
                .map(s -> {
                    String u = getUsername(s);
                    return u.equals(adminName) ? u + "(admin)" : u;
                })
                .filter(u -> !u.startsWith("Anonymous"))
                .collect(Collectors.joining(","));
        broadcastRoom("__USERS__:" + users, room);
    }

    private void broadcastRoom(String message, String room) {
        rooms.getOrDefault(room, List.of()).forEach(s -> sendTo(s, message));
    }

    private void broadcastRoomExcept(String message, String room, WebSocketSession sender) {
        rooms.getOrDefault(room, List.of()).stream()
                .filter(s -> !s.getId().equals(sender.getId()))
                .forEach(s -> sendTo(s, message));
    }

    private void sendTo(WebSocketSession session, String message) {
        try {
            if (session.isOpen())
                session.sendMessage(new TextMessage(message));
        } catch (Exception ignored) {
        }
    }

    public int getActiveRoomCount() {
        return (int) rooms.keySet().stream().filter(k -> !k.equals(LOBBY)).count();
    }

    public int getConnectedUserCount() {
        return (int) rooms.values().stream()
                .flatMap(List::stream)
                .map(s -> (String) s.getAttributes().getOrDefault("username", "Anonymous"))
                .filter(u -> !u.equals("Anonymous"))
                .distinct()
                .count();
    }
}

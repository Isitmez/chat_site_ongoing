package com.chatapp;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.io.File;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/admin")
public class AdminController {

    private static final String CONFIG_FILE = "server-config.json";
    private static final int SERVER_PORT = 8080;
    private static final int MAX_ROOMS = 10;
    private final ObjectMapper mapper = new ObjectMapper();

    @Autowired
    private ChatHandler chatHandler;

    @GetMapping("/config")
    public ResponseEntity<Map<String, Object>> getConfig() {
        Map<String, Object> cfg = loadConfig();
        cfg.put("port", SERVER_PORT);
        cfg.put("maxRooms", MAX_ROOMS);
        cfg.put("activeRooms", chatHandler.getActiveRoomCount());
        cfg.put("connectedUsers", chatHandler.getConnectedUserCount());
        return ResponseEntity.ok(cfg);
    }

    @PostMapping("/config")
    public ResponseEntity<Map<String, Object>> saveConfig(@RequestBody Map<String, Object> body) {
        Map<String, Object> cfg = new HashMap<>();
        cfg.put("serverUrl", body.getOrDefault("serverUrl", "").toString().trim());
        cfg.put("protocol", body.getOrDefault("protocol", "auto").toString());
        cfg.put("updatedAt", LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")));
        writeConfig(cfg);
        cfg.put("port", SERVER_PORT);
        cfg.put("maxRooms", MAX_ROOMS);
        cfg.put("activeRooms", chatHandler.getActiveRoomCount());
        cfg.put("connectedUsers", chatHandler.getConnectedUserCount());
        return ResponseEntity.ok(cfg);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> loadConfig() {
        try {
            File f = new File(CONFIG_FILE);
            if (f.exists())
                return mapper.readValue(f, Map.class);
        } catch (Exception ignored) {
        }
        Map<String, Object> defaults = new HashMap<>();
        defaults.put("serverUrl", "");
        defaults.put("protocol", "auto");
        defaults.put("updatedAt", "—");
        return defaults;
    }

    private void writeConfig(Map<String, Object> cfg) {
        try {
            mapper.writerWithDefaultPrettyPrinter().writeValue(new File(CONFIG_FILE), cfg);
        } catch (Exception ignored) {
        }
    }
}

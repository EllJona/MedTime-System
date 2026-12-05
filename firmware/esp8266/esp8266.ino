/**
 * MedTime — ESP8266 (Mega+WiFi R3)
 * Wi‑Fi + HTTPS Functions + Serial bridge (supply / schedule / events)
 */
#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include <LittleFS.h>
#include <time.h>
#include "secrets.h"

#ifndef SERIAL_MEGA
#define SERIAL_MEGA Serial
#endif

static const uint32_t SYNC_INTERVAL_MS = 3000; // responde rápido a SUPPLY_START/ACK
static const uint32_t HEARTBEAT_INTERVAL_MS = 120000;

int knownVersion = 0;
unsigned long lastSync = 0;
unsigned long lastHeartbeat = 0;
unsigned long lastTimePush = 0;

struct PendingEvent {
  String event_id;
  String dose_id;
  String event_type;
  String occurred_at;
  int slot_index;
  bool used;
};

static const int QUEUE_SIZE = 32;
PendingEvent eventQueue[QUEUE_SIZE];

String newEventId() {
  return String(millis()) + "-" + String(ESP.getChipId(), HEX) + "-" + String(random(1000, 9999));
}

void queueEvent(const String& doseId, const String& type, const String& occurredAt, int slotIndex = -1) {
  for (int i = 0; i < QUEUE_SIZE; i++) {
    if (!eventQueue[i].used) {
      eventQueue[i].used = true;
      eventQueue[i].event_id = newEventId();
      eventQueue[i].dose_id = doseId;
      eventQueue[i].event_type = type;
      eventQueue[i].occurred_at = occurredAt;
      eventQueue[i].slot_index = slotIndex;
      return;
    }
  }
}

bool httpRequest(const String& method, const String& path, const String& body, String& out) {
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  String url = String(FUNCTIONS_BASE) + path;
  if (!http.begin(client, url)) return false;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Id", DEVICE_ID);
  http.addHeader("X-Device-Secret", DEVICE_SECRET);
  int code = method == "GET" ? http.GET() : http.POST(body);
  out = http.getString();
  http.end();
  return code >= 200 && code < 300;
}

String isoNow() {
  time_t now = time(nullptr);
  if (now < 100000) return String(millis());
  struct tm* t = gmtime(&now);
  char buf[32];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%S.000Z", t);
  return String(buf);
}

void pushTimeToMega() {
  time_t now = time(nullptr);
  if (now < 100000) return;
  struct tm* t = localtime(&now);
  unsigned long minutes = (unsigned long)t->tm_hour * 60UL + t->tm_min;
  StaticJsonDocument<96> doc;
  doc["cmd"] = "TIME";
  doc["minutes"] = minutes;
  serializeJson(doc, SERIAL_MEGA);
  SERIAL_MEGA.println();
}

void pushScheduleToMega(JsonArray doses, int version) {
  StaticJsonDocument<6144> doc;
  doc["cmd"] = "SCHEDULE";
  doc["version"] = version;
  JsonArray arr = doc.createNestedArray("doses");
  for (JsonObject d : doses) {
    JsonObject o = arr.createNestedObject();
    o["dose_id"] = d["dose_id"];
    o["scheduled_at"] = d["scheduled_at"];
    o["quantity"] = d["quantity"];
    o["unit"] = d["unit"];
    o["medication_name"] = d["medication_name"];
    if (!d["slot_index"].isNull()) o["slot_index"] = d["slot_index"];
  }
  serializeJson(doc, SERIAL_MEGA);
  SERIAL_MEGA.println();
}

void handlePendingCommand(JsonVariant cmd) {
  if (cmd.isNull()) return;
  const char* type = cmd["type"] | "";
  StaticJsonDocument<192> doc;
  if (strcmp(type, "SUPPLY_START") == 0) {
    doc["cmd"] = "SUPPLY_START";
    doc["count"] = cmd["count"] | 12;
  } else if (strcmp(type, "SUPPLY_ACK") == 0) {
    doc["cmd"] = "SUPPLY_ACK";
    doc["slot_index"] = cmd["slot_index"] | 0;
  } else if (strcmp(type, "SUPPLY_END") == 0) {
    doc["cmd"] = "SUPPLY_END";
  } else {
    return;
  }
  serializeJson(doc, SERIAL_MEGA);
  SERIAL_MEGA.println();
}

void doSync() {
  String out;
  String path = String("/deviceSync?known_version=0"); // sempre puxa pending_command
  if (!httpRequest("GET", path, "", out)) {
    SERIAL_MEGA.println("{\"cmd\":\"LOG\",\"msg\":\"sync_failed\"}");
    return;
  }

  StaticJsonDocument<8192> doc;
  if (deserializeJson(doc, out)) return;

  int version = doc["configuration_version"] | knownVersion;
  knownVersion = version;

  if (!doc["schedule"].isNull()) {
    JsonObject sch = doc["schedule"].as<JsonObject>();
    if (!sch["doses"].isNull()) {
      pushScheduleToMega(sch["doses"].as<JsonArray>(), version);
    }
    if (!sch["pending_command"].isNull()) {
      handlePendingCommand(sch["pending_command"]);
    }
  }
  if (!doc["pending_command"].isNull()) {
    handlePendingCommand(doc["pending_command"]);
  }
}

void flushEvents() {
  for (int i = 0; i < QUEUE_SIZE; i++) {
    if (!eventQueue[i].used) continue;
    StaticJsonDocument<512> body;
    body["event_id"] = eventQueue[i].event_id;
    if (eventQueue[i].dose_id.length()) body["dose_id"] = eventQueue[i].dose_id;
    body["event_type"] = eventQueue[i].event_type;
    String at = eventQueue[i].occurred_at;
    if (at.length() < 10) at = isoNow();
    body["occurred_at"] = at;
    if (eventQueue[i].slot_index >= 0) {
      JsonObject payload = body.createNestedObject("payload");
      payload["slot_index"] = eventQueue[i].slot_index;
    }
    String payload;
    serializeJson(body, payload);
    String out;
    if (httpRequest("POST", "/deviceEvents", payload, out)) {
      eventQueue[i].used = false;
    } else break;
  }
}

void doHeartbeat() {
  String out;
  httpRequest("POST", "/deviceHeartbeat", "{}", out);
}

void handleMegaLine(const String& line) {
  StaticJsonDocument<512> doc;
  if (deserializeJson(doc, line)) return;
  const char* cmd = doc["cmd"] | "";
  if (strcmp(cmd, "EVENT") == 0) {
    String doseId = doc["dose_id"] | "";
    String type = doc["event_type"] | "dose_released";
    String at = doc["occurred_at"] | "";
    int slot = doc["slot_index"] | -1;
    if (at.length() < 10) at = isoNow();
    queueEvent(doseId, type, at, slot);
    SERIAL_MEGA.println("{\"cmd\":\"ACK\",\"for\":\"EVENT\"}");
  } else if (strcmp(cmd, "ACK_SLOT") == 0) {
    int slot = doc["slot_index"] | 0;
    queueEvent("", "slot_loaded", isoNow(), slot);
  } else if (strcmp(cmd, "ALERT") == 0) {
    SERIAL_MEGA.println("{\"cmd\":\"ACK\",\"for\":\"ALERT\"}");
  }
}

void setup() {
  SERIAL_MEGA.begin(115200);
  delay(200);
  LittleFS.begin();

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) delay(250);

  configTime(-3 * 3600, 0, "pool.ntp.org", "time.nist.gov");
  SERIAL_MEGA.println("{\"cmd\":\"LOG\",\"msg\":\"esp_ready\"}");
  if (WiFi.status() == WL_CONNECTED) {
    doSync();
    doHeartbeat();
    pushTimeToMega();
  }
  lastSync = lastHeartbeat = lastTimePush = millis();
}

void loop() {
  static String line;
  while (SERIAL_MEGA.available()) {
    char c = SERIAL_MEGA.read();
    if (c == '\n') {
      handleMegaLine(line);
      line = "";
    } else if (c != '\r') {
      line += c;
      if (line.length() > 500) line = "";
    }
  }

  if (WiFi.status() == WL_CONNECTED) {
    flushEvents();
    if (millis() - lastSync > SYNC_INTERVAL_MS) {
      doSync();
      lastSync = millis();
    }
    if (millis() - lastHeartbeat > HEARTBEAT_INTERVAL_MS) {
      doHeartbeat();
      lastHeartbeat = millis();
    }
    if (millis() - lastTimePush > 60000) {
      pushTimeToMega();
      lastTimePush = millis();
    }
  }
}

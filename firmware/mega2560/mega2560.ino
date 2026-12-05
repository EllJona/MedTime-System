/**
 * MedTime — ATmega2560 (Mega+WiFi R3)
 * 1 roda 30 cunhas | MG996R contínuo | 2x SG90 | botão (supply / hold 3s)
 */
#include <Arduino.h>
#include <Servo.h>
#include <ArduinoJson.h>

#ifndef SERIAL_ESP
#define SERIAL_ESP Serial3
#endif

static const int PIN_WHEEL = 2;
static const int PIN_LID = 3;
static const int PIN_DUMP = 4;
static const int PIN_BUTTON = 8;
static const int PIN_SPEAKER = 7;

static const unsigned long WHEEL_STEP_MS = 350;
static const int WHEEL_RUN = 0;
static const int WHEEL_STOP = 90;
static const int LID_OPEN = 90;
static const int LID_CLOSED = 0;
static const int DUMP_OPEN = 90;
static const int DUMP_CLOSED = 0;
static const unsigned long HOLD_MS = 3000;
static const int MAX_SLOTS = 30;
static const int MAX_DOSES = 40;

enum Mode { MODE_IDLE, MODE_SUPPLY, MODE_DOSE_WAIT, MODE_DISPENSING };

Servo wheel;
Servo lid;
Servo dumpServo;

Mode mode = MODE_IDLE;
int supplyTarget = 0;
int supplyDone = 0;
int currentSlot = 0;
unsigned long g_clock_minutes = 0;
unsigned long buttonDownSince = 0;
bool buttonWasDown = false;

struct LocalDose {
  char dose_id[40];
  char med_name[40];
  char scheduled_at[32];
  uint8_t quantity;
  int8_t slot_index;
  bool pending;
  bool alerted;
};

LocalDose doses[MAX_DOSES];
int doseCount = 0;

void sendJson(const JsonDocument& doc) {
  serializeJson(doc, SERIAL_ESP);
  SERIAL_ESP.println();
}

void logMsg(const char* msg) {
  StaticJsonDocument<96> doc;
  doc["cmd"] = "LOG";
  doc["msg"] = msg;
  sendJson(doc);
}

void wheelStepOne() {
  wheel.write(WHEEL_RUN);
  delay(WHEEL_STEP_MS);
  wheel.write(WHEEL_STOP);
  delay(80);
  currentSlot = (currentSlot + 1) % MAX_SLOTS;
}

void openLid(bool openVal) { lid.write(openVal ? LID_OPEN : LID_CLOSED); }
void openDump(bool openVal) { dumpServo.write(openVal ? DUMP_OPEN : DUMP_CLOSED); }
bool buttonPressed() { return digitalRead(PIN_BUTTON) == LOW; }

unsigned long parseHourMinute(const char* iso) {
  const char* t = strchr(iso, 'T');
  if (!t) return 0;
  int hh = (t[1] - '0') * 10 + (t[2] - '0');
  int mm = (t[4] - '0') * 10 + (t[5] - '0');
  return (unsigned long)hh * 60UL + (unsigned long)mm;
}

void handleSchedule(JsonObject doc) {
  doseCount = 0;
  JsonArray arr = doc["doses"].as<JsonArray>();
  for (JsonObject d : arr) {
    if (doseCount >= MAX_DOSES) break;
    LocalDose& ld = doses[doseCount++];
    strncpy(ld.dose_id, d["dose_id"] | "", sizeof(ld.dose_id) - 1);
    ld.dose_id[sizeof(ld.dose_id) - 1] = 0;
    strncpy(ld.med_name, d["medication_name"] | "", sizeof(ld.med_name) - 1);
    ld.med_name[sizeof(ld.med_name) - 1] = 0;
    strncpy(ld.scheduled_at, d["scheduled_at"] | "", sizeof(ld.scheduled_at) - 1);
    ld.scheduled_at[sizeof(ld.scheduled_at) - 1] = 0;
    ld.quantity = (uint8_t)(d["quantity"] | 1);
    ld.slot_index = (int8_t)(d["slot_index"] | -1);
    ld.pending = true;
    ld.alerted = false;
  }
  logMsg("schedule_ok");
}

void endSupply() {
  openLid(false);
  mode = MODE_IDLE;
  StaticJsonDocument<96> doc;
  doc["cmd"] = "EVENT";
  doc["event_type"] = "supply_done";
  doc["occurred_at"] = String(millis());
  sendJson(doc);
  logMsg("supply_end");
}

void startSupply(int count) {
  if (count < 1) count = 1;
  if (count > MAX_SLOTS) count = MAX_SLOTS;
  supplyTarget = count;
  supplyDone = 0;
  mode = MODE_SUPPLY;
  openLid(true);
  logMsg("supply_start");
}

void ackSupplySlot() {
  if (mode != MODE_SUPPLY) return;
  StaticJsonDocument<128> doc;
  doc["cmd"] = "ACK_SLOT";
  doc["slot_index"] = supplyDone;
  sendJson(doc);
  supplyDone++;
  if (supplyDone < supplyTarget) wheelStepOne();
  else endSupply();
}

void dispenseDose(LocalDose& ld) {
  mode = MODE_DISPENSING;
  if (ld.slot_index >= 0) {
    int guard = 0;
    while (currentSlot != ld.slot_index && guard < MAX_SLOTS) {
      wheelStepOne();
      guard++;
    }
  }
  openDump(true);
  delay(800);
  openDump(false);

  StaticJsonDocument<256> doc;
  doc["cmd"] = "EVENT";
  doc["dose_id"] = ld.dose_id;
  doc["event_type"] = "dose_released";
  doc["slot_index"] = ld.slot_index;
  doc["occurred_at"] = String(millis());
  sendJson(doc);

  ld.pending = false;
  mode = MODE_IDLE;
}

void checkDueDoses() {
  if (mode == MODE_SUPPLY || mode == MODE_DISPENSING) return;
  if (g_clock_minutes == 0) return;

  for (int i = 0; i < doseCount; i++) {
    if (!doses[i].pending) continue;
    unsigned long due = parseHourMinute(doses[i].scheduled_at);
    if (g_clock_minutes >= due && g_clock_minutes <= due + 30) {
      mode = MODE_DOSE_WAIT;
      if (!doses[i].alerted) {
        StaticJsonDocument<192> doc;
        doc["cmd"] = "ALERT";
        doc["dose_id"] = doses[i].dose_id;
        doc["slot_index"] = doses[i].slot_index;
        sendJson(doc);
        doses[i].alerted = true;
      }
      return;
    }
  }
  if (mode == MODE_DOSE_WAIT) mode = MODE_IDLE;
}

LocalDose* currentDueDose() {
  for (int i = 0; i < doseCount; i++) {
    if (doses[i].pending && doses[i].alerted) return &doses[i];
  }
  return nullptr;
}

void handleLine(const String& line) {
  StaticJsonDocument<4096> doc;
  if (deserializeJson(doc, line)) return;
  const char* cmd = doc["cmd"] | "";
  if (strcmp(cmd, "SCHEDULE") == 0) handleSchedule(doc.as<JsonObject>());
  else if (strcmp(cmd, "SUPPLY_START") == 0) startSupply(doc["count"] | 12);
  else if (strcmp(cmd, "SUPPLY_ACK") == 0) ackSupplySlot();
  else if (strcmp(cmd, "SUPPLY_END") == 0) endSupply();
  else if (strcmp(cmd, "TIME") == 0) g_clock_minutes = doc["minutes"] | 0;
  else if (strcmp(cmd, "RELEASE") == 0) {
    const char* doseId = doc["dose_id"] | "";
    for (int i = 0; i < doseCount; i++) {
      if (strcmp(doses[i].dose_id, doseId) == 0) {
        dispenseDose(doses[i]);
        break;
      }
    }
  }
}

void pollButton() {
  bool down = buttonPressed();
  unsigned long now = millis();
  if (down && !buttonWasDown) buttonDownSince = now;

  if (!down && buttonWasDown) {
    unsigned long held = now - buttonDownSince;
    if (mode == MODE_SUPPLY && held < HOLD_MS) ackSupplySlot();
    else if (mode == MODE_DOSE_WAIT && held >= HOLD_MS) {
      LocalDose* d = currentDueDose();
      if (d) dispenseDose(*d);
    }
  }

  if (down && mode == MODE_DOSE_WAIT && (now - buttonDownSince) >= HOLD_MS) {
    LocalDose* d = currentDueDose();
    if (d) {
      buttonWasDown = false;
      dispenseDose(*d);
      return;
    }
  }
  buttonWasDown = down;
}

void setup() {
  SERIAL_ESP.begin(115200);
  pinMode(PIN_BUTTON, INPUT_PULLUP);
  pinMode(PIN_SPEAKER, OUTPUT);
  digitalWrite(PIN_SPEAKER, LOW);
  wheel.attach(PIN_WHEEL);
  lid.attach(PIN_LID);
  dumpServo.attach(PIN_DUMP);
  wheel.write(WHEEL_STOP);
  openLid(false);
  openDump(false);
  logMsg("mega_ready");
}

void loop() {
  static String line;
  while (SERIAL_ESP.available()) {
    char c = SERIAL_ESP.read();
    if (c == '\n') {
      handleLine(line);
      line = "";
    } else if (c != '\r') {
      line += c;
      if (line.length() > 1500) line = "";
    }
  }
  pollButton();
  checkDueDoses();
  delay(20);
}

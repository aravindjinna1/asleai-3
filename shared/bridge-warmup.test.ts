import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_BRIDGE_SESSION_KEY,
  doesBridgeModeConflictWithHeadless,
  isBlankOrNewTabUrl,
  isPrewarmedPageFresh,
  pickIdleSessionKeyToEvict,
  planProviderPageSelection,
  resolveBridgeSessionKey,
  shouldRunHeadlessBridge
} from "./bridge-warmup";

test("shouldRunHeadlessBridge defaults to silent background headless unless explicitly disabled", () => {
  assert.equal(shouldRunHeadlessBridge({}), true);
  assert.equal(shouldRunHeadlessBridge({ AI_BRIDGE_HEADLESS: "true" }), true);
  assert.equal(shouldRunHeadlessBridge({ AI_BRIDGE_HEADLESS: "false" }), false);
  assert.equal(shouldRunHeadlessBridge({ AI_BRIDGE_HEADLESS: "FALSE" }), false);
  assert.equal(shouldRunHeadlessBridge({ AI_BRIDGE_HEADLESS: "0" }), false);
  assert.equal(shouldRunHeadlessBridge({ AI_BRIDGE_HEADLESS: "no" }), false);
});

test("doesBridgeModeConflictWithHeadless detects switching between visible and background browser modes", () => {
  assert.equal(doesBridgeModeConflictWithHeadless("background-headless", false), true);
  assert.equal(doesBridgeModeConflictWithHeadless("background-headless", true), false);
  assert.equal(doesBridgeModeConflictWithHeadless("bridge-profile", true), true);
  assert.equal(doesBridgeModeConflictWithHeadless("default-profile", true), true);
  assert.equal(doesBridgeModeConflictWithHeadless("default-profile", false), false);
  assert.equal(doesBridgeModeConflictWithHeadless("cdp", true), false);
  assert.equal(doesBridgeModeConflictWithHeadless("cdp", false), false);
  assert.equal(doesBridgeModeConflictWithHeadless(null, false), false);
});

test("resolveBridgeSessionKey scopes workspace users and main-chat visitors cleanly", () => {
  assert.equal(resolveBridgeSessionKey({ userId: "u123" }), "user:u123");
  assert.equal(resolveBridgeSessionKey({ assistantSessionId: "tab-abc" }), "assistant:tab-abc");
  assert.equal(
    resolveBridgeSessionKey({ explicitKey: "custom:1", userId: "u123" }),
    "custom:1"
  );
  assert.equal(resolveBridgeSessionKey({}), DEFAULT_BRIDGE_SESSION_KEY);
});

test("isPrewarmedPageFresh respects TTL bounds", () => {
  const now = 1_000_000;
  assert.equal(isPrewarmedPageFresh(undefined, now), false);
  assert.equal(isPrewarmedPageFresh(now - 5_000, now, 60_000), true);
  assert.equal(isPrewarmedPageFresh(now - 65_000, now, 60_000), false);
});

test("pickIdleSessionKeyToEvict selects oldest idle unprotected session when capacity reached", () => {
  const sessions = [
    { key: "user:active", lastUsedAt: 100, busy: false, prewarming: false },
    { key: "user:busy", lastUsedAt: 50, busy: true, prewarming: false },
    { key: "user:old", lastUsedAt: 150, busy: false, prewarming: false },
    { key: "user:newer", lastUsedAt: 300, busy: false, prewarming: false }
  ];
  assert.equal(pickIdleSessionKeyToEvict(sessions, "user:active", 4), "user:old");
  assert.equal(pickIdleSessionKeyToEvict(sessions, "user:active", 5), null);
});

test("isBlankOrNewTabUrl identifies about:blank and browser new-tab pages accurately", () => {
  assert.equal(isBlankOrNewTabUrl(""), true);
  assert.equal(isBlankOrNewTabUrl("about:blank"), true);
  assert.equal(isBlankOrNewTabUrl("about:blank#blocked"), true);
  assert.equal(isBlankOrNewTabUrl("chrome://newtab/"), true);
  assert.equal(isBlankOrNewTabUrl("chrome://new-tab-page/"), true);
  assert.equal(isBlankOrNewTabUrl("edge://newtab/"), true);
  assert.equal(isBlankOrNewTabUrl("https://deepai.org/chat"), false);
  assert.equal(isBlankOrNewTabUrl("https://chatgpt.com/"), false);
});

test("planProviderPageSelection reuses initial about:blank tab directly instead of opening a second tab", () => {
  const initialBlank = { id: "tab-1" };
  const extraBlank = { id: "tab-2" };
  const plan = planProviderPageSelection(
    [
      { page: initialBlank, url: "about:blank", closed: false, claimed: false },
      { page: extraBlank, url: "chrome://newtab/", closed: false, claimed: false }
    ],
    "https://deepai.org"
  );
  assert.equal(plan.action, "reuse-blank");
  assert.equal(plan.page, initialBlank);
  assert.deepEqual(plan.blankPagesToClose, [extraBlank]);

  const chatGptTab = { id: "tab-chatgpt" };
  const secondToolPlan = planProviderPageSelection(
    [{ page: chatGptTab, url: "https://chatgpt.com/", closed: false, claimed: true }],
    "https://deepai.org"
  );
  assert.equal(secondToolPlan.action, "create-new");
  assert.equal(secondToolPlan.page, null);
  assert.deepEqual(secondToolPlan.blankPagesToClose, []);

  const cdpPlan = planProviderPageSelection(
    [
      { page: chatGptTab, url: "https://chatgpt.com/", closed: false, claimed: false },
      { page: initialBlank, url: "about:blank", closed: false, claimed: false }
    ],
    "https://chatgpt.com",
    { allowExistingOrigin: true, closeExtraBlankPages: false }
  );
  assert.equal(cdpPlan.action, "reuse-origin");
  assert.equal(cdpPlan.page, chatGptTab);
  assert.deepEqual(cdpPlan.blankPagesToClose, []);
});


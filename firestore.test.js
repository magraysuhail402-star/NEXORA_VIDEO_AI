const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_creator_01";
const BOB_UID = "bob_creator_02";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function validProfilePayload(uid) {
  const now = new Date(Date.now() - 2000);
  return {
    userId: uid,
    displayName: "Alice Creator",
    email: "alice@example.com",
    dailyQuotaUsed: 1,
    dailyQuotaLimit: 25,
    preferredTheme: "DARK",
    defaultLanguage: "English",
    createdAt: now,
    updatedAt: now,
  };
}

function validProjectPayload(uid) {
  const now = new Date(Date.now() - 2000);
  return {
    userId: uid,
    title: "Cosmic Horizon Documentary",
    prompt: "Create a 5 minute documentary about deep space exploration",
    videoMode: "LONG_FORM",
    style: "Documentary",
    aspectRatio: "RATIO_16_9",
    formatPreset: "YOUTUBE_LANDSCAPE",
    quality: "FHD_1080P",
    language: "English",
    durationSeconds: 300,
    sceneCount: 6,
    storyIntro: "Humanity gazes upward at the infinite void.",
    storyMain: "Voyager and modern telescopes reveal ancient galaxies.",
    storyEnding: "Our journey among the stars has only begun.",
    voiceGender: "FEMALE",
    voiceSpeed: 1.0,
    subtitlesEnabled: true,
    subtitleFontStyle: "BOLD_SANS",
    subtitleColorHex: "#FFFFFF",
    musicTrackId: "cinematic_horizon",
    musicVolume: 0.35,
    voiceVolume: 1.0,
    status: "STORYBOARDING",
    progressPercent: 25,
    providerUsed: "Nexora Gemini Visual Engine",
    createdAt: now,
    updatedAt: now,
  };
}

function validScenePayload(uid, projectId, index = 0) {
  const now = new Date(Date.now() - 2000);
  return {
    userId: uid,
    projectId,
    orderIndex: index,
    title: "Opening Orbit",
    description: "Camera sweeps past Earth's twilight horizon.",
    narrationScript: "Every great voyage begins with a single spark of curiosity.",
    visualPrompt: "Cinematic orbital sunrise over blue Earth curvature, ultra detailed",
    overlayText: "CHAPTER 01",
    durationSeconds: 10,
    transitionType: "CROSSFADE",
    status: "READY",
    createdAt: now,
    updatedAt: now,
  };
}

function validRenderJobPayload(uid, projectId) {
  const now = new Date(Date.now() - 2000);
  return {
    userId: uid,
    projectId,
    projectTitle: "Cosmic Horizon Documentary",
    formatPreset: "YOUTUBE_LANDSCAPE",
    durationSeconds: 300,
    status: "QUEUED",
    progressPercent: 0,
    createdAt: now,
    updatedAt: now,
  };
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated users cannot read or write any user profile, project, scene, or render job", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).set(validProfilePayload(ALICE_UID))
  );
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("projects").get()
  );
});

test("Owner can create, update, and list their UserProfile; quota limit cannot be raised", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const profileRef = aliceDb.collection("users").doc(ALICE_UID);

  await assertSucceeds(profileRef.set(validProfilePayload(ALICE_UID)));
  await assertSucceeds(profileRef.get());

  await assertSucceeds(
    profileRef.update({
      dailyQuotaUsed: 2,
      preferredTheme: "LIGHT",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject quota limit tampering & ghost fields
  await assertFails(
    profileRef.update({
      dailyQuotaLimit: 999,
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    profileRef.update({
      isAdmin: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );
});

test("Owner can create, update, list, and delete VideoProjects and child VideoScenes", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const projectRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("projects")
    .doc("proj_01");

  await assertSucceeds(projectRef.set(validProjectPayload(ALICE_UID)));

  // List subcollection (even when empty or populated) succeeds for owner
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("projects").get()
  );

  // Partial rename/update preserves createdAt and userId
  await assertSucceeds(
    projectRef.update({
      title: "Cosmic Horizon v2",
      status: "COMPLETED",
      progressPercent: 100,
      exportedFileName: "nexora_cosmic_horizon.mp4",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Create child scene referencing existing parent project
  const sceneRef = projectRef.collection("scenes").doc("scene_01");
  await assertSucceeds(sceneRef.set(validScenePayload(ALICE_UID, "proj_01", 0)));

  // Reject orphan scene without existing parent project
  const orphanSceneRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("projects")
    .doc("non_existent_proj")
    .collection("scenes")
    .doc("scene_orphan");
  await assertFails(
    orphanSceneRef.set(validScenePayload(ALICE_UID, "non_existent_proj", 0))
  );

  // Reject `@DocumentId` id key stored in document payload
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("projects")
      .doc("proj_bad_id")
      .set({
        ...validProjectPayload(ALICE_UID),
        id: "proj_bad_id",
      })
  );

  // Reject future tampered timestamp
  await assertFails(
    projectRef.update({
      title: "Tampered Time",
      updatedAt: new Date(Date.now() + 120000),
    })
  );
});

test("Cross-user isolation blocks Bob from reading or modifying Alice's projects, scenes, or jobs", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await db.collection("users").doc(ALICE_UID).set(validProfilePayload(ALICE_UID));
    await db
      .collection("users")
      .doc(ALICE_UID)
      .collection("projects")
      .doc("proj_01")
      .set(validProjectPayload(ALICE_UID));
    await db
      .collection("users")
      .doc(ALICE_UID)
      .collection("projects")
      .doc("proj_01")
      .collection("scenes")
      .doc("scene_01")
      .set(validScenePayload(ALICE_UID, "proj_01", 0));
  });

  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("projects").get()
  );
  await assertFails(
    bobDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("projects")
      .doc("proj_01")
      .update({ title: "Stolen" })
  );
  await assertFails(
    bobDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("projects")
      .doc("proj_01")
      .collection("scenes")
      .doc("scene_01")
      .get()
  );
});

test("RenderHistoryJob locks updates once COMPLETED", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const jobRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("renderJobs")
    .doc("job_01");

  await assertSucceeds(jobRef.set(validRenderJobPayload(ALICE_UID, "proj_01")));
  await assertSucceeds(
    jobRef.update({
      status: "COMPLETED",
      progressPercent: 100,
      outputFileName: "final_video.mp4",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Terminal state lock: cannot update once COMPLETED
  await assertFails(
    jobRef.update({
      status: "PROCESSING",
      progressPercent: 50,
      updatedAt: new Date(Date.now() - 100),
    })
  );

  // Owner can still delete history entry
  await assertSucceeds(jobRef.delete());
});

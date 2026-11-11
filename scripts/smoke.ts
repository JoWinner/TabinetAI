import "../electron/profile";
import { app, BrowserWindow } from "electron";
import assert from "node:assert/strict";
import { MissionRuntime } from "../electron/mission/runtime";
import { registerExamples } from "../electron/mission/example";
import { saveSettings } from "../electron/mission/store";
import { reason } from '../electron/mission/provider';

app.whenReady().then(async () => {
  registerExamples();
  const owner = new BrowserWindow({
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  const runtime = new MissionRuntime(owner);
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    saveSettings({
      provider: "none",
      baseUrl: "https://api.openai.com/v1",
      model: "",
      concurrency: 4,
      timeoutSeconds: 35,
      autoRepair: false,
    });
    const mission = runtime.example();
    runtime.run(mission.id);
    await new Promise<void>((resolve, reject) => {
      timeout = setTimeout(
        () => reject(new Error(`Smoke mission exceeded 120 seconds: ${JSON.stringify(mission.items.map(i => ({ status: i.status, error: i.error })))}`)),
        120_000,
      );
      const poll = () => {
        if (mission.status === "completed") resolve();
        else if (['failed', 'needs-review'].includes(mission.status))
          reject(new Error(JSON.stringify(mission.items.filter(i => i.status !== 'completed').map(i => ({ url: i.url, error: i.error })))));
        else setTimeout(poll, 100);
      };
      poll();
    });
    assert.equal(mission.items.length, 16);
    assert.equal(
      mission.items.filter((i) => i.status === "completed").length,
      16,
      JSON.stringify(mission.items.filter((i) => i.status !== "completed")),
    );
    assert.equal(mission.items[4].values.availability, "Unavailable");
    assert.equal(mission.items[6].values.name, "Trail pack 7");
    assert.equal(new Set(mission.items.map((i) => i.values.price)).size, 16);
    assert.ok(
      mission.items.every(
        (i) =>
          i.evidence.length === 4 && i.evidence.every((e) => e.url === i.url),
      ),
    );
    assert.equal(mission.usage.modelCalls, 0);
    console.log(
      JSON.stringify({
        smoke: "PASS",
        tasks: 16,
        independentResults: true,
        delayedPageCaptured: true,
        evidence: 64,
        modelCalls: 0,
        planReuses: mission.planReuses,
      }),
    );
    if (process.env.TABINET_AI_CHECK === '1') {
      const controller = new AbortController();
      const aiTimeout = setTimeout(() => controller.abort(), 90_000);
      try {
        const response = await reason({ ...runtime.settings(), provider: 'codex' },
          'Return JSON only. Do not use tools. Extract the name and price from the input into {"name":"string","price":"string"}.',
          { name: 'Field pack', price: '$46' }, controller.signal);
        assert.deepEqual(response.value, { name: 'Field pack', price: '$46' });
        console.log(JSON.stringify({ codexConnection: 'PASS', usage: response.usage }));
      } finally { clearTimeout(aiTimeout); }
    }
    runtime.dispose();
    owner.destroy();
    app.exit(0);
  } catch (error) {
    console.error(error);
    runtime.dispose();
    owner.destroy();
    app.exit(1);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
});

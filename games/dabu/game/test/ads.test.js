import { test } from "node:test";
import assert from "node:assert/strict";
import { openRound } from "./page.js";

/** Playroom with ads. `answer` is what the next one resolves with; it pauses the game meanwhile, as the real one does. */
const withAds = async (t, { ready = true, answer = true } = {}) => {
  const asked = [];
  let page;
  const ads = {
    ready: async (kind) => kind === "reward" && ready,
    show: async (kind) => {
      asked.push(kind);
      page.says("pause");
      await new Promise((r) => setTimeout(r, 30));
      page.says("resume");
      return answer;
    },
  };
  page = await openRound(t, { round: false, ads });
  const start = async () => {
    page.click("[data-do=new]");
    page.click("[data-level=easy]");
    await page.until(() => page.$(".match"), "the board");
  };
  return { ...page, asked, start };
};
const picked = (page) => page.window.document.querySelectorAll(".tray button").length;

test("an ad for a hint picks a word, and the player still plays it", async (t) => {
  const page = await withAds(t);
  await page.start();
  assert.deepEqual(page.asked, [], "no ad before the first game");
  await page.until(() => !page.$("[data-do=hint]").hidden, "the offer");
  page.click("[data-do=hint]");
  assert.equal(page.title(), "Want a word?");
  page.click("[data-do=hint-watch]");
  assert.match(page.text(), /Getting the ad/);
  await page.until(() => picked(page) > 1, "a word in the tray");
  assert.deepEqual(page.asked, ["reward"]);
  assert.equal(page.$(".sheet"), null, "the ad's pause opens no dialog");
  page.click("[data-do=submit]");
  await page.until(() => /Thinking/.test(page.text()), "the word counted");
  assert.ok(page.$("[data-do=hint]").hidden);
  assert.deepEqual(page.errors, []);
});

test("an ad that is closed early gives no word, and the game goes on", async (t) => {
  const page = await withAds(t, { answer: false });
  await page.start();
  await page.until(() => !page.$("[data-do=hint]").hidden, "the offer");
  page.click("[data-do=hint]");
  page.click("[data-do=hint-watch]");
  await page.until(() => /did not finish/.test(page.text()), "the reason");
  page.click('[data-tile="3"]');
  assert.equal(picked(page), 1);
});

test("between two games Playroom is asked for an ad once, and then the game starts", async (t) => {
  const page = await withAds(t, { ready: false, answer: false });
  await page.start();
  assert.ok(page.$("[data-do=hint]").hidden, "no offer without an ad");
  // The player only passes, and the computer dyes the whole cloth, quickly.
  const { setTimeout: later } = page.window;
  page.window.setTimeout = (action, ms) => later(action, ms / 50);
  await page.until(() => {
    if (page.$("[data-do=pass]")?.disabled === false) page.click("[data-do=pass]");
    return page.$(".result");
  }, "the end of the game");
  await page.start();
  assert.deepEqual(page.asked, ["break"]);
  assert.deepEqual(page.errors, []);
});

test("without ads nothing is offered", async (t) => {
  const page = await openRound(t, { round: false });
  page.click("[data-do=new]");
  page.click("[data-level=easy]");
  await page.until(() => page.$(".match"), "the board");
  assert.ok(page.$("[data-do=hint]").hidden);
  assert.deepEqual(page.errors, []);
});

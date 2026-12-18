import { expect, test } from "bun:test";
import { SCHEDULES } from "./index";

test("wrangler.jsonc crons match SCHEDULES", async () => {
  const text = (await Bun.file(new URL("../wrangler.jsonc", import.meta.url)).text()).replace(/^\s*\/\/.*$/gm, "");
  const crons: string[] = JSON.parse(text).triggers.crons;
  expect(crons.toSorted()).toEqual(Object.values(SCHEDULES).map((s) => s.cron).toSorted());
});

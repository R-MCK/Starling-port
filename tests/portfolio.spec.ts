import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({page}) => { await page.goto("/"); });

test("keeps the full screen scene and controls visible", async ({page}, info) => {
  const viewport = page.viewportSize()!;
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  expect(await canvas.boundingBox()).toEqual({x:0, y:0, ...viewport});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  for (const control of await page.locator("#root button, #root a").all()) {
    await expect(control).toBeInViewport();
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await control.focus();
    expect(await control.evaluate(e => getComputedStyle(e).outlineStyle)).not.toBe("none");
  }
  await expect(page.getByRole("link", {name: "Get in touch"})).toHaveAttribute("href","mailto:r.mck.dev@proton.me");
  await page.screenshot({path: `output/playwright/sky/${info.project.name}.png`});
});

async function snapshot(page: Page) {
  return page.locator("canvas").evaluate(canvas => canvas.toDataURL());
}

test("honours reduced motion before animation begins", async ({page}) => {
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.reload();
  await expect(page.getByRole("button", {name: "Play murmuration"})).toBeVisible();
  await page.waitForTimeout(250);
  const still = await snapshot(page);
  await page.waitForTimeout(250);
  expect(await snapshot(page) === still).toBe(true);
});

test("animates, pauses and resumes the flock", async ({page}) => {
  await page.waitForTimeout(250);
  const first = await snapshot(page);
  await expect.poll(async () => await snapshot(page) !== first).toBe(true);
  await page.getByRole("button", {name: "Pause murmuration"}).click();
  await page.waitForTimeout(250);
  const paused = await snapshot(page);
  await page.mouse.move(150, 300, {steps: 6});
  await page.waitForTimeout(250);
  expect(await snapshot(page) === paused).toBe(true);
  await page.getByRole("button", {name: "Play murmuration"}).click();
  await expect.poll(async () => await snapshot(page) !== paused).toBe(true);
});

test.describe("without JavaScript", () => {
  test.use({javaScriptEnabled: false});
  test("offers the headline and contact without retired sections", async ({page}) => {
    await expect(page.getByRole("heading", {level:1})).toHaveText("Many moving parts, working as one.");
    await expect(page.getByRole("link")).toHaveAttribute("href","mailto:r.mck.dev@proton.me");
    await expect(page.locator("article, #work, #now")).toHaveCount(0);
  });
});

test("stays on the starling scene even with an old ocean link", async ({page}) => {
  await page.goto("/#ocean");
  await expect(page.getByRole("heading")).toHaveText("Many moving parts, working as one.");
  await expect(page.locator("nav, .next, .sea, .stop")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(page.viewportSize()!.height);
  await page.mouse.wheel(0,1000);
  await expect(page.getByRole("heading")).toBeInViewport();
});

test("Z toggles a paused close-up and Escape restores the original flock", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.reload();
  await page.waitForTimeout(250);
  const wide = await snapshot(page);
  await page.keyboard.press("Control+z");
  expect(await snapshot(page) === wide).toBe(true);
  await page.keyboard.press("z");
  const credit = page.getByRole("link", {name: /The Watt Institution/});
  await expect(credit).toBeVisible();
  await expect(credit).toHaveAttribute("href", "/av581.txt");
  const close = await snapshot(page);
  expect(close !== wide).toBe(true);
  await page.waitForTimeout(150);
  expect(await snapshot(page) === close).toBe(true);
  await page.keyboard.press("Escape");
  await expect(credit).toHaveCount(0);
  expect(await snapshot(page) === wide).toBe(true);
  await page.keyboard.press("z");
  await page.keyboard.press("z");
  expect(await snapshot(page) === wide).toBe(true);
});

test("scrubs the recorded alarm and returns to live flight", async ({page}) => {
  const trace=page.locator(".trace");
  await trace.click();
  const panel=page.getByRole("region",{name:"Turn replay"});
  await panel.getByRole("button",{name:"Pause",exact:true}).click();
  const slider=panel.getByRole("slider",{name:"Signal path"});
  await slider.press("Home");
  await expect(panel).toContainText("0 ms · 1 bird reached");
  await panel.getByRole("button",{name:"Next bird"}).click();
  await expect(panel).toContainText("33 ms");
  await expect(panel.getByRole("heading")).toHaveText(/Bird #\d+ alerted #\d+/);
  await slider.press("End");
  const replay=panel.getByRole("button",{name:"Replay",exact:true});
  await expect(replay).toBeVisible();
  const final=await panel.getByRole("heading").innerText();
  await panel.getByRole("button",{name:"Previous bird"}).click();
  await panel.getByRole("button",{name:"Play",exact:true}).click();
  await expect(replay).toBeVisible();
  await expect(panel.getByRole("heading")).toHaveText(final);
  await replay.click();
  await expect(panel).toContainText("0 ms · 1 bird reached");
  await panel.getByRole("button",{name:/Back to sky/}).click();
  await expect(trace).toHaveText("Trace a turn");
  await page.keyboard.press("t");
  await expect(trace).toHaveText("Stepping back");
  await page.keyboard.press("Escape");
  await expect(trace).toHaveText("Trace a turn");
  await page.getByRole("button",{name:"Pause murmuration"}).click();
  await expect(trace).toBeHidden();
});

test("flies as the individual bird at a chosen point in the replay", async ({page})=>{
  await page.locator(".trace").click();
  const panel=page.locator(".turn-replay");
  await panel.getByRole("button",{name:"Pause",exact:true}).click();
  await panel.getByRole("slider").press("Home");
  const id=(await panel.getByRole("heading").innerText()).match(/#\d+/)?.[0];
  expect(id).toBeTruthy();
  await panel.getByRole("button",{name:"Fly as "+id}).click();
  await expect(panel).toBeHidden();
  await expect(page.locator(".sky")).toHaveAttribute("data-view","eyes");
  await expect(page.locator(".scan-credit")).toBeVisible();
});

test("explains how an alarm travels and starts a trace from the notes", async ({page}) => {
  await page.goto("/?turn=1");
  await page.waitForTimeout(350);
  await page.getByRole("button",{name:"Behind the magic"}).click();
  const notes=page.getByRole("dialog");
  await expect(notes.getByText(/checks which birds are closest/)).toBeVisible();
  await notes.getByRole("button",{name:/How an alarm travels/}).click();
  await expect(notes.getByText("33 ms")).toBeVisible();
  await expect(notes.getByText(/After reacting, a bird ignores new alarms/)).toBeVisible();
  const chapter=notes.locator(".chapter:not([hidden])");
  expect(await notes.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
  await chapter.getByRole("button",{name:/Trace a turn/}).click();
  await expect(notes).toBeHidden();
  await expect(page.locator(".turn-replay")).toBeVisible();
});

test("opens notes for the traced bird and enters its viewpoint", async ({page}) => {
  await page.goto("/?turn=1");
  await page.waitForTimeout(350);
  await page.locator(".trace").click();
  await expect(page.locator(".turn-replay")).toBeVisible();
  await page.getByRole("button",{name:"Behind the magic"}).click();
  const notes=page.getByRole("dialog");
  await expect(notes).toContainText("milliseconds of simulated flight");
  const bird=(await notes.innerText()).match(/starling #(\d+)/)?.[1];
  expect(bird).toBeTruthy();
  await notes.getByRole("button",{name:"Fly as starling #"+bird}).click();
  await expect(notes).toBeHidden();
  await expect(page.getByRole("button",{name:"Back to sky"})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Through their eyes"})).toBeVisible();
});

test("keeps first-person controls and scan credit separated during flight", async ({page}) => {
  // Hold back the first resize notification to exercise immediate entry.
  await page.addInitScript(() => {
    window.ResizeObserver = class extends ResizeObserver {
      override observe() {}
    };
  });
  const errors:string[]=[];
  page.on("pageerror", error=>errors.push(error.message));
  await page.goto("/?turn=1");
  await page.getByRole("button",{name:"Through their eyes"}).waitFor();
  await page.keyboard.press("e");
  const exit = page.getByRole("button",{name:"Back to sky"});
  const credit = page.locator(".scan-credit");
  await expect(exit).toBeInViewport();
  await expect(credit).toBeInViewport();
  const box = (await credit.boundingBox())!;
  for (const control of [exit,page.getByRole("button",{name:"Behind the magic"}),page.locator(".motion")]) {
    const rect = (await control.boundingBox())!;
    expect(box.x+box.width<=rect.x || rect.x+rect.width<=box.x ||
      box.y+box.height<=rect.y || rect.y+rect.height<=box.y).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(credit).toBeHidden();
  expect(errors).toEqual([]);
});

test("opens the wing study from the homepage and returns to the sky", async ({page}) => {
  await expect(page.getByText("AI & Automation System Architect")).toBeVisible();
  await page.getByRole("button",{name:"Behind the magic"}).click();
  const notes=page.getByRole("dialog");
  await expect(notes.getByRole("heading",{name:"How I built the flock"})).toBeVisible();
  const study=notes.getByRole("slider",{name:"Rotate starling"});
  await notes.getByRole("button",{name:"Pause wingbeat"}).click();
  const mesh=notes.getByRole("button",{name:"Mesh"});
  await expect(mesh).toBeEnabled();
  const pixels=()=>study.evaluate((canvas:HTMLCanvasElement)=>canvas.toDataURL());
  const original=await pixels();
  await mesh.click();
  await expect(mesh).toHaveAttribute("aria-pressed","true");
  await expect.poll(pixels).not.toBe(original);
  const wire=await pixels();
  await study.press("ArrowRight");
  await expect.poll(pixels).not.toBe(wire);
  const slider=notes.getByRole("slider",{name:"Wingbeat position"});
  await slider.press("Home");
  await expect(notes.getByText("Downstroke")).toBeVisible();
  await slider.press("End");
  await expect(notes.getByText("Upstroke")).toBeVisible();
  await notes.getByRole("button",{name:"Plumage"}).click();
  await notes.getByRole("button",{name:/From a scan/}).click();
  await expect(notes.getByText(/of a perched starling/)).toBeVisible();
  await notes.getByRole("button",{name:"How I built this with AI"}).click();
  await expect(notes.getByText(/I orchestrated Codex, Claude and Gemini/)).toBeVisible();
  await expect(notes.getByRole("button",{name:"What I changed after testing"})).toHaveCount(0);
  await notes.getByRole("button",{name:"Play wingbeat"}).click();
  await notes.getByRole("button",{name:/Fly as starling/}).click();
  await expect(page.getByRole("button",{name:"Back to sky"})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Through their eyes"})).toBeVisible();
});

test("adjusts live flock rules, keeps them on exit and restores defaults", async ({page})=>{
  const open=async()=>{
    await page.getByRole("button",{name:"Behind the magic"}).click();
    await page.getByRole("button",{name:"Play with the rules"}).click();
  };
  await open();
  const panel=page.getByRole("region",{name:"Flock rules"});
  const neighbours=panel.getByRole("slider",{name:"Neighbours"});
  const alignment=panel.getByRole("slider",{name:"Alignment"});
  const spacing=panel.getByRole("slider",{name:"Spacing"});
  await expect(neighbours).toBeFocused();
  await neighbours.press("Home");
  await alignment.press("Home");
  await spacing.press("End");
  await panel.getByText("Scatter").click();
  const sky=page.locator(".sky canvas").first();
  const frame=()=>sky.evaluate((el:HTMLCanvasElement)=>el.toDataURL());
  const current=await frame();
  await expect.poll(async()=>await frame()!==current).toBe(true);
  await panel.getByText("Done").click();
  await open();
  await expect(neighbours).toHaveValue("1");
  await expect(alignment).toHaveValue("0");
  await expect(spacing).toHaveValue("145");
  await panel.getByText("Reset").click();
  await expect(neighbours).toHaveValue("7");
  await expect(alignment).toHaveValue("100");
  await expect(spacing).toHaveValue("100");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Behind the magic"})).toBeFocused();
});

test("waits for play before applying motion in the rules panel", async ({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.reload();
  await page.getByText("Behind the magic").click();
  await page.getByText("Play with the rules").click();
  const panel=page.locator(".rule-panel");
  await expect(panel.getByText("Scatter")).toBeDisabled();
  await panel.getByLabel("Alignment").press("End");
  await panel.getByRole("button",{name:"Play"}).click();
  await expect(panel.getByText("Scatter")).toBeEnabled();
  await panel.getByText("Pause").click();
  await expect(panel.getByLabel("Alignment")).toHaveValue("200");
});

test("inspects neighbours and previews rule changes without starting motion", async ({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.reload();
  await page.getByText("Behind the magic").click();
  const notes=page.getByRole("dialog");
  await expect(notes.getByRole("button",{name:"Play wingbeat"})).toBeVisible();
  const bird=(await notes.innerText()).match(/Starling #(\d+)/)?.[1];
  expect(bird).toBeTruthy();
  await page.getByText("Play with the rules").click();
  const caption=page.locator(".bird-study strong");
  await expect(caption).toContainText("Bird #"+bird+" ·");
  const initial=await caption.textContent();
  await page.getByText("Pick another").click();
  await expect(caption).not.toHaveText(initial!);
  const id=(await caption.innerText()).split(" · ")[0];
  await page.getByLabel("Neighbours",{exact:true}).press("Home");
  await expect(caption).toHaveText(id+" · 1 neighbour");
  await expect(page.locator(".bird-study canvas")).toHaveCount(0);
  const map=()=>page.locator(".sky canvas").first().evaluate((el:HTMLCanvasElement)=>el.toDataURL());
  const image=await map();
  await page.getByLabel("Spacing",{exact:true}).press("End");
  expect(await map()===image).toBe(false);
  const close=await map();
  await page.getByText("Whole flock").click();
  expect(await map()).not.toEqual(close);
  await page.getByText("Zoom in",{exact:true}).click();
  expect(await map()===close).toBe(true);
  await expect(page.getByText("Scatter",{exact:true})).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.locator(".bird-study")).toHaveCount(0);
});

test("follows the same starling from each explanation to its rule", async ({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.reload();
  for(const name of ["Alignment","Spacing","Neighbours"]) {
    await page.getByRole("button",{name:"Behind the magic"}).click();
    const dialog=page.getByRole("dialog");
    const bird=(await dialog.innerText()).match(/Starling #(\d+)/)?.[1];
    expect(bird).toBeTruthy();
    await dialog.getByRole("button",{name:new RegExp("^"+name)}).click();
    const slider=page.getByRole("slider",{name,exact:true});
    await expect(slider).toBeFocused();
    await expect(page.locator(".bird-study strong")).toContainText("Bird #"+bird+" ·");
    const explanation=page.locator("#bird-decision");
    if (name==="Alignment") {
      await slider.press("Home");
      await expect(explanation).toContainText("Alignment is off");
    } else if (name==="Spacing") {
      await slider.press("End");
      await expect(explanation).toHaveText(/outside|too close/);
    } else {
      await slider.press("Home");
      await expect(explanation).toContainText("tracks one neighbour");
    }
    await page.getByRole("button",{name:"Done"}).click();
  }
});

test("lets a finger swipe reach the flock without the browser cancelling it", async ({page}, info) => {
  test.skip(!info.project.use.hasTouch, "needs a touch screen");
  await page.waitForTimeout(350);
  await page.evaluate(() => {
    const seen = (window as unknown as {seen:Record<string,number>}).seen = {};
    for (const type of ["pointermove","pointercancel","pointerup"]) {
      window.addEventListener(type, () => { seen[type] = (seen[type] ?? 0) + 1; }, true);
    }
  });
  const {width,height} = page.viewportSize()!;
  const touch = await page.context().newCDPSession(page);
  // A vertical swipe is the one a phone would otherwise treat as a scroll.
  await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:width/2,y:height*.3}]});
  for (let i=1;i<=10;i++) {
    await touch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:width/2+i,y:height*(.3+.03*i)}]});
  }
  await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  const seen = await page.evaluate(() => (window as unknown as {seen:Record<string,number>}).seen);
  expect(seen.pointercancel).toBeUndefined();
  expect(seen.pointermove).toBe(10);
  expect(seen.pointerup).toBe(1);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

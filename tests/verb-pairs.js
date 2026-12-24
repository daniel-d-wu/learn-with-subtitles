// Replace the fixture's ASR track with a creator track through the public page hook.
export default async function verbPairs(
  { tab, check, until, setSettings, pop },
) {
  await setSettings(pop, {
    mode: "standard",
    overlay: true,
    sidebar: true,
    hoverDict: true,
  });
  const page = await tab("https://www.youtube.com/watch?v=pair1");
  const body = JSON.stringify({
    events: ["Ich halte das nicht aus.", "Er kommt aus", "Berlin."].map((
      utf8,
      i,
    ) => ({
      tStartMs: i * 5000,
      // Force a display break at the duration limit, with no speech gap.
      dDurationMs: i === 2 ? 22000 : 5000,
      segs: [{ utf8 }],
    })),
  });
  await page.ev(`
    document.querySelector("video").pause();
    document.querySelector("video").currentTime = 1;
    window.postMessage({__lomb:true,type:"timedtext",
      url:location.origin+"/api/timedtext?v=pair1&lang=de&fmt=json3",
      body:${JSON.stringify(body)}}, "*");
  `);
  for (
    const [sel, event, tip] of [
      [".lomb-w", "mousemove", ".lomb-ov .lomb-tip"],
      [".lomb-sw", "mouseover", ".lomb-tip-side"],
    ]
  ) {
    const marks =
      `[...document.querySelectorAll('${sel}.lomb-verb-pair')].map(w=>w.textContent).join(' ')`;
    for (const i of [1, 4]) {
      const word = `document.querySelector('${sel}[data-wi="${i}"]')`;
      check(
        sel + " loaded",
        await until(
          page,
          `${word}?.textContent === '${i === 1 ? "halte" : "aus"}'`,
        ),
      );
      await page.ev(
        `${word}.dispatchEvent(new MouseEvent('${event}',{bubbles:true,screenX:${i}}))`,
      );
      check(
        sel + " links both halves from " + i,
        await until(
          page,
          `${marks} === 'halte aus' && document.querySelector('${tip} .lomb-tip-word')?.textContent.includes('aushalten') &&
          document.querySelector('${tip} .lomb-use')?.textContent.includes('stand') &&
          document.querySelectorAll('${tip} .lomb-use').length > 1`,
        ),
      );
      await page.ev(
        `${word}.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))`,
      );
      check(sel + " clears highlights", await until(page, `${marks} === ''`));
    }
  }

  const aus =
    `document.querySelector('.lomb-row[data-i="1"] .lomb-sw[data-wi="2"]')`;
  check(
    "cut row ends with aus",
    await until(page, `${aus}?.textContent === 'aus'`),
  );
  await page.ev(
    `${aus}.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))`,
  );
  check(
    "continuation keeps the preposition",
    await until(
      page,
      `document.querySelector('.lomb-tip-side')?.textContent.includes('from') &&
      !document.querySelector('.lomb-sw.lomb-verb-pair') &&
      !document.querySelector('.lomb-tip-side')?.textContent.includes('auskommen')`,
    ),
  );
}

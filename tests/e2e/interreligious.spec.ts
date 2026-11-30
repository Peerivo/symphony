import { test, expect } from "@playwright/test";
test("voluntary comparative path and isolated Quran, hadith, tafsir search", async ({page,request}) => {
  await page.goto("/");
  await page.getByRole("link",{name:/Ислам и православное христианство/}).click();
  await expect(page.getByRole("heading",{name:"Ислам и православное христианство",exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:/Крест и Воскресение/})).toBeVisible();
  await expect(page.getByRole("link",{name:"Коран 4:157",exact:true})).toHaveAttribute("href","https://quran.com/4/157");
  await expect(page.getByRole("link",{name:/Ибн Касир, сокращённый тафсир 4:171/})).toBeVisible();
  for(const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.getByRole("textbox",{name:"Ссылка на источник"}).fill("Коран 3:45");
  await page.getByRole("button",{name:"Найти"}).click();
  await expect(page.getByRole("heading",{name:"Коран 3:45",exact:true})).toBeVisible();
  await expect(page.getByRole("link",{name:"Открыть источник ↗"})).toHaveAttribute("href","https://quran.com/3/45");
  await expect(page.getByRole("link",{name:"Иса и Иисус Христос",exact:true})).toBeVisible();
  await page.goto("/search?q="+encodeURIComponent("Бухари 3443"));
  await expect(page.getByRole("link",{name:"Открыть источник ↗"})).toHaveAttribute("href","https://sunnah.com/bukhari:3443");
  await page.goto("/search?q="+encodeURIComponent("Коран 999:999"));
  await expect(page.getByRole("heading",{name:"Источник пока не индексирован"})).toBeVisible();
  const response = await request.post("/api/research",{headers:{origin:"http://127.0.0.1:34391"},data:{query:"Коран 4:171"}});
  expect(response.status()).toBe(200);
  const pack=await response.json();
  expect(pack.comparative.source.kind).toBe("QURAN");
  expect(pack.evidence).toEqual([]);
  expect(pack.answerStatus).toBe("NOT_GENERATED");
});

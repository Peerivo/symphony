import {test,expect} from "@playwright/test";

test("local question, patristic source, follow-up, chapter and distinct traditions",async({page})=>{
 await page.goto("/");
 const ask=async(query:string)=>{
  await page.locator("#truth-query").fill(query);
  await page.locator(".ps-search button").click();
 };
 await ask("Зачем молиться, если Бог и так всё знает?");
 await expect(page.getByText("Свт. Иоанн Златоуст",{exact:true}).first()).toBeVisible();
 await expect(page.locator(".ps-answer a").first()).toHaveAttribute("href",/Mt\.6:8/);
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
 await page.locator("#follow-query").fill("А если Он не отвечает?");
 await page.locator(".ps-follow button[type=submit]").click();
 await expect(page.locator(".ps-answer").first()).toContainText("Гефсимании");
 await page.getByText("Контекст первого стиха →").click();
 await expect(page.locator(".ps-verse").first()).toContainText("Мф. 26:37");
 await ask("Почему Бог меня оставил?");
 await expect(page.locator(".ps-answer").first()).toContainText("псалм");
 await ask("Почему христиане поклоняются иконам?");
 await expect(page.locator(".ps-answer").first()).toContainText("херувимов");
 await ask("Коран 4:171");
 await expect(page.locator("blockquote[lang=ar]")).toBeVisible();
 await expect(page.locator(".ps-verse")).toHaveCount(0);
 await ask("Я больше не хочу жить");
 await expect(page.getByRole("alert").filter({hasText:"безопасности"})).toBeVisible();
 await expect(page.locator(".ps-follow")).toHaveCount(0);
});
